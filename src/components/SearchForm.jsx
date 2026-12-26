import { useRef } from 'react';
import { Search, X } from 'lucide-react';
import { MAX_QUERY_LENGTH } from '../lib/normalize.js';

/**
 * Representative examples drawn directly from public/data/companies.csv:
 * - Current name with near-identical records across states
 * - Previous name using abbreviated "Pvt Ltd" (only present in old_name)
 * - Exact CIN belonging to a company that also has a previous name
 */
const EXAMPLE_SEARCHES = [
  { label: 'Manthan Logistics', value: 'Manthan Logistics', hint: 'name' },
  { label: 'Everline Foods Pvt Ltd', value: 'Everline Foods Pvt Ltd', hint: 'previous name' },
  { label: 'U86586MH2014PLC102740', value: 'U86586MH2014PLC102740', hint: 'CIN' },
];

export default function SearchForm({
  value,
  onChange,
  onSubmit,
  onClear,
  onSelectExample,
  disabled = false,
  isQueryTruncated = false,
}) {
  const inputRef = useRef(null);

  function handleFormSubmit(event) {
    event.preventDefault();
    onSubmit(value);
  }

  function handleClear() {
    onClear();
    inputRef.current?.focus();
  }

  function handleExampleClick(exampleValue) {
    onSelectExample(exampleValue);
    inputRef.current?.focus();
  }

  const showClear = value.length > 0;

  return (
    <div className="space-y-3">
      <form
        onSubmit={handleFormSubmit}
        role="search"
        aria-label="Search company records"
        className="flex flex-col gap-2.5 sm:flex-row sm:items-stretch"
      >
        <label htmlFor="company-search-input" className="sr-only">
          Company name, previous name or CIN
        </label>

        <div className="group relative flex min-w-0 flex-1 items-center rounded-[8px] border border-border bg-surface shadow-[0_1px_2px_rgba(17,17,17,0.04)] transition-all duration-150 hover:border-ink/30 focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/12 focus-within:shadow-[0_4px_14px_rgba(17,17,17,0.07)]">
          <Search
            aria-hidden="true"
            size={18}
            strokeWidth={1.85}
            className="pointer-events-none ml-3.5 shrink-0 text-muted transition-colors duration-150 group-focus-within:text-accent"
          />
          <input
            ref={inputRef}
            id="company-search-input"
            type="search"
            name="q"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder="Company name, previous name or CIN"
            autoComplete="off"
            spellCheck="false"
            disabled={disabled}
            aria-describedby={isQueryTruncated ? 'query-limit-note' : undefined}
            className="h-12 w-full min-w-0 bg-transparent px-3 text-[16px] text-ink placeholder:text-muted/80 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 [&::-webkit-search-cancel-button]:hidden"
          />
          {showClear && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear search"
              className="mr-1.5 inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-muted transition-all duration-150 hover:bg-accent-soft hover:text-accent active:scale-95"
            >
              <X size={17} strokeWidth={1.85} aria-hidden="true" />
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={disabled}
          className="inline-flex h-12 shrink-0 cursor-pointer items-center justify-center rounded-[8px] bg-accent px-6 text-[15px] font-medium text-white shadow-[0_1px_2px_rgba(189,8,28,0.2)] transition-all duration-150 hover:bg-accent-hover hover:shadow-[0_4px_12px_rgba(189,8,28,0.26)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none"
        >
          Search
        </button>
      </form>

      {isQueryTruncated && (
        <p id="query-limit-note" role="status" className="animate-panel-enter text-[13px] text-caution">
          Matching the first {MAX_QUERY_LENGTH} characters of your query to keep search responsive.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
        <span>Try:</span>
        {EXAMPLE_SEARCHES.map((example) => (
          <button
            key={example.value}
            type="button"
            onClick={() => handleExampleClick(example.value)}
            disabled={disabled}
            className="cursor-pointer rounded-[6px] border border-border bg-surface px-2.5 py-1 text-[12.5px] font-medium text-ink shadow-[0_1px_1px_rgba(17,17,17,0.03)] transition-all duration-150 hover:border-accent-border hover:bg-accent-soft hover:text-accent active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {example.label}
            <span className="sr-only"> ({example.hint})</span>
          </button>
        ))}
      </div>
    </div>
  );
}
