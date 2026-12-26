import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App.jsx';

const csvPath = path.resolve(process.cwd(), 'public/data/companies.csv');
const rawCsv = readFileSync(csvPath, 'utf8');

function mockCsvFetch(text = rawCsv, ok = true, status = 200) {
  return vi.fn(() =>
    Promise.resolve({
      ok,
      status,
      text: () => Promise.resolve(text),
    }),
  );
}

describe('Company search App integration', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    globalThis.fetch = mockCsvFetch();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders empty starting state after loading dataset', async () => {
    render(<App />);
    expect(await screen.findByRole('heading', { name: /search company records/i })).toBeVisible();
    expect(screen.getByText(/600 fictional records indexed/i)).toBeVisible();
  });

  it('runs example searches including previous-name match explanation', async () => {
    render(<App />);
    await screen.findByText(/600 fictional records indexed/i);

    fireEvent.click(screen.getByRole('button', { name: /everline foods pvt ltd/i }));

    await waitFor(() => {
      expect(screen.getAllByText('Quillon Agro India Private Limited').length).toBeGreaterThan(0);
    });
    expect(screen.getAllByText(/matched previous name:/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/everline foods pvt ltd/i).length).toBeGreaterThan(0);
  });

  it('supports combined filters, blocked-by-filter message, and clearing filters without losing query', async () => {
    render(<App />);
    await screen.findByText(/600 fictional records indexed/i);

    const input = screen.getByRole('searchbox');
    fireEvent.change(input, { target: { value: 'Everline Foods Pvt Ltd' } });
    fireEvent.submit(screen.getByRole('search'));

    await waitFor(() => {
      expect(screen.getAllByText('Quillon Agro India Private Limited').length).toBeGreaterThan(0);
    });

    fireEvent.change(screen.getByLabelText(/^state$/i), { target: { value: 'Maharashtra' } });
    expect(await screen.findByRole('heading', { name: /no companies found/i })).toBeVisible();
    expect(screen.getByText(/active filters excluded/i)).toBeVisible();

    const noResultsBox = screen.getByRole('heading', { name: /no companies found/i }).closest('div');
    fireEvent.click(within(noResultsBox).getByRole('button', { name: /clear filters/i }));

    expect(input).toHaveValue('Everline Foods Pvt Ltd');
    expect(screen.getAllByText('Quillon Agro India Private Limited').length).toBeGreaterThan(0);
  });

  it('clears the query and returns to starting empty state', async () => {
    render(<App />);
    await screen.findByText(/600 fictional records indexed/i);

    const input = screen.getByRole('searchbox');
    fireEvent.change(input, { target: { value: 'U86586MH2014PLC102740' } });
    fireEvent.submit(screen.getByRole('search'));

    expect((await screen.findAllByText('Vasundhra Packaging Limited')).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /clear search/i }));
    expect(input).toHaveValue('');
    expect(screen.getByRole('heading', { name: /search company records/i })).toBeVisible();
  });

  it('shows grounded spelling suggestion and executes it on click', async () => {
    render(<App />);
    await screen.findByText(/600 fictional records indexed/i);

    const input = screen.getByRole('searchbox');
    fireEvent.change(input, { target: { value: 'Manthan Logistxxx' } });
    fireEvent.submit(screen.getByRole('search'));

    const heading = await screen.findByRole('heading', { name: /no companies found/i });
    const noResultsBox = heading.closest('div');
    const suggestionBtn = within(noResultsBox).getByRole('button', {
      name: /manthan logistics/i,
    });
    fireEvent.click(suggestionBtn);

    expect(input).toHaveValue('Manthan Logistics');
    expect((await screen.findAllByText('Manthan Logistics Private Limited')).length).toBeGreaterThan(0);
  });

  it('shows error state and recovers on retry', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    globalThis.fetch = vi
      .fn()
      .mockImplementationOnce(() =>
        Promise.resolve({ ok: false, status: 500, text: () => Promise.resolve('') }),
      )
      .mockImplementationOnce(() =>
        Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(rawCsv) }),
      );

    render(<App />);
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(screen.getByText(/unable to load company records/i)).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByRole('heading', { name: /search company records/i })).toBeVisible();
    expect(consoleSpy).toHaveBeenCalled();
  });

  it('shows a calm truncation notice for extremely long queries', async () => {
    render(<App />);
    await screen.findByText(/600 fictional records indexed/i);

    const input = screen.getByRole('searchbox');
    fireEvent.change(input, { target: { value: 'a'.repeat(300) } });
    fireEvent.submit(screen.getByRole('search'));

    expect(await screen.findByText(/matching the first 200 characters/i)).toBeVisible();
  });

  it('cleans invalid URL filter parameters once dataset loads and hides sort for <= 1 result', async () => {
    window.history.replaceState(null, '', '/?q=Everline+Foods+Pvt+Ltd&state=NotAState');
    render(<App />);

    expect((await screen.findAllByText('Quillon Agro India Private Limited')).length).toBeGreaterThan(0);
    expect(window.location.search).toBe('?q=Everline+Foods+Pvt+Ltd');
    expect(screen.queryByLabelText(/^sort$/i)).not.toBeInTheDocument();
  });

  it('supports browser history push/popstate navigation and omits redundant entity-type subtitles', async () => {
    render(<App />);
    await screen.findByText(/600 fictional records indexed/i);

    fireEvent.click(screen.getByRole('button', { name: /manthan logistics/i }));
    await waitFor(() => {
      expect(screen.getByLabelText(/^sort$/i)).toBeVisible();
    });
    expect(screen.queryByText('Private Limited')).not.toBeInTheDocument();
    expect(window.location.search).toBe('?q=Manthan+Logistics');

    fireEvent.click(screen.getByRole('button', { name: /everline foods pvt ltd/i }));
    await waitFor(() => {
      expect(window.location.search).toBe('?q=Everline+Foods+Pvt+Ltd');
    });

    // Simulate Browser Back with a pending debounce timer (must not overwrite Back state)
    const input = screen.getByRole('searchbox');
    fireEvent.change(input, { target: { value: 'stale pending query' } });
    window.history.back();
    fireEvent.popState(window);

    await waitFor(() => {
      expect(screen.getAllByText('Manthan Logistics Private Limited').length).toBeGreaterThan(0);
    });
    await new Promise((resolve) => setTimeout(resolve, 220));
    expect(input).toHaveValue('Manthan Logistics');
  });
});
