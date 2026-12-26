import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCompanyCsv } from './companyData.js';
import { SCORE_TIERS, buildSuggestionIndex, searchCompanies } from './companySearch.js';
import { formatCurrencyInr, formatIncorporatedDate, getStatusPresentation } from './format.js';
import { MAX_QUERY_LENGTH } from './normalize.js';

const csvPath = path.resolve(process.cwd(), 'public/data/companies.csv');
const rawCsv = readFileSync(csvPath, 'utf8');
const dataset = parseCompanyCsv(rawCsv);
const suggestionIndex = buildSuggestionIndex(dataset.records);

const syntheticCsv = [
  'company_number,name,old_name,state,incorporated,status,paid_up_capital_inr',
  'U11111MH2020PTC000001,Alpha Omega Ventures Private Limited,Beta One Pvt Ltd; Gamma Two Limited,Maharashtra,2020-01-10,Active,1000000',
  'U22222DL2021PTC000002,Sparse Metadata Company Private Limited,,,,Under Review,',
  'AAZ-1234,Meridian Advisory LLP,Meridian Consulting LLP,Karnataka,2019-05-05,Active,500000',
  'U33333KA2022PTC000003,Meridian Advisory Private Limited,,Karnataka,2022-06-06,Active,500000',
  'U11111MH2020PTC000001,Duplicate Number Ignored Private Limited,,Gujarat,2020-01-10,Active,2000000',
].join('\n');
const syntheticDataset = parseCompanyCsv(syntheticCsv);

describe('CSV parsing and validation', () => {
  it('loads all 600 unique fictional companies and derives dataset filters', () => {
    expect(dataset.records).toHaveLength(600);
    expect(dataset.states).toHaveLength(10);
    expect(dataset.statuses).toEqual([
      'Active',
      'Amalgamated',
      'Strike Off',
      'Under Liquidation',
    ]);
    expect(dataset.meta.previousNameCount).toBe(90);
    expect(dataset.meta.hasLlps).toBe(false);
    expect(dataset.meta.duplicateCount).toBe(0);
    expect(dataset.meta.skippedCount).toBe(0);
  });

  it('derives entity type from CIN/LLPIN and deduplicates duplicate company numbers', () => {
    expect(syntheticDataset.records).toHaveLength(4);
    expect(syntheticDataset.meta.duplicateCount).toBe(1);
    expect(syntheticDataset.records[0].previousNames).toEqual([
      'Beta One Pvt Ltd',
      'Gamma Two Limited',
    ]);
    expect(syntheticDataset.records[2].entityType).toBe('LLP');
    expect(syntheticDataset.records[3].entityType).toBe('Private Limited');
  });

  it('handles missing optional metadata gracefully without fabricating values', () => {
    const sparse = syntheticDataset.records.find(
      (r) => r.companyNumber === 'U22222DL2021PTC000002',
    );
    expect(sparse.previousNames).toEqual([]);
    expect(sparse.state).toBeNull();
    expect(sparse.incorporated).toBeNull();
    expect(sparse.paidUpCapitalInr).toBeNull();
    expect(formatIncorporatedDate(sparse.incorporated)).toBe('—');
    expect(formatCurrencyInr(sparse.paidUpCapitalInr)).toBe('—');
  });

  it('throws clear errors on empty CSV, HTML fallback, or missing required columns', () => {
    expect(() => parseCompanyCsv('')).toThrow(/empty/i);
    expect(() => parseCompanyCsv('<!doctype html><html></html>')).toThrow(/HTML/i);
    expect(() => parseCompanyCsv('foo,bar\n1,2')).toThrow(/required columns/i);
  });
});

describe('Company search relevance and edge cases', () => {
  it('1. finds exact current company name', () => {
    const outcome = searchCompanies(
      dataset.records,
      { query: 'Chandika Textiles Private Limited' },
      suggestionIndex,
    );
    expect(outcome.results.length).toBeGreaterThanOrEqual(3);
    expect(outcome.results[0].company.name).toBe('Chandika Textiles Private Limited');
    expect(outcome.results[0].score).toBe(SCORE_TIERS.NAME_EXACT);
    expect(outcome.results[0].matchType).toBe('name_exact');
  });

  it('2. matches company name case-insensitively and ranks exact suffix matches above variants', () => {
    const outcome = searchCompanies(
      dataset.records,
      { query: 'zEpHyRuS eLeCtRiCaLs pRiVaTe lImItEd' },
      suggestionIndex,
    );
    expect(outcome.results.length).toBeGreaterThanOrEqual(2);
    const exactMatches = outcome.results.filter((r) => r.score === SCORE_TIERS.NAME_EXACT);
    expect(exactMatches).toHaveLength(2);
    expect(
      exactMatches.every((r) => r.company.name === 'Zephyrus Electricals Private Limited'),
    ).toBe(true);
    expect(outcome.results.slice(0, 2)).toEqual(exactMatches);
    // Any related suffix variants (e.g., Public Limited) rank strictly lower.
    for (const variant of outcome.results.slice(2)) {
      expect(variant.score).toBeLessThan(SCORE_TIERS.NAME_EXACT);
    }
  });

  it('3. finds exact company identifier (CIN)', () => {
    const outcome = searchCompanies(
      dataset.records,
      { query: 'U86586MH2014PLC102740' },
      suggestionIndex,
    );
    expect(outcome.results).toHaveLength(1);
    expect(outcome.results[0].company.name).toBe('Vasundhra Packaging Limited');
    expect(outcome.results[0].score).toBe(SCORE_TIERS.IDENTIFIER_EXACT);
    expect(outcome.results[0].matchType).toBe('identifier_exact');
  });

  it('4. normalizes identifier spaces (including double spaces), hyphens, and lowercase', () => {
    const outcome = searchCompanies(
      dataset.records,
      { query: ' u86586  mh-2014 plc 102740 ' },
      suggestionIndex,
    );
    expect(outcome.results).toHaveLength(1);
    expect(outcome.results[0].company.companyNumber).toBe('U86586MH2014PLC102740');
    expect(outcome.results[0].score).toBe(SCORE_TIERS.IDENTIFIER_EXACT);

    const oneCharOff = searchCompanies(
      dataset.records,
      { query: 'U86586MH2014PLC102741' },
      suggestionIndex,
    );
    expect(oneCharOff.results).toHaveLength(0);
  });

  it('supports CIN prefix and digit-bearing partial matches conservatively', () => {
    const prefix = searchCompanies(dataset.records, { query: 'U86586MH2014' }, suggestionIndex);
    expect(prefix.results.some((r) => r.company.companyNumber === 'U86586MH2014PLC102740')).toBe(
      true,
    );
    expect(prefix.results[0].matchType).toBe('identifier_prefix');

    const partial = searchCompanies(dataset.records, { query: '100411' }, suggestionIndex);
    expect(partial.results).toHaveLength(1);
    expect(partial.results[0].company.companyNumber).toBe('U91543WB1991PTC100411');
  });

  it('5. matches current-name prefixes cleanly', () => {
    const outcome = searchCompanies(dataset.records, { query: 'Tarangini Chem' }, suggestionIndex);
    expect(outcome.results.length).toBeGreaterThanOrEqual(5);
    expect(outcome.results.every((r) => r.company.name.startsWith('Tarangini Chem'))).toBe(true);
  });

  it('6. matches partial multiword company names regardless of word order', () => {
    const outcome = searchCompanies(
      dataset.records,
      { query: 'logistics manthan' },
      suggestionIndex,
    );
    expect(outcome.results.length).toBeGreaterThanOrEqual(5);
    expect(
      outcome.results.every((r) => r.company.name.toLowerCase().includes('manthan logistics')),
    ).toBe(true);
  });

  it('7. handles one-character insertion typos', () => {
    const outcome = searchCompanies(
      dataset.records,
      { query: 'Manthaan Logistics' },
      suggestionIndex,
    );
    expect(outcome.results.some((r) => r.company.name === 'Manthan Logistics Private Limited')).toBe(
      true,
    );
  });

  it('8. handles one-character deletion typos', () => {
    const outcome = searchCompanies(
      dataset.records,
      { query: 'Kaverya Tradng' },
      suggestionIndex,
    );
    expect(outcome.results.some((r) => r.company.name === 'Kaveriya Trading Private Limited')).toBe(
      true,
    );
  });

  it('9. handles one-character substitution typos', () => {
    const outcome = searchCompanies(
      dataset.records,
      { query: 'Falcunry Softwere' },
      suggestionIndex,
    );
    expect(
      outcome.results.some((r) => r.company.name === 'Falconry Software Private Limited'),
    ).toBe(true);
  });

  it('10. handles adjacent character transpositions', () => {
    const outcome = searchCompanies(
      dataset.records,
      { query: 'Manthna Logsitics' },
      suggestionIndex,
    );
    expect(outcome.results.some((r) => r.company.name === 'Manthan Logistics Private Limited')).toBe(
      true,
    );
  });

  it('11. finds exact previous-name matches and normalizes Pvt Ltd vs Private Limited', () => {
    const viaShort = searchCompanies(
      dataset.records,
      { query: 'Everline Foods Pvt Ltd' },
      suggestionIndex,
    );
    expect(viaShort.results).toHaveLength(1);
    expect(viaShort.results[0].company.companyNumber).toBe('U91543WB1991PTC100411');
    expect(viaShort.results[0].company.name).toBe('Quillon Agro India Private Limited');
    expect(viaShort.results[0].matchedPreviousName).toBe('Everline Foods Pvt Ltd');
    expect(viaShort.results[0].score).toBe(SCORE_TIERS.PREVIOUS_EXACT);

    const viaExpanded = searchCompanies(
      dataset.records,
      { query: 'Everline Foods Private Limited' },
      suggestionIndex,
    );
    expect(viaExpanded.results).toHaveLength(1);
    expect(viaExpanded.results[0].company.companyNumber).toBe('U91543WB1991PTC100411');
    expect(viaExpanded.results[0].matchedPreviousName).toBe('Everline Foods Pvt Ltd');
  });

  it('12. handles typos in previous names', () => {
    const outcome = searchCompanies(
      dataset.records,
      { query: 'Everlne Fods Pvt Ltd' },
      suggestionIndex,
    );
    expect(outcome.results.some((r) => r.company.companyNumber === 'U91543WB1991PTC100411')).toBe(
      true,
    );
    const match = outcome.results.find((r) => r.company.companyNumber === 'U91543WB1991PTC100411');
    expect(match.matchedPreviousName).toBe('Everline Foods Pvt Ltd');
  });

  it('13. supports records with multiple previous names without duplication', () => {
    const first = searchCompanies(syntheticDataset.records, { query: 'Beta One' });
    expect(first.results).toHaveLength(1);
    expect(first.results[0].matchedPreviousName).toBe('Beta One Pvt Ltd');

    const second = searchCompanies(syntheticDataset.records, { query: 'Gamma Two Limited' });
    expect(second.results).toHaveLength(1);
    expect(second.results[0].matchedPreviousName).toBe('Gamma Two Limited');
  });

  it('14. returns a company only once when both current and previous names match', () => {
    const outcome = searchCompanies(dataset.records, { query: 'Nilgirica' }, suggestionIndex);
    const matches = outcome.results.filter(
      (r) => r.company.companyNumber === 'U89543RJ2020PTC122468',
    );
    expect(matches).toHaveLength(1);
    expect(matches[0].company.previousNames).toEqual(['Nilgirica Foods Private Limited']);
  });

  it('15. returns distinct near-identical companies with differentiating fields preserved', () => {
    const outcome = searchCompanies(
      dataset.records,
      { query: 'Yashodeep Agro Private Limited', state: 'Delhi' },
      suggestionIndex,
    );
    expect(outcome.results).toHaveLength(2);
    const numbers = outcome.results.map((r) => r.company.companyNumber);
    expect(numbers).toEqual(['U20269DL1985PTC126715', 'U49764DL2015PTC170829']);
  });

  it('16. ranks exact identifier above prefix or partial matches', () => {
    const outcome = searchCompanies(
      dataset.records,
      { query: 'U86586MH2014PLC102740' },
      suggestionIndex,
    );
    expect(outcome.results[0].matchType).toBe('identifier_exact');
    expect(outcome.results[0].score).toBe(SCORE_TIERS.IDENTIFIER_EXACT);
  });

  it('17. ranks exact current name and exact previous name above weaker suffix or fuzzy matches', () => {
    const outcome = searchCompanies(
      dataset.records,
      { query: 'Udayan Healthcare Limited' },
      suggestionIndex,
    );
    expect(outcome.results[0].company.name).toBe('Udayan Healthcare Limited');
    expect(outcome.results[1].company.name).toBe('Udayan Healthcare Limited');
    expect(outcome.results[2].company.companyNumber).toBe('U86586MH2014PLC102740');
    expect(outcome.results[2].matchedPreviousName).toBe('Udayan Healthcare Limited');
    expect(outcome.results[2].score).toBe(SCORE_TIERS.PREVIOUS_EXACT);
    // Private Limited variant ranks strictly below exact Limited current/previous matches
    const privateIdx = outcome.results.findIndex(
      (r) => r.company.name === 'Udayan Healthcare Private Limited',
    );
    expect(privateIdx).toBeGreaterThan(2);
    expect(outcome.results[privateIdx].score).toBeLessThan(SCORE_TIERS.PREVIOUS_EXACT);
  });

  it('never equates LLP with Private Limited', () => {
    const llpQuery = searchCompanies(syntheticDataset.records, {
      query: 'Meridian Advisory LLP',
    });
    expect(llpQuery.results).toHaveLength(1);
    expect(llpQuery.results[0].company.companyNumber).toBe('AAZ-1234');
  });

  it('18. returns no results and no random suggestion for unrelated queries', () => {
    const outcome = searchCompanies(
      dataset.records,
      { query: 'zzzzqqqq nonexistentcorp' },
      suggestionIndex,
    );
    expect(outcome.results).toHaveLength(0);
    expect(outcome.suggestion).toBeNull();
  });

  it('provides a grounded Did you mean suggestion when results are empty for a severe typo', () => {
    const outcome = searchCompanies(
      dataset.records,
      { query: 'Manthan Logistxxx' },
      suggestionIndex,
    );
    expect(outcome.results).toHaveLength(0);
    expect(outcome.suggestion).toBe('Manthan Logistics');
  });

  it('19. treats empty query without filters as inactive', () => {
    const outcome = searchCompanies(dataset.records, { query: '' }, suggestionIndex);
    expect(outcome.hasActiveQuery).toBe(false);
    expect(outcome.hasActiveFilters).toBe(false);
    expect(outcome.results).toHaveLength(0);
  });

  it('20. treats whitespace-only query as inactive', () => {
    const outcome = searchCompanies(dataset.records, { query: '   \t\n  ' }, suggestionIndex);
    expect(outcome.hasActiveQuery).toBe(false);
    expect(outcome.results).toHaveLength(0);
  });

  it('21. handles punctuation-heavy queries safely', () => {
    const withParens = searchCompanies(
      dataset.records,
      { query: 'Girnar Infra ((India)) Limited.' },
      suggestionIndex,
    );
    expect(withParens.results[0].company.companyNumber).toBe('U75355DL2019PLC103562');
    expect(withParens.results[0].score).toBe(SCORE_TIERS.NAME_EXACT);

    const symbolsOnly = searchCompanies(
      dataset.records,
      { query: '!!!???###' },
      suggestionIndex,
    );
    expect(symbolsOnly.hasActiveQuery).toBe(true);
    expect(symbolsOnly.results).toHaveLength(0);
  });

  it('22. handles extremely long queries safely with truncation metadata and no repeated-token score inflation', () => {
    const hugeQuery = 'Manthan Logistics '.repeat(300);
    const start = performance.now();
    const outcome = searchCompanies(dataset.records, { query: hugeQuery }, suggestionIndex);
    const elapsedMs = performance.now() - start;

    expect(outcome.queryTruncated).toBe(true);
    expect(outcome.effectiveQuery.length).toBe(MAX_QUERY_LENGTH);
    expect(elapsedMs).toBeLessThan(200);
    expect(outcome.results[0].company.name).toBe('Manthan Logistics Limited');

    const repeated = searchCompanies(dataset.records, { query: 'Bluepeak Bluepeak' }, suggestionIndex);
    const single = searchCompanies(dataset.records, { query: 'Bluepeak' }, suggestionIndex);
    expect(repeated.results).toHaveLength(single.results.length);
    for (const row of repeated.results) {
      expect(row.score).toBeLessThan(SCORE_TIERS.PREVIOUS_PREFIX);
    }
  });

  it('handles 2-char errors in long words, fuzzy prefix typing, and legal-word noise guards', () => {
    const twoChar = searchCompanies(dataset.records, { query: 'Girnar Helthcre' }, suggestionIndex);
    expect(twoChar.results.some((r) => r.company.name === 'Girnar Healthcare Private Limited')).toBe(true);

    // Fuzzy prefix matching while typing (3-5 chars: 1 edit, 6+ chars: up to 2 edits)
    for (const query of ['men', 'ment', 'menth']) {
      const outcome = searchCompanies(dataset.records, { query }, suggestionIndex);
      expect(
        outcome.results.some((r) => r.company.name.startsWith('Manthan ')),
      ).toBe(true);
    }

    // 6+ char fuzzy prefix with 2 edits ("menzhn" vs "mantha" from "manthan")
    const sixChar = searchCompanies(dataset.records, { query: 'menzha' }, suggestionIndex);
    expect(sixChar.results.some((r) => r.company.name.startsWith('Manthan '))).toBe(true);

    // Fuzzy prefix works on previous names too (1 edit on 5-char "evarl" vs "everl")
    const oldFuzzyPrefix = searchCompanies(dataset.records, { query: 'evarl' }, suggestionIndex);
    const prevMatch = oldFuzzyPrefix.results.find(
      (r) => r.company.companyNumber === 'U91543WB1991PTC100411',
    );
    expect(prevMatch).toBeDefined();
    expect(prevMatch.matchedPreviousName).toBe('Everline Foods Pvt Ltd');

    // 5-char fuzzy prefix with 2 edits ("evrli" vs "everl") stays excluded
    expect(
      searchCompanies(dataset.records, { query: 'evrli' }, suggestionIndex).results.some(
        (r) => r.company.companyNumber === 'U91543WB1991PTC100411',
      ),
    ).toBe(false);

    // Exact match and exact prefix rank strictly above fuzzy prefix
    const exactMatch = searchCompanies(dataset.records, { query: 'Manthan' }, suggestionIndex);
    const exactPrefix = searchCompanies(dataset.records, { query: 'Manth' }, suggestionIndex);
    const fuzzyPrefix = searchCompanies(dataset.records, { query: 'Menth' }, suggestionIndex);
    expect(exactMatch.results[0].score).toBeGreaterThan(exactPrefix.results[0].score);
    expect(exactPrefix.results[0].score).toBeGreaterThan(fuzzyPrefix.results[0].score);

    // Tokens shorter than 3 chars and legal-suffix typos still do not fuzzy-match
    expect(searchCompanies(dataset.records, { query: 'me' }, suggestionIndex).results.some((r) => r.company.name.startsWith('Manthan '))).toBe(false);
    expect(searchCompanies(dataset.records, { query: 'Manthan Logistics Pvv' }, suggestionIndex).results).toHaveLength(0);
  });

  it('23. searches records missing previous names cleanly', () => {
    const outcome = searchCompanies(
      dataset.records,
      { query: 'Bluepeak Infra India Limited' },
      suggestionIndex,
    );
    expect(outcome.results[0].company.previousNames).toEqual([]);
    expect(outcome.results[0].matchedPreviousName).toBeNull();
  });

  it('24. handles records with missing optional metadata in search and filters', () => {
    const outcome = searchCompanies(syntheticDataset.records, { query: 'Sparse Metadata' });
    expect(outcome.results).toHaveLength(1);
    expect(outcome.results[0].company.state).toBeNull();
  });

  it('25. applies combined state and status filters accurately', () => {
    const outcome = searchCompanies(
      dataset.records,
      { query: 'Manthan Logistics', state: 'Telangana', status: 'Active' },
      suggestionIndex,
    );
    expect(outcome.results.length).toBe(2);
    expect(
      outcome.results.every(
        (r) => r.company.state === 'Telangana' && r.company.status === 'Active',
      ),
    ).toBe(true);
  });

  it('26. applies state filter alone (browsing without query)', () => {
    const outcome = searchCompanies(dataset.records, { state: 'Telangana' }, suggestionIndex);
    expect(outcome.hasActiveQuery).toBe(false);
    expect(outcome.hasActiveFilters).toBe(true);
    expect(outcome.results).toHaveLength(45);
    expect(outcome.results.every((r) => r.company.state === 'Telangana')).toBe(true);
  });

  it('27. applies status filter alone (browsing without query)', () => {
    const outcome = searchCompanies(
      dataset.records,
      { status: 'Under Liquidation' },
      suggestionIndex,
    );
    expect(outcome.results).toHaveLength(85);
    expect(outcome.results.every((r) => r.company.status === 'Under Liquidation')).toBe(true);
  });

  it('28. reports unfilteredMatchCount when filters eliminate query matches', () => {
    const outcome = searchCompanies(
      dataset.records,
      { query: 'Everline Foods Pvt Ltd', state: 'Maharashtra' },
      suggestionIndex,
    );
    expect(outcome.totalCount).toBe(0);
    expect(outcome.unfilteredMatchCount).toBe(1);
  });

  it('29. orders tied relevance scores deterministically by name then CIN', () => {
    const a = searchCompanies(
      dataset.records,
      { query: 'Parvatiya Trading Private Limited' },
      suggestionIndex,
    );
    const reversed = [...dataset.records].reverse();
    const b = searchCompanies(
      reversed,
      { query: 'Parvatiya Trading Private Limited' },
      suggestionIndex,
    );
    expect(a.results.map((r) => r.company.companyNumber)).toEqual(
      b.results.map((r) => r.company.companyNumber),
    );
  });

  it('30. never treats unknown or missing statuses as Active', () => {
    expect(getStatusPresentation('Under Review')).toEqual({
      label: 'Under Review',
      tone: 'unknown',
    });
    expect(getStatusPresentation(null)).toEqual({
      label: 'Unknown',
      tone: 'unknown',
    });
    expect(getStatusPresentation('Active').tone).toBe('active');
    expect(getStatusPresentation('Strike Off').tone).toBe('inactive');
    expect(getStatusPresentation('Under Liquidation').tone).toBe('caution');
    expect(getStatusPresentation('Amalgamated').tone).toBe('neutral-info');
  });
});
