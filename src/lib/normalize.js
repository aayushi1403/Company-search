export const MAX_QUERY_LENGTH = 200;

/**
 * Only suffix abbreviations observed in the supplied dataset (old_name uses
 * "Pvt Ltd" while current names use "Private Limited" / "Limited").
 * LLP is intentionally not mapped to private/limited and never stripped.
 */
const LEGAL_SUFFIX_CANONICAL_MAP = new Map([
  ['pvt', 'private'],
  ['ltd', 'limited'],
]);

const STRIPPABLE_TRAILING_SUFFIXES = [
  ['private', 'limited'],
  ['limited'],
  ['private'],
];

/**
 * Normalizes free text for matching: NFKC Unicode normalization, lowercasing,
 * replacing punctuation (such as parentheses around "(India)") with spaces,
 * and collapsing repeated whitespace.
 */
export function normalizeText(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function tokenizeText(value) {
  const normalized = normalizeText(value);
  return normalized ? normalized.split(' ') : [];
}

export function canonicalizeTokens(tokens) {
  return tokens.map((token) => LEGAL_SUFFIX_CANONICAL_MAP.get(token) ?? token);
}

/**
 * Strips trailing "private limited" / "limited" / "private" so queries like
 * "Everline Foods" match "Everline Foods Pvt Ltd" cleanly while preserving
 * meaningful entity tokens such as "llp".
 */
export function stripTrailingLegalSuffix(canonicalTokens) {
  for (const suffix of STRIPPABLE_TRAILING_SUFFIXES) {
    if (canonicalTokens.length <= suffix.length) continue;
    const start = canonicalTokens.length - suffix.length;
    let matches = true;
    for (let i = 0; i < suffix.length; i += 1) {
      if (canonicalTokens[start + i] !== suffix[i]) {
        matches = false;
        break;
      }
    }
    if (matches) {
      return canonicalTokens.slice(0, start);
    }
  }
  return canonicalTokens;
}

/**
 * Normalizes CIN/LLPIN-style identifiers by uppercasing, removing surrounding
 * punctuation, and collapsing internal spaces/hyphens/underscores/dots/slashes.
 */
export function normalizeIdentifier(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .normalize('NFKC')
    .toUpperCase()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .replace(/[\s\-_./]+/g, '');
}

/**
 * Prepares a text field once for search indexing or query evaluation.
 */
export function buildTextProfile(value) {
  const normalized = normalizeText(value);
  const tokens = normalized ? normalized.split(' ') : [];
  const canonicalTokens = canonicalizeTokens(tokens);
  const coreTokens = stripTrailingLegalSuffix(canonicalTokens);

  return {
    normalized,
    canonical: canonicalTokens.join(' '),
    core: coreTokens.join(' '),
    tokens,
    canonicalTokens,
    coreTokens,
  };
}

/**
 * Returns conservative maximum edit distance for a single token.
 * Short tokens (<= 3 chars) require exact or prefix matching to avoid noise.
 */
export function getMaxEditDistance(length) {
  if (length <= 3) return 0;
  if (length <= 6) return 1;
  return 2;
}

/**
 * Optimal string alignment (Damerau-Levenshtein variant) supporting insertions,
 * deletions, substitutions, and adjacent character transpositions.
 * Uses early exit when exceeding maxDistance.
 */
export function damerauLevenshtein(a, b, maxDistance = 2) {
  if (a === b) return 0;
  const lenA = a.length;
  const lenB = b.length;

  if (Math.abs(lenA - lenB) > maxDistance) return maxDistance + 1;
  if (lenA === 0) return lenB <= maxDistance ? lenB : maxDistance + 1;
  if (lenB === 0) return lenA <= maxDistance ? lenA : maxDistance + 1;

  let prevPrev = new Array(lenB + 1);
  let prev = new Array(lenB + 1);
  let curr = new Array(lenB + 1);

  for (let j = 0; j <= lenB; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= lenA; i += 1) {
    curr[0] = i;
    let rowMin = curr[0];
    const chA = a.charCodeAt(i - 1);

    for (let j = 1; j <= lenB; j += 1) {
      const cost = chA === b.charCodeAt(j - 1) ? 0 : 1;
      let val = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost,
      );

      if (
        i > 1 &&
        j > 1 &&
        chA === b.charCodeAt(j - 2) &&
        a.charCodeAt(i - 2) === b.charCodeAt(j - 1)
      ) {
        val = Math.min(val, prevPrev[j - 2] + 1);
      }

      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }

    if (rowMin > maxDistance) {
      return maxDistance + 1;
    }

    const temp = prevPrev;
    prevPrev = prev;
    prev = curr;
    curr = temp;
  }

  return prev[lenB];
}
