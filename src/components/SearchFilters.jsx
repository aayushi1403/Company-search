import { ChevronDown, X } from 'lucide-react';

export default function SearchFilters({
  states,
  statuses,
  selectedState,
  selectedStatus,
  sortMode,
  onStateChange,
  onStatusChange,
  onSortChange,
  onClearFilters,
  hasActiveQuery,
  hasActiveFilters,
  resultCount,
  showCount = false,
  disabled = false,
}) {
  const countLabel =
    resultCount === 1 ? '1 result' : `${resultCount.toLocaleString('en-IN')} results`;

  return (
    <div className="flex flex-col gap-3 border-b border-border pb-3.5 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
      <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 sm:flex sm:flex-wrap sm:items-end">
        <div className="flex flex-col gap-1">
          <label
            htmlFor="filter-state"
            className="text-[12px] font-medium tracking-[0.02em] text-muted"
          >
            State
          </label>
          <div className="relative">
            <select
              id="filter-state"
              value={selectedState}
              onChange={(event) => onStateChange(event.target.value)}
              disabled={disabled}
              className="h-9 w-full min-w-[152px] cursor-pointer appearance-none rounded-[6px] border border-border bg-surface py-1.5 pr-8 pl-3 text-[13.5px] font-medium text-ink shadow-[0_1px_1px_rgba(17,17,17,0.03)] transition-all duration-150 hover:border-ink/35 focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <option value="">All states</option>
              {states.map((stateName) => (
                <option key={stateName} value={stateName}>
                  {stateName}
                </option>
              ))}
            </select>
            <ChevronDown
              size={15}
              strokeWidth={1.75}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-muted"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor="filter-status"
            className="text-[12px] font-medium tracking-[0.02em] text-muted"
          >
            Status
          </label>
          <div className="relative">
            <select
              id="filter-status"
              value={selectedStatus}
              onChange={(event) => onStatusChange(event.target.value)}
              disabled={disabled}
              className="h-9 w-full min-w-[162px] cursor-pointer appearance-none rounded-[6px] border border-border bg-surface py-1.5 pr-8 pl-3 text-[13.5px] font-medium text-ink shadow-[0_1px_1px_rgba(17,17,17,0.03)] transition-all duration-150 hover:border-ink/35 focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <option value="">All statuses</option>
              {statuses.map((statusName) => (
                <option key={statusName} value={statusName}>
                  {statusName}
                </option>
              ))}
            </select>
            <ChevronDown
              size={15}
              strokeWidth={1.75}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-muted"
            />
          </div>
        </div>

        {showCount && resultCount > 1 && (
          <div className="flex flex-col gap-1 min-[420px]:col-span-2 sm:col-span-1">
            <label
              htmlFor="sort-order"
              className="text-[12px] font-medium tracking-[0.02em] text-muted"
            >
              Sort
            </label>
            <div className="relative">
              <select
                id="sort-order"
                value={hasActiveQuery ? sortMode : sortMode === 'relevance' ? 'name' : sortMode}
                onChange={(event) => onSortChange(event.target.value)}
                disabled={disabled}
                className="h-9 w-full min-w-[152px] cursor-pointer appearance-none rounded-[6px] border border-border bg-surface py-1.5 pr-8 pl-3 text-[13.5px] font-medium text-ink shadow-[0_1px_1px_rgba(17,17,17,0.03)] transition-all duration-150 hover:border-ink/35 focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {hasActiveQuery && <option value="relevance">Relevance</option>}
                <option value="name">Name (A–Z)</option>
                <option value="newest">Newest incorporated</option>
              </select>
              <ChevronDown
                size={15}
                strokeWidth={1.75}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-muted"
              />
            </div>
          </div>
        )}
      </div>

      <div className="flex min-h-9 flex-wrap items-center justify-between gap-3 sm:justify-end">
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-[6px] border border-accent-border bg-accent-soft px-2.5 text-[12.5px] font-medium text-accent transition-all duration-150 hover:border-accent/50 hover:bg-accent hover:text-white active:scale-[0.97]"
          >
            <X size={14} strokeWidth={2} aria-hidden="true" />
            Clear filters
          </button>
        )}

        <p
          aria-live="polite"
          aria-atomic="true"
          className="text-[13.5px] tabular-nums text-muted"
        >
          {showCount ? (
            <>
              <span className="font-medium text-ink">{countLabel}</span>
              {hasActiveQuery && hasActiveFilters
                ? ' with filters'
                : !hasActiveQuery && hasActiveFilters
                  ? ' matching filters'
                  : ''}
            </>
          ) : (
            <span className="sr-only">Enter a query or select a filter to view companies.</span>
          )}
        </p>
      </div>
    </div>
  );
}
