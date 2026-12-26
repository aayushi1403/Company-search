# FileSure — Company Search

A client-side search interface over a supplied dataset of 600 fictional Indian companies. Supports lookup by current registered name, previous name, or Corporate Identification Number (CIN), with conservative typo tolerance, transparent relevance ranking, and state/status filtering.

> Note: The supplied CSV contains fictional sample records. This application does not call MCA APIs or represent official live registry data.

🚀 Live Demo: https://company-search-9uyn.vercel.app/

## Implemented features

- Current-name, previous-name, and CIN search (case-insensitive, punctuation- and whitespace-normalized, `Pvt`/`Ltd` canonicalized).
- Conservative typo tolerance using token-level Damerau-Levenshtein distance plus grounded `"Did you mean …?"` suggestions when unfiltered results are empty.
- Explicit previous-name match indicator (`Matched previous name: …`) when a record matches via `old_name`, while keeping the current registered name as the primary result.
- Dynamic `State` and `Status` filters derived from the CSV, `Clear filters` preserving the query, and `Sort` (`Relevance`, `Name (A–Z)`, `Newest incorporated`) shown when more than one result is returned.
- URL query synchronization (`q`, `state`, `status`) supporting refresh and browser Back/Forward navigation; invalid URL filter params are cleared once the dataset loads.
- Distinct states for loading, initial empty, results, blocked-by-filters (reporting excluded count), zero results, long-query truncation notice (`200` chars), and load/parse error with retry.
- Responsive layout: 6-column semantic `<table>` at `>= 1024px` (`lg:`), stacked compact record list below `1024px` preserving every field.

## Tech stack

- React 19 + Vite 6 (JavaScript / JSX)
- Tailwind CSS v4 (`@tailwindcss/vite`) with design tokens in `src/index.css`
- Self-hosted Inter variable font (`@fontsource-variable/inter`) — zero external font or API requests at runtime
- Lucide React for icons
- Papa Parse for CSV parsing
- Vitest + React Testing Library + jsdom for automated tests

## Local setup, tests, and build

```bash
npm install
npm run dev       # local dev server
npm test          # run Vitest suite
npm run build     # production build into dist/
npm run preview   # serve the built dist/ bundle locally
```

No ESLint script is configured in this repository.

## Actual CSV dataset

Source: `public/data/companies.csv` (61,117 bytes, 600 unique rows, UTF-8, LF line endings, no BOM or quoted fields), downloaded from `https://careers.filesure.in/public/data/companies.csv`.

- **Headers (7)**: `company_number`, `name`, `old_name`, `state`, `incorporated`, `status`, `paid_up_capital_inr`.
- **Identifiers**: 600 unique 21-character uppercase CINs — **506 `PTC`** (Private Limited) and **94 `PLC`** (Public Limited). **0 LLPs / 0 LLPINs** appear in the file, so UI copy refers to `CIN` rather than `CIN / LLPIN`.
- **Names**: Max length 45 (`Orchidale Electricals (India) Private Limited`). 20 rows contain `(India)` parentheses. 132 exact duplicate current-name groups exist, including same-name, same-state twins.
- **Previous names**: 90 populated rows (single string per row; 35 use `Pvt Ltd`, 42 use `Private Limited`, 13 use `Limited`). 29 overlap with another company's current name.
- **States (10, 0 missing)**: Delhi, Gujarat, Karnataka, Kerala, Maharashtra, Rajasthan, Tamil Nadu, Telangana, Uttar Pradesh, West Bengal.
- **Statuses (4, 0 missing)**: `Active` (339), `Amalgamated` (91), `Strike Off` (85), `Under Liquidation` (85).
- **Dates & capital**: `incorporated` spans `1985-01-05` to `2024-12-17`; `paid_up_capital_inr` spans `200000` to `49900000`.

Because the CSV is 61 KB (600 rows), client-side parsing and precomputed search indexes keep search fast without a backend, database, or external search service.

## Search and ranking approach

Search logic lives in `src/lib/normalize.js` and `src/lib/companySearch.js`, decoupled from React.

- **Normalization**: NFKC Unicode normalization, lowercasing, punctuation-to-space, collapsed whitespace, `pvt` → `private`, `ltd` → `limited`. `llp` is never equated to `private`/`limited` and never stripped. Trailing legal suffixes are stripped only in a separate `core` projection so `"Everline Foods"` matches `"Everline Foods Pvt Ltd"` while keeping `Private Limited` distinct from `Limited` on full-name queries.
- **Exact CIN vs fuzzy names**: CIN matching is intentionally conservative (exact, prefix `>= 3`, or digit-bearing substring `>= 4`, with case/space/hyphen normalization). Fuzzy edit distance is never applied to CINs because a one-character difference can identify a different legal entity.
- **Fuzzy matching**: Token-level optimal-string-alignment Damerau-Levenshtein (insertions, deletions, substitutions, adjacent transpositions) with early exit: token length `<= 3` exact/prefix only, `4–6` max distance `1`, `>= 7` max distance `2`. Query tokens are deduplicated before scoring so repeated words cannot inflate relevance. Generic legal tokens never fuzzy-match company words.
- **Relevance tiers** (each company returned once at its best score): Exact CIN (`1000`) → Exact current name (`900`) → Exact current core (`860`) → Exact previous name (`840`) → Exact previous core (`810`) → CIN prefix (`780`) → Current prefix (`700`) → Previous prefix (`660`) → CIN partial (`620`) → Current all-token (`540`) → Previous all-token (`480`) → Current fuzzy / suffix-mismatch fallback (`380`) → Previous fuzzy (`320`). Ties break deterministically by name (A–Z), then CIN.
- **Duplicate names**: All distinct entities sharing a name are retained (never deduplicated by name) and differentiated by CIN, state, incorporation date, paid-up capital, status, and previous name.

## Key design trade-offs

- **Suffix-mismatch fallback**: A query like `"Udayan Healthcare Limited"` ranks the 2 exact current `Limited` matches (`900`) and 1 exact previous `Limited` match (`840`) above `Udayan Healthcare Private Limited` (`569`), rather than hiding near-twins entirely.
- **Short 4-character typo noise**: Allowing edit distance `1` on 4-letter tokens enables `"Everline Fods"` → `Everline Foods Pvt Ltd`, at the trade-off that a standalone 4-letter string like `"Xgro"` matches `"Agro"` records. Length-3 typos (`"Fdo"`, `"Agx"`, `"Inr"`) do not fuzzy-match.
- **Desktop table breakpoint at `1024px`**: Switching to the stacked list below `1024px` avoids cramped columns at `768px` tablet width where 6 nowrap columns leave insufficient room for company names.
- **History behavior**: Explicit actions (submit, example click, clear, filter changes) push browser history entries so Back/Forward works; debounced keystrokes and invalid URL cleanup use `replaceState`.
- **No pagination or backend**: Proportionate for 600 records; virtualization or server search would be needed only at much larger scale.

## Known limitations

- **Not live MCA data**: Fictional sample dataset only.
- **No LLPs in supplied data**: Parser and `entityType` derivation handle LLPIN format defensively, but real-world LLP edge cases cannot be validated against this CSV because it contains zero LLP records.
- **No ESLint configuration**: Verified with Vitest tests, Vite production build, and headless Chrome + `axe-core` checks.
- **Single-string `old_name` column**: `;` / `|` delimiter splitting is tested on synthetic fixtures only.
- **Automated accessibility check scope**: `axe-core` reported 0 WCAG 2.0/2.1 AA violations on tested desktop and mobile states; automated checks do not guarantee full accessibility compliance across all assistive technologies.
- **No public deployment yet**: Git is not initialized and no GitHub/Vercel deployment exists yet.

## Deployment (Vercel)

Requires no environment variables, API keys, or authentication. `public/data/companies.csv` is bundled into `dist/data/companies.csv` and loaded via `import.meta.env.BASE_URL`.

```bash
git init
git add .
git commit -m "Build FileSure company search app"
git branch -M main
git remote add origin https://github.com/<your-username>/<repo-name>.git
git push -u origin main
```

Import the repository into Vercel with Framework preset `Vite`, Build command `npm run build`, and Output directory `dist`. Verify direct load, example searches, filters, and page refresh with `?q=...` parameters on the deployed URL.

## AI usage documentation

`ai-chats/` currently contains only an empty `.gitkeep` placeholder and is **not** completed documentation. Before submission, manually export all original, unedited AI conversation transcripts (including prompts, mistakes, and debugging steps) as Markdown into `ai-chats/`, create public share links if required, and include any separate AI tool conversations used during development.
