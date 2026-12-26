import { useEffect, useMemo, useRef, useState } from 'react';
import Header from './components/Header.jsx';
import SearchForm from './components/SearchForm.jsx';
import SearchFilters from './components/SearchFilters.jsx';
import SearchResults from './components/SearchResults.jsx';
import {
  ErrorState,
  InitialEmptyState,
  LoadingState,
  NoResultsState,
} from './components/SearchStates.jsx';
import { loadCompanies } from './lib/companyData.js';
import { buildSuggestionIndex, searchCompanies } from './lib/companySearch.js';
import { MAX_QUERY_LENGTH } from './lib/normalize.js';

const DEBOUNCE_MS = 150;

function readUrlState() {
  if (typeof window === 'undefined') {
    return { query: '', state: '', status: '' };
  }
  const params = new URLSearchParams(window.location.search);
  return {
    query: params.get('q') ?? '',
    state: params.get('state') ?? '',
    status: params.get('status') ?? '',
  };
}

function writeUrlState({ query, state, status }, mode = 'replace') {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams();
  const trimmedQuery = query.trim();
  if (trimmedQuery && trimmedQuery.length <= MAX_QUERY_LENGTH) {
    params.set('q', trimmedQuery);
  }
  if (state) params.set('state', state);
  if (status) params.set('status', status);

  const search = params.toString();
  const nextUrl = `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`;
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (nextUrl === currentUrl) return;

  if (mode === 'push') {
    window.history.pushState(null, '', nextUrl);
  } else {
    window.history.replaceState(null, '', nextUrl);
  }
}

export default function App() {
  const initialUrl = useRef(readUrlState());

  const [dataset, setDataset] = useState(null);
  const [loadStatus, setLoadStatus] = useState('loading');
  const [reloadToken, setReloadToken] = useState(0);

  const [rawQuery, setRawQuery] = useState(initialUrl.current.query);
  const [committedQuery, setCommittedQuery] = useState(initialUrl.current.query);
  const [selectedState, setSelectedState] = useState(initialUrl.current.state);
  const [selectedStatus, setSelectedStatus] = useState(initialUrl.current.status);
  const [sortMode, setSortMode] = useState('relevance');

  const debounceRef = useRef(null);
  const pendingHistoryModeRef = useRef('replace');

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setLoadStatus('loading');
    loadCompanies({ signal: controller.signal })
      .then((loaded) => {
        if (!active) return;
        setDataset(loaded);
        setLoadStatus('ready');
      })
      .catch((error) => {
        if (!active || error.name === 'AbortError') return;
        console.error('Failed to load company dataset:', error);
        setLoadStatus('error');
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [reloadToken]);

  // Keep state consistent if URL history changes via browser navigation.
  useEffect(() => {
    function handlePopState() {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      const next = readUrlState();
      pendingHistoryModeRef.current = 'replace';
      setRawQuery(next.query);
      setCommittedQuery(next.query);
      setSelectedState(next.state);
      setSelectedStatus(next.status);
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Clean up any pending debounce timer on unmount.
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  // Reconcile URL-supplied filters once dataset options are loaded.
  const validState =
    dataset && selectedState && !dataset.states.includes(selectedState) ? '' : selectedState;
  const validStatus =
    dataset && selectedStatus && !dataset.statuses.includes(selectedStatus)
      ? ''
      : selectedStatus;

  useEffect(() => {
    if (!dataset) return;
    if (selectedState !== validState) {
      pendingHistoryModeRef.current = 'replace';
      setSelectedState(validState);
    }
    if (selectedStatus !== validStatus) {
      pendingHistoryModeRef.current = 'replace';
      setSelectedStatus(validStatus);
    }
  }, [dataset, selectedState, validState, selectedStatus, validStatus]);

  // Keep URL parameters in sync with the committed search state.
  useEffect(() => {
    const mode = pendingHistoryModeRef.current;
    pendingHistoryModeRef.current = 'replace';
    writeUrlState(
      {
        query: committedQuery,
        state: dataset ? validState : selectedState,
        status: dataset ? validStatus : selectedStatus,
      },
      mode,
    );
  }, [dataset, committedQuery, selectedState, validState, selectedStatus, validStatus]);

  const suggestionIndex = useMemo(() => {
    if (!dataset) return null;
    return buildSuggestionIndex(dataset.records);
  }, [dataset]);

  const searchOutcome = useMemo(() => {
    if (!dataset) {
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

    return searchCompanies(
      dataset.records,
      {
        query: committedQuery,
        state: validState,
        status: validStatus,
        sort: sortMode,
      },
      suggestionIndex,
    );
  }, [dataset, committedQuery, validState, validStatus, sortMode, suggestionIndex]);

  function handleQueryChange(nextValue) {
    setRawQuery(nextValue);
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (nextValue.trim() === '') {
      pendingHistoryModeRef.current = 'replace';
      setCommittedQuery('');
      return;
    }

    debounceRef.current = setTimeout(() => {
      pendingHistoryModeRef.current = 'replace';
      setCommittedQuery(nextValue);
    }, DEBOUNCE_MS);
  }

  function handleQuerySubmit(nextValue) {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    pendingHistoryModeRef.current = 'push';
    setRawQuery(nextValue);
    setCommittedQuery(nextValue);
  }

  function handleClearQuery() {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    pendingHistoryModeRef.current = 'push';
    setRawQuery('');
    setCommittedQuery('');
  }

  function handleStateChange(nextState) {
    pendingHistoryModeRef.current = 'push';
    setSelectedState(nextState);
  }

  function handleStatusChange(nextStatus) {
    pendingHistoryModeRef.current = 'push';
    setSelectedStatus(nextStatus);
  }

  function handleClearFilters() {
    pendingHistoryModeRef.current = 'push';
    setSelectedState('');
    setSelectedStatus('');
  }

  function handleRetry() {
    setReloadToken((count) => count + 1);
  }

  const isReady = loadStatus === 'ready' && dataset !== null;
  const isSearchActive = searchOutcome.hasActiveQuery || searchOutcome.hasActiveFilters;

  return (
    <div className="flex min-h-svh flex-col bg-canvas text-ink">
      <Header />

      <main className="mx-auto w-full max-w-[1000px] flex-1 px-4 pt-8 pb-14 sm:px-6 sm:pt-10">
        <section aria-labelledby="page-heading" className="mb-6 sm:mb-7">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-muted">
            Company records
          </p>
          <h1
            id="page-heading"
            className="mt-1.5 text-[28px] font-semibold leading-[1.2] tracking-[-0.02em] text-ink sm:text-[34px]"
          >
            Find a company
          </h1>
          <p className="mt-2 max-w-[540px] text-[15px] leading-[1.5] text-muted">
            Search by registered name, previous name or CIN.
          </p>
        </section>

        <section aria-label="Search controls" className="space-y-5">
          <SearchForm
            value={rawQuery}
            onChange={handleQueryChange}
            onSubmit={handleQuerySubmit}
            onClear={handleClearQuery}
            onSelectExample={handleQuerySubmit}
            disabled={!isReady}
            isQueryTruncated={searchOutcome.queryTruncated}
          />

          <SearchFilters
            states={dataset?.states ?? []}
            statuses={dataset?.statuses ?? []}
            selectedState={validState}
            selectedStatus={validStatus}
            sortMode={sortMode}
            onStateChange={handleStateChange}
            onStatusChange={handleStatusChange}
            onSortChange={setSortMode}
            onClearFilters={handleClearFilters}
            hasActiveQuery={searchOutcome.hasActiveQuery}
            hasActiveFilters={Boolean(validState || validStatus)}
            resultCount={searchOutcome.totalCount}
            showCount={isReady && isSearchActive}
            disabled={!isReady}
          />
        </section>

        <div className="mt-4 sm:mt-5">
          {loadStatus === 'loading' && <LoadingState />}
          {loadStatus === 'error' && <ErrorState onRetry={handleRetry} />}
          {isReady && !isSearchActive && (
            <InitialEmptyState
              totalRecords={dataset.meta.totalRecords}
              previousNameCount={dataset.meta.previousNameCount}
            />
          )}
          {isReady && isSearchActive && searchOutcome.totalCount === 0 && (
            <NoResultsState
              hasActiveQuery={searchOutcome.hasActiveQuery}
              hasActiveFilters={searchOutcome.hasActiveFilters}
              unfilteredMatchCount={searchOutcome.unfilteredMatchCount}
              suggestion={searchOutcome.suggestion}
              onClearFilters={handleClearFilters}
              onApplySuggestion={handleQuerySubmit}
            />
          )}
          {isReady && isSearchActive && searchOutcome.totalCount > 0 && (
            <SearchResults results={searchOutcome.results} />
          )}
        </div>
      </main>

      <footer className="border-t border-border bg-canvas">
        <div className="mx-auto flex max-w-[1000px] flex-col gap-1 px-4 py-4 text-[12.5px] text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>
            {dataset
              ? `Search the supplied dataset of ${dataset.meta.totalRecords.toLocaleString('en-IN')} fictional Indian companies.`
              : 'Search the supplied fictional company dataset.'}
          </span>
          <span>Not live official MCA data.</span>
        </div>
      </footer>
    </div>
  );
}
