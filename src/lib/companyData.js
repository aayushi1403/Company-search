import Papa from 'papaparse';
import { buildTextProfile, normalizeIdentifier } from './normalize.js';

export const DEFAULT_CSV_PATH = `${import.meta.env.BASE_URL}data/companies.csv`;

const REQUIRED_HEADERS = ['company_number', 'name'];
const CIN_PATTERN = /^[UL]\d{5}[A-Z]{2}\d{4}([A-Z]{3})\d{6}$/;
const LLPIN_PATTERN = /^[A-Z]{3}-?\d{4}$/;

/**
 * Splits delimited previous names only on semicolons or pipes so commas that
 * legitimately appear inside Indian company names are never broken apart.
 */
const PREVIOUS_NAME_DELIMITERS = /\s*[;|]\s*/;

function cleanOptionalString(value) {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parsePreviousNames(value) {
  const cleaned = cleanOptionalString(value);
  if (!cleaned) return [];
  const seen = new Set();
  const names = [];

  for (const part of cleaned.split(PREVIOUS_NAME_DELIMITERS)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(trimmed);
  }
  return names;
}

function deriveEntityType(companyNumber) {
  const normalized = normalizeIdentifier(companyNumber);
  const cinMatch = CIN_PATTERN.exec(normalized);
  if (cinMatch) {
    const code = cinMatch[1];
    if (code === 'PTC') return 'Private Limited';
    if (code === 'PLC') return 'Public Limited';
    return null;
  }
  if (LLPIN_PATTERN.test(normalized)) {
    return 'LLP';
  }
  return null;
}

function parsePaidUpCapital(value) {
  const cleaned = cleanOptionalString(value);
  if (cleaned === null) return null;
  const numericText = cleaned.replace(/,/g, '');
  if (!/^\d+(\.\d+)?$/.test(numericText)) return null;
  const parsed = Number(numericText);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function mapRawRow(row, index) {
  const companyNumber = cleanOptionalString(row.company_number);
  const name = cleanOptionalString(row.name);
  if (!companyNumber || !name) return null;

  const previousNames = parsePreviousNames(row.old_name);
  const state = cleanOptionalString(row.state);
  const incorporated = cleanOptionalString(row.incorporated);
  const status = cleanOptionalString(row.status);
  const paidUpCapitalInr = parsePaidUpCapital(row.paid_up_capital_inr);
  const entityType = deriveEntityType(companyNumber);

  return {
    id: `${companyNumber}-${index}`,
    sourceIndex: index,
    companyNumber,
    name,
    previousNames,
    state,
    incorporated,
    status,
    paidUpCapitalInr,
    entityType,
    searchIndex: {
      identifier: normalizeIdentifier(companyNumber),
      name: buildTextProfile(name),
      previousEntries: previousNames.map((previousName) => ({
        raw: previousName,
        profile: buildTextProfile(previousName),
      })),
    },
  };
}

/**
 * Parses raw CSV text into normalized internal company records and derived
 * filter options. Throws on malformed/missing-header CSV so callers surface
 * a real error state rather than rendering zero records.
 */
export function parseCompanyCsv(csvText) {
  if (typeof csvText !== 'string' || csvText.trim().length === 0) {
    throw new Error('Company dataset file is empty.');
  }

  // Guard against SPA fallback returning HTML when the CSV asset is missing.
  const trimmedStart = csvText.trimStart().slice(0, 64).toLowerCase();
  if (trimmedStart.startsWith('<!doctype html') || trimmedStart.startsWith('<html')) {
    throw new Error('Received an HTML page instead of the CSV dataset.');
  }

  const parsed = Papa.parse(csvText, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (header) => header.replace(/^\uFEFF/, '').trim(),
  });

  if (parsed.errors.length > 0 && parsed.data.length === 0) {
    throw new Error(`Failed to parse CSV: ${parsed.errors[0].message}`);
  }

  const headers = parsed.meta.fields ?? [];
  const missingHeaders = REQUIRED_HEADERS.filter((header) => !headers.includes(header));
  if (missingHeaders.length > 0) {
    throw new Error(
      `CSV dataset is missing required columns: ${missingHeaders.join(', ')}.`,
    );
  }

  const seenNumbers = new Set();
  const records = [];
  let duplicateCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < parsed.data.length; i += 1) {
    const company = mapRawRow(parsed.data[i], i);
    if (!company) {
      skippedCount += 1;
      continue;
    }

    const dedupeKey = company.searchIndex.identifier;
    if (seenNumbers.has(dedupeKey)) {
      duplicateCount += 1;
      continue;
    }
    seenNumbers.add(dedupeKey);
    records.push(company);
  }

  if (records.length === 0) {
    throw new Error('CSV dataset contains no valid company records.');
  }

  const states = [...new Set(records.map((r) => r.state).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );
  const statuses = [...new Set(records.map((r) => r.status).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );

  const hasLlps = records.some((r) => r.entityType === 'LLP');
  const previousNameCount = records.filter((r) => r.previousNames.length > 0).length;

  return {
    records,
    states,
    statuses,
    meta: {
      totalRecords: records.length,
      previousNameCount,
      duplicateCount,
      skippedCount,
      hasLlps,
      parseWarningCount: parsed.errors.length,
    },
  };
}

export async function loadCompanies({ url = DEFAULT_CSV_PATH, signal } = {}) {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Unable to load company dataset (HTTP ${response.status}).`);
  }
  const csvText = await response.text();
  return parseCompanyCsv(csvText);
}
