import { AlertCircle, Search } from 'lucide-react';

export function LoadingState() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-[8px] border border-border bg-surface px-6 py-12 text-center"
    >
      <p className="text-[14.5px] font-medium text-ink">Loading company records…</p>
      <p className="mt-1 text-[13.5px] text-muted">Preparing the local registry index.</p>
    </div>
  );
}

export function InitialEmptyState({ totalRecords, previousNameCount }) {
  return (
    <div className="rounded-[8px] border border-border bg-surface px-5 py-10 text-center sm:px-6 sm:py-12">
      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-[8px] border border-border bg-canvas text-muted">
        <Search size={18} strokeWidth={1.75} aria-hidden="true" />
      </div>
      <h2 className="mt-3.5 text-[16px] font-semibold text-ink">Search company records</h2>
      <p className="mx-auto mt-1.5 max-w-[440px] text-[14px] leading-[1.5] text-muted">
        Enter a registered name, previous name or CIN to get started, or narrow the list by
        state and status.
      </p>
      {typeof totalRecords === 'number' && totalRecords > 0 && (
        <p className="mt-3 text-[12.5px] tabular-nums text-muted">
          {totalRecords.toLocaleString('en-IN')} fictional records indexed
          {typeof previousNameCount === 'number' && previousNameCount > 0
            ? ` · ${previousNameCount.toLocaleString('en-IN')} with previous names`
            : ''}
        </p>
      )}
    </div>
  );
}

export function NoResultsState({
  hasActiveQuery,
  hasActiveFilters,
  unfilteredMatchCount,
  suggestion,
  onClearFilters,
  onApplySuggestion,
}) {
  const blockedByFilters = hasActiveQuery && hasActiveFilters && unfilteredMatchCount > 0;
  const filterOnlyEmpty = !hasActiveQuery && hasActiveFilters;

  return (
    <div className="rounded-[8px] border border-border bg-surface px-5 py-10 text-center sm:px-6 sm:py-12">
      <h2 className="text-[16px] font-semibold text-ink">No companies found</h2>

      {blockedByFilters ? (
        <p className="mx-auto mt-1.5 max-w-[460px] text-[14px] leading-[1.5] text-muted">
          The active filters excluded{' '}
          <span className="font-medium tabular-nums text-ink">
            {unfilteredMatchCount.toLocaleString('en-IN')}
          </span>{' '}
          matching {unfilteredMatchCount === 1 ? 'record' : 'records'}. Clear or adjust the state
          and status filters to view them.
        </p>
      ) : filterOnlyEmpty ? (
        <p className="mx-auto mt-1.5 max-w-[460px] text-[14px] leading-[1.5] text-muted">
          No records match the selected state and status combination. Try clearing one or both
          filters.
        </p>
      ) : (
        <p className="mx-auto mt-1.5 max-w-[460px] text-[14px] leading-[1.5] text-muted">
          Check the spelling, try a shorter name or search by CIN.
          {hasActiveFilters ? ' Active filters may also be limiting these results.' : ''}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        {suggestion && (
          <p className="text-[14px] text-muted">
            Did you mean{' '}
            <button
              type="button"
              onClick={() => onApplySuggestion(suggestion)}
              className="cursor-pointer rounded-[4px] font-semibold text-accent underline decoration-accent/40 underline-offset-[3px] hover:text-accent-hover hover:decoration-accent"
            >
              “{suggestion}”
            </button>
            ?
          </p>
        )}

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex h-9 cursor-pointer items-center justify-center rounded-[6px] border border-border bg-surface px-4 text-[13.5px] font-medium text-ink transition-colors duration-150 hover:bg-canvas"
          >
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}

export function ErrorState({ onRetry }) {
  return (
    <div
      role="alert"
      className="rounded-[8px] border border-danger-border bg-danger-bg px-6 py-10 text-center"
    >
      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-[8px] border border-danger-border bg-surface text-danger">
        <AlertCircle size={18} strokeWidth={1.75} aria-hidden="true" />
      </div>
      <h2 className="mt-3 text-[16px] font-semibold text-ink">Unable to load company records</h2>
      <p className="mx-auto mt-1.5 max-w-[440px] text-[14px] leading-[1.5] text-muted">
        The dataset could not be loaded or read right now. Check your connection and try again.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex h-9 cursor-pointer items-center justify-center rounded-[6px] bg-accent px-4 text-[13.5px] font-medium text-white transition-colors duration-150 hover:bg-accent-hover"
      >
        Try again
      </button>
    </div>
  );
}
