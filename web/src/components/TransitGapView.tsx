import { ArrowDown, ArrowUp, MapPin, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CampusProperties } from '../types/geo';
import { formatMeters, formatNumber } from '../utils/format';

interface TransitGapViewProps {
  campuses: CampusProperties[];
  onLocateCampus: (campus: CampusProperties) => void;
  onClose: () => void;
}

type SortKey = 'gap_rank' | 'name' | 'students' | 'dist_rail_m' | 'dist_brt_m' | 'gap_score';
type SortDir = 'ascending' | 'descending';

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

export function TransitGapView({ campuses, onLocateCampus, onClose }: TransitGapViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'PTN' | 'PTS'>('All');
  const [sortKey, setSortKey] = useState<SortKey>('gap_rank');
  const [sortDir, setSortDir] = useState<SortDir>('ascending');
  const [statusMsg, setStatusMsg] = useState('');

  const isolatedAll = useMemo(
    () => campuses.filter((c) => c.category === 'Transit-Isolated'),
    [campuses],
  );

  const summary = useMemo(() => {
    const totalStudents = isolatedAll.reduce((acc, c) => acc + c.students, 0);
    const sortedByRank = [...isolatedAll].sort(
      (a, b) => (a.gap_rank ?? 999) - (b.gap_rank ?? 999),
    );
    const top10Students = sortedByRank.slice(0, 10).reduce((acc, c) => acc + c.students, 0);
    const railDists = isolatedAll.map((c) => c.dist_rail_m).sort((a, b) => a - b);
    const medianRail = railDists.length > 0 ? railDists[Math.floor(railDists.length / 2)] : 0;
    return { totalStudents, top10Students, medianRail };
  }, [isolatedAll]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = isolatedAll.filter((c) => {
      if (statusFilter !== 'All' && c.status !== statusFilter) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.nearest_rail_name.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const factor = sortDir === 'ascending' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortKey === 'name') {
        return factor * collator.compare(a.name, b.name);
      }
      const va = (a[sortKey] ?? 0) as number;
      const vb = (b[sortKey] ?? 0) as number;
      return factor * (va - vb);
    });
  }, [isolatedAll, query, statusFilter, sortKey, sortDir]);

  const handleSort = (key: SortKey, label: string) => {
    const nextDir: SortDir =
      sortKey === key ? (sortDir === 'ascending' ? 'descending' : 'ascending') : 'ascending';
    setSortKey(key);
    setSortDir(nextDir);
    setStatusMsg(`Sorted by ${label}, ${nextDir}, ${rows.length} rows`);
  };

  const renderSortHeader = (key: SortKey, label: string, alignRight = false) => {
    const isSorted = sortKey === key;
    return (
      <th
        scope="col"
        aria-sort={isSorted ? sortDir : undefined}
        className={`border-b border-[var(--border-hairline)] p-0 text-xs font-semibold text-[var(--text-secondary)] ${
          alignRight ? 'text-right' : 'text-left'
        }`}
      >
        <button
          type="button"
          onClick={() => handleSort(key, label)}
          aria-description="Sortable"
          className={`flex min-h-10 w-full items-center gap-1 px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] ${
            alignRight ? 'justify-end' : 'justify-start'
          }`}
        >
          <span>{label}</span>
          {isSorted &&
            (sortDir === 'ascending' ? (
              <ArrowUp className="h-3.5 w-3.5 text-[var(--brand-cobalt)]" aria-hidden="true" />
            ) : (
              <ArrowDown className="h-3.5 w-3.5 text-[var(--brand-cobalt)]" aria-hidden="true" />
            ))}
        </button>
      </th>
    );
  };

  return (
    <section
      aria-label="Transit gap prioritization"
      className="pointer-events-auto fixed inset-x-3 bottom-4 top-20 z-20 mx-auto flex max-w-6xl flex-col overflow-hidden rounded-2xl hud-panel sm:inset-x-4"
    >
      <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-4">
        <div>
          <h2 className="m-0 text-lg font-bold text-[var(--text-primary)]">
            Transit Gap Prioritization
          </h2>
          <p className="m-0 mt-0.5 text-xs text-[var(--text-secondary)]">
            Ranking all {isolatedAll.length} Transit-Isolated campuses by composite impact score
            (60% log student volume, 40% transit distance deficit beyond 1,000 m rail / 500 m BRT).
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Return to map view"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 border-b border-[var(--border-hairline)] px-5 py-3.5 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-3">
          <div className="text-[11px] text-[var(--text-secondary)]">Isolated campuses</div>
          <div className="tabular-nums mt-0.5 text-xl font-bold text-[var(--signal-crimson)]">
            {isolatedAll.length}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-3">
          <div className="text-[11px] text-[var(--text-secondary)]">Students affected</div>
          <div className="tabular-nums mt-0.5 text-xl font-bold text-[var(--text-primary)]">
            {formatNumber(summary.totalStudents)}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-3">
          <div className="text-[11px] text-[var(--text-secondary)]">Top-10 priority students</div>
          <div className="tabular-nums mt-0.5 text-xl font-bold text-[var(--brand-cobalt)]">
            {formatNumber(summary.top10Students)}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-3">
          <div className="text-[11px] text-[var(--text-secondary)]">Median distance to rail</div>
          <div className="tabular-nums mt-0.5 text-xl font-bold text-[var(--text-primary)]">
            {formatMeters(summary.medianRail)}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-3">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <label htmlFor="gap-search" className="visually-hidden">
            Filter isolated campuses by name or nearest rail station
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            id="gap-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by campus or nearest station..."
            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-solid)] py-2 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="gap-status" className="text-xs font-semibold text-[var(--text-secondary)]">
            Type
          </label>
          <select
            id="gap-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'All' | 'PTN' | 'PTS')}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-solid)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
          >
            <option value="All">All ({isolatedAll.length})</option>
            <option value="PTN">PTN (Public)</option>
            <option value="PTS">PTS (Private)</option>
          </select>
        </div>
      </div>

      <div role="status" className="visually-hidden">
        {statusMsg}
      </div>

      {/* Sortable Semantic Table */}
      <div
        role="region"
        aria-labelledby="gap-table-caption"
        tabIndex={0}
        className="flex-1 overflow-auto"
      >
        <table className="w-full min-w-[760px] border-collapse text-xs">
          <caption id="gap-table-caption" className="visually-hidden">
            Transit-Isolated higher-education institutions ranked by Transit Gap priority score
          </caption>
          <thead className="sticky top-0 z-10 bg-[var(--surface-solid)]">
            <tr>
              {renderSortHeader('gap_rank', 'Rank')}
              {renderSortHeader('name', 'Campus')}
              <th
                scope="col"
                className="border-b border-[var(--border-hairline)] px-3 py-2 text-left text-xs font-semibold text-[var(--text-secondary)]"
              >
                Type / Grade
              </th>
              {renderSortHeader('students', 'Students', true)}
              {renderSortHeader('dist_rail_m', 'Nearest Rail', true)}
              {renderSortHeader('dist_brt_m', 'Nearest BRT', true)}
              {renderSortHeader('gap_score', 'Gap Score', true)}
              <th
                scope="col"
                className="border-b border-[var(--border-hairline)] px-3 py-2 text-right text-xs font-semibold text-[var(--text-secondary)]"
              >
                Inspect
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-hairline)]">
            {rows.map((c) => (
              <tr key={c.id} className="hover:bg-[var(--surface-subtle)]">
                <td className="tabular-nums px-3 py-2.5 font-bold text-[var(--signal-crimson)]">
                  #{c.gap_rank}
                </td>
                <td className="px-3 py-2.5">
                  <div className="font-semibold text-[var(--text-primary)]">{c.name}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Nearest hub: {c.nearest_rail_name} ({c.nearest_rail_mode})
                  </div>
                </td>
                <td className="px-3 py-2.5 text-[var(--text-secondary)]">
                  <div>{c.status_label}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{c.accreditation_label}</div>
                </td>
                <td className="tabular-nums px-3 py-2.5 text-right font-semibold text-[var(--text-primary)]">
                  {formatNumber(c.students)}
                </td>
                <td className="tabular-nums px-3 py-2.5 text-right text-[var(--text-secondary)]">
                  {formatMeters(c.dist_rail_m)}
                </td>
                <td className="tabular-nums px-3 py-2.5 text-right text-[var(--text-secondary)]">
                  {formatMeters(c.dist_brt_m)}
                </td>
                <td className="tabular-nums px-3 py-2.5 text-right">
                  <span className="inline-flex items-center rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 font-bold text-[var(--text-primary)]">
                    {c.gap_score.toFixed(1)}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => onLocateCampus(c)}
                    className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-[var(--brand-cobalt-solid)] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-95"
                  >
                    <MapPin className="h-3 w-3" aria-hidden="true" />
                    <span>Locate</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
