import { History } from 'lucide-react';
import { formatCurrencyInr, formatIncorporatedDate } from '../lib/format.js';
import StatusBadge from './StatusBadge.jsx';

function shouldShowEntityType(company) {
  if (!company.entityType) return false;
  if (company.entityType === 'Private Limited') {
    return !/\bprivate limited$/i.test(company.name);
  }
  if (company.entityType === 'Public Limited') {
    return !/\blimited$/i.test(company.name) || /\bprivate limited$/i.test(company.name);
  }
  if (company.entityType === 'LLP') {
    return !/\bllp$/i.test(company.name);
  }
  return true;
}

function PreviousNameLine({ company, matchedPreviousName }) {
  if (matchedPreviousName) {
    return (
      <p className="mt-1.5 inline-flex max-w-full items-start gap-1.5 rounded-[4px] border border-accent-border bg-accent-soft px-2 py-0.5 text-[12.5px] leading-[1.4] text-accent">
        <History
          size={13}
          strokeWidth={1.9}
          aria-hidden="true"
          className="mt-[2.5px] shrink-0"
        />
        <span className="min-w-0 break-words">
          <span className="font-medium">Matched previous name:</span> {matchedPreviousName}
        </span>
      </p>
    );
  }

  if (company.previousNames.length > 0) {
    return (
      <p className="mt-1 break-words text-[12px] leading-[1.4] text-muted">
        Previous name: {company.previousNames.join('; ')}
      </p>
    );
  }

  return null;
}

export default function SearchResults({ results }) {
  return (
    <section aria-label="Search results" className="animate-panel-enter">
      {/* Desktop semantic table (shown at lg / >= 1024px so all 6 columns fit without crowding) */}
      <div className="hidden overflow-x-auto rounded-[8px] border border-border bg-surface shadow-[0_1px_3px_rgba(17,17,17,0.04)] lg:block">
        <table className="w-full border-collapse text-left">
          <thead className="border-b border-border bg-[#f4f4f4]">
            <tr>
              <th
                scope="col"
                className="min-w-[310px] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.03em] text-muted"
              >
                Company
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-2.5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.03em] text-muted"
              >
                CIN
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-2 py-2.5 text-[11px] font-semibold uppercase tracking-[0.03em] text-muted"
              >
                State
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-2 py-2.5 text-[11px] font-semibold uppercase tracking-[0.03em] text-muted"
              >
                Incorporated
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-2 py-2.5 text-right text-[11px] font-semibold uppercase tracking-[0.03em] text-muted"
              >
                Paid-up capital
              </th>
              <th
                scope="col"
                className="whitespace-nowrap py-2.5 pr-4 pl-2 text-[11px] font-semibold uppercase tracking-[0.03em] text-muted"
              >
                Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {results.map(({ company, matchedPreviousName }, index) => (
              <tr
                key={company.id}
                style={{ animationDelay: `${Math.min(index, 6) * 12}ms` }}
                className="animate-row-enter align-top transition-all duration-150 hover:bg-[#fdf6f7] hover:shadow-[inset_3px_0_0_#bd081c]"
              >
                <td className="max-w-[390px] px-4 py-3">
                  <div className="break-words text-[15px] font-semibold leading-[1.35] text-ink">
                    {company.name}
                  </div>
                  {shouldShowEntityType(company) && (
                    <div className="mt-0.5 text-[12.5px] text-muted">
                      {company.entityType}
                    </div>
                  )}
                  <PreviousNameLine
                    company={company}
                    matchedPreviousName={matchedPreviousName}
                  />
                </td>
                <td className="whitespace-nowrap px-2.5 py-3 font-mono text-[12px] tabular-nums text-ink">
                  {company.companyNumber}
                </td>
                <td className="whitespace-nowrap px-2.5 py-3 text-[13.5px] text-ink">
                  {company.state ?? '—'}
                </td>
                <td className="whitespace-nowrap px-2.5 py-3 text-[13.5px] tabular-nums text-muted">
                  {formatIncorporatedDate(company.incorporated)}
                </td>
                <td className="whitespace-nowrap px-2.5 py-3 text-right text-[13.5px] tabular-nums text-ink">
                  {formatCurrencyInr(company.paidUpCapitalInr)}
                </td>
                <td className="py-3 pr-4 pl-2">
                  <StatusBadge status={company.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Tablet & mobile stacked record list (< 1024px) */}
      <ul
        role="list"
        className="divide-y divide-border-subtle overflow-hidden rounded-[8px] border border-border bg-surface shadow-[0_1px_3px_rgba(17,17,17,0.04)] lg:hidden"
      >
        {results.map(({ company, matchedPreviousName }, index) => (
          <li
            key={company.id}
            style={{ animationDelay: `${Math.min(index, 6) * 12}ms` }}
            className="animate-row-enter p-3.5 transition-colors duration-150 hover:bg-[#fdf6f7] sm:p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
              <div className="min-w-[180px] flex-1">
                <h2 className="break-words text-[15px] font-semibold leading-[1.35] text-ink">
                  {company.name}
                </h2>
                {shouldShowEntityType(company) && (
                  <p className="mt-0.5 text-[12.5px] text-muted">{company.entityType}</p>
                )}
              </div>
              <StatusBadge status={company.status} />
            </div>

            <PreviousNameLine
              company={company}
              matchedPreviousName={matchedPreviousName}
            />

            <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-border-subtle pt-2.5 text-[13px] sm:grid-cols-3">
              <div className="col-span-2 sm:col-span-3">
                <dt className="text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
                  CIN
                </dt>
                <dd className="mt-0.5 break-words font-mono text-[12.5px] tabular-nums text-ink">
                  {company.companyNumber}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
                  State
                </dt>
                <dd className="mt-0.5 text-ink">{company.state ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
                  Incorporated
                </dt>
                <dd className="mt-0.5 tabular-nums text-ink">
                  {formatIncorporatedDate(company.incorporated)}
                </dd>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <dt className="text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
                  Paid-up capital
                </dt>
                <dd className="mt-0.5 tabular-nums text-ink">
                  {formatCurrencyInr(company.paidUpCapitalInr)}
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
}
