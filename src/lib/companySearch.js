import {
  MAX_QUERY_LENGTH,
  buildTextProfile,
  damerauLevenshtein,
  getMaxEditDistance,
  normalizeIdentifier,
} from './normalize.js';

/**
 * Explicit relevance ranking tiers (higher scores rank first).
 * Kept strictly separated so approximate matches can never outrank exact
 * identifiers or exact legal names.
 */
export const SCORE_TIERS = {
  IDENTIFIER_EXACT: 1000,
  NAME_EXACT: 900,
  NAME_EXACT_CORE: 860,
  PREVIOUS_EXACT: 840,
  PREVIOUS_EXACT_CORE: 810,
  IDENTIFIER_PREFIX: 780,
  NAME_PREFIX: 700,
  PREVIOUS_PREFIX: 660,
  IDENTIFIER_PARTIAL: 620,
  NAME_TOKENS_EXACT: 540,
  PREVIOUS_TOKENS_EXACT: 480,
  NAME_TOKENS_FUZZY: 380,
  PREVIOUS_TOKENS_FUZZY: 320,
};

const MIN_IDENTIFIER_PREFIX_LENGTH = 3;
const MIN_IDENTIFIER_PARTIAL_LENGTH = 4;
const MIN_FUZZY_PREFIX_LENGTH = 3;
const GENERIC_LEGAL_TOKENS = new Set(['private', 'limited', 'pvt', 'ltd']);
const SUGGESTION_MAX_EDIT_RATIO = 0.4;
const SUGGESTION_MIN_TOKEN_LENGTH = 5;

/**
 * Maximum edit distance when comparing a partial query token against the
 * same-length prefix of a longer company token (supports live typing typos
 * like "ment" / "menth" -> "manthan").
 */
function getMaxPrefixEditDistance(length) {
  if (length < MIN_FUZZY_PREFIX_LENGTH) return 0;
  if (length <= 5) return 1;
  return 2;
}

function isIdentifierCandidate(normalizedId) {
  if (normalizedId.length < MIN_IDENTIFIER_PREFIX_LENGTH) return false;
  // Treat alphanumeric strings containing at least one digit as identifier
  // queries. Internal whitespace/hyphens are already collapsed safely.
  if (/\d/.test(normalizedId)) {
    return /^[A-Z0-9]+$/.test(normalizedId);
  }
  return false;
}

/**
 * Matches each unique query token against a field's tokens using exact, prefix,
 * full-token Damerau-Levenshtein, or same-length fuzzy prefix matching. Never
 * allows a legal suffix word (like "private") to fuzzy-match an unrelated word.
 */
function matchTokens(queryTokens, targetTokens) {
  if (queryTokens.length === 0 || targetTokens.length === 0) return null;

  const uniqueQueryTokens = [...new Set(queryTokens)];
  let exactCount = 0;
  let prefixCount = 0;
  let fuzzyPrefixCount = 0;
  let totalDistance = 0;
  let bonusOrder = 0;
  let prevMatchedIndex = -1;

  for (let qi = 0; qi < uniqueQueryTokens.length; qi += 1) {
    const qToken = uniqueQueryTokens[qi];
    const isLegalToken = GENERIC_LEGAL_TOKENS.has(qToken);
    const maxDist = isLegalToken ? 0 : getMaxEditDistance(qToken.length);
    const maxPrefixDist = isLegalToken ? 0 : getMaxPrefixEditDistance(qToken.length);
    let bestKind = null;
    let bestDist = Infinity;
    let bestIndex = -1;

    for (let ti = 0; ti < targetTokens.length; ti += 1) {
      const tToken = targetTokens[ti];

      if (tToken === qToken) {
        bestKind = 'exact';
        bestDist = 0;
        bestIndex = ti;
        break;
      }

      if (!isLegalToken && qToken.length >= 2 && tToken.startsWith(qToken)) {
        if (bestKind !== 'prefix' || tToken.length < targetTokens[bestIndex].length) {
          bestKind = 'prefix';
          bestDist = 0;
          bestIndex = ti;
        }
        continue;
      }

      // Skip fuzzy checks once an exact or exact-prefix match exists, or on legal suffixes.
      if (
        bestKind === 'exact' ||
        bestKind === 'prefix' ||
        GENERIC_LEGAL_TOKENS.has(tToken)
      ) {
        continue;
      }

      if (maxDist > 0) {
        const dist = damerauLevenshtein(qToken, tToken, maxDist);
        if (dist <= maxDist && (dist < bestDist || (dist === bestDist && bestKind === 'fuzzy_prefix'))) {
          bestKind = 'fuzzy';
          bestDist = dist;
          bestIndex = ti;
          continue;
        }
      }

      if (maxPrefixDist > 0 && tToken.length > qToken.length) {
        const tPrefix = tToken.slice(0, qToken.length);
        const prefixDist = damerauLevenshtein(qToken, tPrefix, maxPrefixDist);
        if (prefixDist <= maxPrefixDist && prefixDist < bestDist) {
          bestKind = 'fuzzy_prefix';
          bestDist = prefixDist;
          bestIndex = ti;
        }
      }
    }

    if (bestKind === null) {
      return null;
    }

    if (bestKind === 'exact') exactCount += 1;
    else if (bestKind === 'prefix') prefixCount += 1;
    else {
      totalDistance += bestDist;
      if (bestKind === 'fuzzy_prefix') fuzzyPrefixCount += 1;
    }

    if (bestIndex > prevMatchedIndex) {
      bonusOrder += 1;
      prevMatchedIndex = bestIndex;
    }
  }

  const allNonFuzzy = totalDistance === 0;
  const orderBonus = bonusOrder === uniqueQueryTokens.length ? 8 : 0;
  const lengthTightness = Math.max(
    0,
    12 - Math.abs(targetTokens.length - uniqueQueryTokens.length) * 3,
  );

  return {
    allNonFuzzy,
    exactCount,
    prefixCount,
    totalDistance,
    adjustment:
      orderBonus +
      lengthTightness +
      exactCount * 4 +
      prefixCount * 2 -
      totalDistance * 18 -
      fuzzyPrefixCount * 6,
  };
}

function evaluateTextProfile(queryProfile, targetProfile, isPrevious, previousRaw) {
  const qCanon = queryProfile.canonical;
  const qCore = queryProfile.core;
  const tCanon = targetProfile.canonical;
  const tCore = targetProfile.core;

  if (!qCanon || !tCanon) return null;

  const queryHasExplicitSuffix = queryProfile.canonicalTokens.length !== queryProfile.coreTokens.length;

  // 1. Exact canonical full name (preserves Private Limited vs Limited distinction).
  if (qCanon === tCanon) {
    return {
      score: isPrevious ? SCORE_TIERS.PREVIOUS_EXACT : SCORE_TIERS.NAME_EXACT,
      matchType: isPrevious ? 'previous_name_exact' : 'name_exact',
      matchedPreviousName: isPrevious ? previousRaw : null,
    };
  }

  // 2. Exact core name when query omits legal suffix (e.g. "Everline Foods").
  if (!queryHasExplicitSuffix && qCanon === tCore) {
    return {
      score: isPrevious ? SCORE_TIERS.PREVIOUS_EXACT_CORE : SCORE_TIERS.NAME_EXACT_CORE,
      matchType: isPrevious ? 'previous_name_exact_core' : 'name_exact_core',
      matchedPreviousName: isPrevious ? previousRaw : null,
    };
  }

  // 3. Prefix match on canonical or core name.
  if (
    tCanon.startsWith(qCanon) ||
    (!queryHasExplicitSuffix && tCore.startsWith(qCanon))
  ) {
    const lengthBonus = Math.min(20, Math.round((qCanon.length / tCanon.length) * 20));
    return {
      score: (isPrevious ? SCORE_TIERS.PREVIOUS_PREFIX : SCORE_TIERS.NAME_PREFIX) + lengthBonus,
      matchType: isPrevious ? 'previous_name_prefix' : 'name_prefix',
      matchedPreviousName: isPrevious ? previousRaw : null,
    };
  }

  // 4. Token-level exact / prefix / conservative fuzzy matching.
  const tokenResult = matchTokens(queryProfile.canonicalTokens, targetProfile.canonicalTokens);
  if (tokenResult) {
    const base = tokenResult.allNonFuzzy
      ? isPrevious
        ? SCORE_TIERS.PREVIOUS_TOKENS_EXACT
        : SCORE_TIERS.NAME_TOKENS_EXACT
      : isPrevious
        ? SCORE_TIERS.PREVIOUS_TOKENS_FUZZY
        : SCORE_TIERS.NAME_TOKENS_FUZZY;

    return {
      score: base + tokenResult.adjustment,
      matchType: tokenResult.allNonFuzzy
        ? isPrevious
          ? 'previous_name_token'
          : 'name_token'
        : isPrevious
          ? 'previous_name_fuzzy'
          : 'name_fuzzy',
      matchedPreviousName: isPrevious ? previousRaw : null,
    };
  }

  // 5. Fallback when user included a legal suffix that doesn't match the record's
  // exact suffix (e.g., "Udayan Healthcare Limited" vs "Udayan Healthcare Private Limited").
  // Ranked below exact/prefix matches so the true suffix match always wins.
  if (queryHasExplicitSuffix && qCore.length > 0) {
    const coreTokenResult = matchTokens(queryProfile.coreTokens, targetProfile.coreTokens);
    if (coreTokenResult) {
      const base = isPrevious ? SCORE_TIERS.PREVIOUS_TOKENS_FUZZY : SCORE_TIERS.NAME_TOKENS_FUZZY;
      return {
        score: base - 10 + coreTokenResult.adjustment,
        matchType: isPrevious ? 'previous_name_partial_suffix' : 'name_partial_suffix',
        matchedPreviousName: isPrevious ? previousRaw : null,
      };
    }
  }

  return null;
}

function evaluateRecord(company, queryProfile, normalizedId, allowIdentifierMatch) {
  let best = null;
  const { identifier, name, previousEntries } = company.searchIndex;

  if (allowIdentifierMatch && identifier) {
    if (identifier === normalizedId) {
      return {
        score: SCORE_TIERS.IDENTIFIER_EXACT,
        matchType: 'identifier_exact',
        matchedPreviousName: null,
      };
    }
    if (normalizedId.length >= MIN_IDENTIFIER_PREFIX_LENGTH && identifier.startsWith(normalizedId)) {
      best = {
        score: SCORE_TIERS.IDENTIFIER_PREFIX + Math.min(20, normalizedId.length),
        matchType: 'identifier_prefix',
        matchedPreviousName: null,
      };
    } else if (
      normalizedId.length >= MIN_IDENTIFIER_PARTIAL_LENGTH &&
      /\d/.test(normalizedId) &&
      identifier.includes(normalizedId)
    ) {
      best = {
        score: SCORE_TIERS.IDENTIFIER_PARTIAL + Math.min(20, normalizedId.length),
        matchType: 'identifier_partial',
        matchedPreviousName: null,
      };
    }
  }

  const nameMatch = evaluateTextProfile(queryProfile, name, false, null);
  if (nameMatch && (!best || nameMatch.score > best.score)) {
    best = nameMatch;
  }

  for (let i = 0; i < previousEntries.length; i += 1) {
    const entry = previousEntries[i];
    const previousMatch = evaluateTextProfile(queryProfile, entry.profile, true, entry.raw);
    if (previousMatch && (!best || previousMatch.score > best.score)) {
      best = previousMatch;
    }
  }

  return best;
}

function matchesFilters(company, stateFilter, statusFilter) {
  if (stateFilter && company.state !== stateFilter) return false;
  if (statusFilter && company.status !== statusFilter) return false;
  return true;
}

function compareResults(a, b, sortMode, hasActiveQuery) {
  if (sortMode === 'name') {
    const nameDiff = a.company.name.localeCompare(b.company.name);
    if (nameDiff !== 0) return nameDiff;
    return a.company.companyNumber.localeCompare(b.company.companyNumber);
  }

  if (sortMode === 'newest') {
    const dateA = a.company.incorporated ?? '';
    const dateB = b.company.incorporated ?? '';
    if (dateA !== dateB) return dateB.localeCompare(dateA);
    const nameDiff = a.company.name.localeCompare(b.company.name);
    if (nameDiff !== 0) return nameDiff;
    return a.company.companyNumber.localeCompare(b.company.companyNumber);
  }

  if (hasActiveQuery && b.score !== a.score) {
    return b.score - a.score;
  }

  const nameDiff = a.company.name.localeCompare(b.company.name);
  if (nameDiff !== 0) return nameDiff;
  return a.company.companyNumber.localeCompare(b.company.companyNumber);
}

/**
 * Builds a lightweight token vocabulary from the loaded dataset for grounded
 * "Did you mean ...?" spelling suggestions when a query yields zero results.
 */
export function buildSuggestionIndex(records) {
  const tokenCounts = new Map();

  for (let i = 0; i < records.length; i += 1) {
    const { name, previousEntries } = records[i].searchIndex;
    for (const token of name.canonicalTokens) {
      if (GENERIC_LEGAL_TOKENS.has(token) || token.length < 3) continue;
      tokenCounts.set(token, (tokenCounts.get(token) ?? 0) + 1);
    }
    for (const entry of previousEntries) {
      for (const token of entry.profile.canonicalTokens) {
        if (GENERIC_LEGAL_TOKENS.has(token) || token.length < 3) continue;
        tokenCounts.set(token, (tokenCounts.get(token) ?? 0) + 1);
      }
    }
  }

  return [...tokenCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([token, count]) => ({ token, count }));
}

function findSpellingSuggestion(records, queryProfile, vocab) {
  if (!vocab || vocab.length === 0) return null;
  const tokens = queryProfile.canonicalTokens;
  if (tokens.length === 0 || tokens.length > 6) return null;

  let changed = false;
  const corrected = [];

  for (const token of tokens) {
    if (GENERIC_LEGAL_TOKENS.has(token)) {
      corrected.push(token);
      continue;
    }

    const exactHit = vocab.find((item) => item.token === token);
    if (exactHit) {
      corrected.push(token);
      continue;
    }

    if (token.length < SUGGESTION_MIN_TOKEN_LENGTH) {
      return null;
    }

    const maxDist = Math.min(3, Math.floor(token.length * SUGGESTION_MAX_EDIT_RATIO));
    let bestToken = null;
    let bestDist = Infinity;
    let bestCount = -1;

    for (const entry of vocab) {
      if (Math.abs(entry.token.length - token.length) > maxDist) continue;
      const dist = damerauLevenshtein(token, entry.token, maxDist);
      if (dist <= maxDist) {
        if (dist < bestDist || (dist === bestDist && entry.count > bestCount)) {
          bestDist = dist;
          bestToken = entry.token;
          bestCount = entry.count;
        }
      }
    }

    if (!bestToken) return null;
    changed = true;
    corrected.push(bestToken);
  }

  if (!changed) return null;

  const candidateText = corrected.join(' ');
  const candidateProfile = buildTextProfile(candidateText);
  const hasRealMatch = records.some(
    (company) => evaluateRecord(company, candidateProfile, '', false) !== null,
  );
  if (!hasRealMatch) return null;

  return corrected
    .map((token) => token.charAt(0).toUpperCase() + token.slice(1))
    .join(' ');
}

export function searchCompanies(
  records,
  { query = '', state = '', status = '', sort = 'relevance' } = {},
  suggestionIndex = null,
) {
  const safeRaw = typeof query === 'string' ? query : '';
  const trimmedRaw = safeRaw.trim();
  const queryTruncated = trimmedRaw.length > MAX_QUERY_LENGTH;
  const effectiveQuery = queryTruncated ? trimmedRaw.slice(0, MAX_QUERY_LENGTH) : trimmedRaw;

  const stateFilter = typeof state === 'string' ? state.trim() : '';
  const statusFilter = typeof status === 'string' ? status.trim() : '';
  const hasActiveFilters = Boolean(stateFilter || statusFilter);

  const queryProfile = buildTextProfile(effectiveQuery);
  const normalizedId = normalizeIdentifier(effectiveQuery);
  const hasActiveQuery = effectiveQuery.length > 0;
  const hasSearchableTokens = queryProfile.canonical.length > 0 || normalizedId.length > 0;

  if (!hasActiveQuery && !hasActiveFilters) {
    return {
      results: [],
      totalCount: 0,
      unfilteredMatchCount: 0,
      hasActiveQuery: false,
      hasActiveFilters: false,
      queryTruncated: false,
      effectiveQuery: '',
      suggestion: null,
    };
  }

  if (hasActiveQuery && !hasSearchableTokens) {
    return {
      results: [],
      totalCount: 0,
      unfilteredMatchCount: 0,
      hasActiveQuery: true,
      hasActiveFilters,
      queryTruncated,
      effectiveQuery,
      suggestion: null,
    };
  }

  if (!hasActiveQuery && hasActiveFilters) {
    const filtered = records
      .filter((company) => matchesFilters(company, stateFilter, statusFilter))
      .map((company) => ({
        company,
        score: 0,
        matchType: 'filter_only',
        matchedPreviousName: null,
      }))
      .sort((a, b) => compareResults(a, b, sort === 'relevance' ? 'name' : sort, false));

    return {
      results: filtered,
      totalCount: filtered.length,
      unfilteredMatchCount: records.length,
      hasActiveQuery: false,
      hasActiveFilters: true,
      queryTruncated: false,
      effectiveQuery: '',
      suggestion: null,
    };
  }

  const allowIdentifierMatch = isIdentifierCandidate(normalizedId);
  const allMatches = [];

  for (let i = 0; i < records.length; i += 1) {
    const company = records[i];
    const evaluation = evaluateRecord(company, queryProfile, normalizedId, allowIdentifierMatch);
    if (!evaluation) continue;
    allMatches.push({
      company,
      score: evaluation.score,
      matchType: evaluation.matchType,
      matchedPreviousName: evaluation.matchedPreviousName,
    });
  }

  const unfilteredMatchCount = allMatches.length;
  const filteredMatches = hasActiveFilters
    ? allMatches.filter((item) => matchesFilters(item.company, stateFilter, statusFilter))
    : allMatches;

  filteredMatches.sort((a, b) => compareResults(a, b, sort, true));

  let suggestion = null;
  if (unfilteredMatchCount === 0 && !allowIdentifierMatch && queryProfile.canonicalTokens.length > 0) {
    const vocab = suggestionIndex ?? buildSuggestionIndex(records);
    suggestion = findSpellingSuggestion(records, queryProfile, vocab);
  }

  return {
    results: filteredMatches,
    totalCount: filteredMatches.length,
    unfilteredMatchCount,
    hasActiveQuery: true,
    hasActiveFilters,
    queryTruncated,
    effectiveQuery,
    suggestion,
  };
}
