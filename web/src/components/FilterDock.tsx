import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import type {
  CampusProperties,
  SubdistrictProperties,
  SuitabilityDisplayLayer,
  WorkspaceMode,
} from '../types/geo';
import { formatNumber, formatPercent } from '../utils/format';

export interface TransitFilters {
  status: 'All' | 'PTN' | 'PTS';
  accreditation: 'All' | 'Unggul' | 'Baik Sekali' | 'Baik';
  category: 'All' | 'Transit-Oriented' | 'Transit-Isolated';
  searchQuery: string;
  showStations: boolean;
  showTransJakarta: boolean;
  showBuffers: boolean;
  showDistrictOutlines: boolean;
}

export interface SuitabilityFilters {
  municipality: string;
  rekoClass: 'All' | '2' | '1' | '0';
  displayLayer: SuitabilityDisplayLayer;
  showIndustrial: boolean;
  showTollRoads: boolean;
  showCampusesOverlay: boolean;
}

interface FilterDockProps {
  mode: WorkspaceMode;
  collapsed: boolean;
  onToggleCollapse: () => void;
  transitFilters: TransitFilters;
  onTransitFiltersChange: (next: TransitFilters) => void;
  suitabilityFilters: SuitabilityFilters;
  onSuitabilityFiltersChange: (next: SuitabilityFilters) => void;
  filteredCampuses: CampusProperties[];
  filteredSubdistricts: SubdistrictProperties[];
  municipalities: string[];
  spatialAccuracy: number;
  onSelectCampus: (campus: CampusProperties) => void;
}

export function FilterDock({
  mode,
  collapsed,
  onToggleCollapse,
  transitFilters,
  onTransitFiltersChange,
  suitabilityFilters,
  onSuitabilityFiltersChange,
  filteredCampuses,
  filteredSubdistricts,
  municipalities,
  spatialAccuracy,
  onSelectCampus,
}: FilterDockProps) {
  if (mode === 'transit-gap' || mode === 'evaluation') {
    return null;
  }

  const isTransit = mode === 'transit';

  if (collapsed) {
    return (
      <div className="pointer-events-auto fixed left-3 top-20 z-20 sm:left-4">
        <button
          type="button"
          onClick={onToggleCollapse}
          className="hud-panel flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
          <span>Filters</span>
        </button>
      </div>
    );
  }

  const totalCampuses = filteredCampuses.length;
  const orientedCount = filteredCampuses.filter((c) => c.category === 'Transit-Oriented').length;
  const isolatedStudents = filteredCampuses
    .filter((c) => c.category === 'Transit-Isolated')
    .reduce((acc, c) => acc + c.students, 0);

  const highCount = filteredSubdistricts.filter((s) => s.oof_pred === 2).length;
  const modCount = filteredSubdistricts.filter((s) => s.oof_pred === 1).length;

  const searchMatches =
    isTransit && transitFilters.searchQuery.trim().length > 1
      ? filteredCampuses.slice(0, 6)
      : [];

  return (
    <aside
      aria-label="Map filters and legend"
      className="hud-panel pointer-events-auto fixed bottom-4 left-3 top-20 z-20 flex w-[290px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-2xl sm:left-4 sm:w-[310px]"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3">
        <div>
          <h2 className="m-0 text-sm font-bold text-[var(--text-primary)]">
            {isTransit ? 'Transit Accessibility' : 'Suitability Zoning'}
          </h2>
          <p className="m-0 text-[11px] text-[var(--text-secondary)]">
            {isTransit
              ? '1,000 m rail or 500 m TransJakarta access'
              : 'Spatial CV Random Forest (299 sub-districts)'}
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Collapse filter panel"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3.5 text-xs">
        {/* Compact KPI Strip */}
        {isTransit ? (
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-2.5">
              <div className="text-[11px] text-[var(--text-secondary)]">Campuses</div>
              <div className="tabular-nums mt-0.5 text-base font-bold text-[var(--text-primary)]">
                {totalCampuses}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-2.5">
              <div className="text-[11px] text-[var(--text-secondary)]">Oriented</div>
              <div className="tabular-nums mt-0.5 text-base font-bold text-[var(--signal-emerald)]">
                {totalCampuses > 0 ? formatPercent(orientedCount / totalCampuses, 0) : '--'}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-2.5">
              <div className="text-[11px] text-[var(--text-secondary)]">Iso. Students</div>
              <div className="tabular-nums mt-0.5 text-base font-bold text-[var(--signal-crimson)]">
                {isolatedStudents >= 1000
                  ? `${(isolatedStudents / 1000).toFixed(0)}k`
                  : formatNumber(isolatedStudents)}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-2.5">
              <div className="text-[11px] text-[var(--text-secondary)]">Districts</div>
              <div className="tabular-nums mt-0.5 text-base font-bold text-[var(--text-primary)]">
                {filteredSubdistricts.length}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-2.5">
              <div className="text-[11px] text-[var(--text-secondary)]">High / Mod</div>
              <div className="tabular-nums mt-0.5 text-base font-bold text-[var(--signal-emerald)]">
                {highCount}/{modCount}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-2.5">
              <div className="text-[11px] text-[var(--text-secondary)]">Spatial CV</div>
              <div className="tabular-nums mt-0.5 text-base font-bold text-[var(--brand-cobalt)]">
                {formatPercent(spatialAccuracy, 1)}
              </div>
            </div>
          </div>
        )}

        {isTransit ? (
          <>
            {/* Campus Search */}
            <div className="space-y-1.5">
              <label htmlFor="campus-search" className="block font-semibold text-[var(--text-primary)]">
                Find campus
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <input
                  id="campus-search"
                  type="search"
                  value={transitFilters.searchQuery}
                  onChange={(e) =>
                    onTransitFiltersChange({ ...transitFilters, searchQuery: e.target.value })
                  }
                  placeholder="Type university name..."
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-solid)] py-2 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>
              {searchMatches.length > 0 && (
                <ul className="m-0 max-h-36 list-none divide-y divide-[var(--border-hairline)] overflow-y-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-solid)] p-0">
                  {searchMatches.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => onSelectCampus(c)}
                        className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left text-xs hover:bg-[var(--surface-subtle)]"
                      >
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {c.name}
                        </span>
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{
                            backgroundColor:
                              c.category === 'Transit-Oriented' ? '#10B981' : '#EF4444',
                          }}
                          aria-hidden="true"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Selects */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="filter-status" className="mb-1 block font-semibold text-[var(--text-primary)]">
                  Institution type
                </label>
                <select
                  id="filter-status"
                  value={transitFilters.status}
                  onChange={(e) =>
                    onTransitFiltersChange({
                      ...transitFilters,
                      status: e.target.value as TransitFilters['status'],
                    })
                  }
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-solid)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                >
                  <option value="All">All types</option>
                  <option value="PTN">PTN (Public)</option>
                  <option value="PTS">PTS (Private)</option>
                </select>
              </div>
              <div>
                <label htmlFor="filter-accred" className="mb-1 block font-semibold text-[var(--text-primary)]">
                  Accreditation
                </label>
                <select
                  id="filter-accred"
                  value={transitFilters.accreditation}
                  onChange={(e) =>
                    onTransitFiltersChange({
                      ...transitFilters,
                      accreditation: e.target.value as TransitFilters['accreditation'],
                    })
                  }
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-solid)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                >
                  <option value="All">All grades</option>
                  <option value="Unggul">Unggul (Excellent)</option>
                  <option value="Baik Sekali">Baik Sekali (Very Good)</option>
                  <option value="Baik">Baik (Good)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="filter-category" className="mb-1 block font-semibold text-[var(--text-primary)]">
                Accessibility tier
              </label>
              <select
                id="filter-category"
                value={transitFilters.category}
                onChange={(e) =>
                  onTransitFiltersChange({
                    ...transitFilters,
                    category: e.target.value as TransitFilters['category'],
                  })
                }
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-solid)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="All">All campuses</option>
                <option value="Transit-Oriented">Transit-Oriented</option>
                <option value="Transit-Isolated">Transit-Isolated</option>
              </select>
            </div>

            {/* Layer Toggles */}
            <fieldset className="space-y-2 border-0 p-0">
              <legend className="mb-1.5 font-semibold text-[var(--text-primary)]">
                Transit layers
              </legend>
              {[
                {
                  id: 'layer-stations',
                  label: 'Rail stations (KRL / MRT / LRT)',
                  checked: transitFilters.showStations,
                  key: 'showStations' as const,
                },
                {
                  id: 'layer-brt',
                  label: 'TransJakarta BRT stops (900)',
                  checked: transitFilters.showTransJakarta,
                  key: 'showTransJakarta' as const,
                },
                {
                  id: 'layer-buffers',
                  label: 'Coverage rings (1 km rail / 500 m BRT)',
                  checked: transitFilters.showBuffers,
                  key: 'showBuffers' as const,
                },
                {
                  id: 'layer-outlines',
                  label: 'Sub-district boundaries',
                  checked: transitFilters.showDistrictOutlines,
                  key: 'showDistrictOutlines' as const,
                },
              ].map((item) => (
                <label
                  key={item.id}
                  htmlFor={item.id}
                  className="flex min-h-6 cursor-pointer items-center gap-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <input
                    id={item.id}
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) =>
                      onTransitFiltersChange({ ...transitFilters, [item.key]: e.target.checked })
                    }
                    className="h-4 w-4 rounded"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </fieldset>

            {/* Legend */}
            <div className="space-y-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-3">
              <div className="font-semibold text-[var(--text-primary)]">Map legend</div>
              <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" aria-hidden="true" />
                <span>Transit-Oriented campus</span>
              </div>
              <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]" aria-hidden="true" />
                <span>Transit-Isolated campus</span>
              </div>
              <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" aria-hidden="true" />
                <span>KRL / MRT / LRT rail hub</span>
              </div>
              <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                <span className="h-2 w-2 rounded-full bg-[#8B5CF6]" aria-hidden="true" />
                <span>TransJakarta feeder stop</span>
              </div>
            </div>
          </>
        ) : (
          <>
            <div>
              <label htmlFor="suit-layer" className="mb-1 block font-semibold text-[var(--text-primary)]">
                Choropleth encoding
              </label>
              <select
                id="suit-layer"
                value={suitabilityFilters.displayLayer}
                onChange={(e) =>
                  onSuitabilityFiltersChange({
                    ...suitabilityFilters,
                    displayLayer: e.target.value as SuitabilityDisplayLayer,
                  })
                }
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-solid)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="oof_pred">Spatial CV Out-of-Fold Prediction</option>
                <option value="label_reko">Ground Truth Suitability Class</option>
                <option value="oof_confidence">Model Confidence (Probability)</option>
              </select>
            </div>

            <div>
              <label htmlFor="suit-muni" className="mb-1 block font-semibold text-[var(--text-primary)]">
                Municipality / Regency
              </label>
              <select
                id="suit-muni"
                value={suitabilityFilters.municipality}
                onChange={(e) =>
                  onSuitabilityFiltersChange({
                    ...suitabilityFilters,
                    municipality: e.target.value,
                  })
                }
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-solid)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="All">All 22 regions</option>
                {municipalities.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="suit-class" className="mb-1 block font-semibold text-[var(--text-primary)]">
                Suitability tier
              </label>
              <select
                id="suit-class"
                value={suitabilityFilters.rekoClass}
                onChange={(e) =>
                  onSuitabilityFiltersChange({
                    ...suitabilityFilters,
                    rekoClass: e.target.value as SuitabilityFilters['rekoClass'],
                  })
                }
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-solid)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="All">All tiers</option>
                <option value="2">Highly Recommended (Class 2)</option>
                <option value="1">Moderately Recommended (Class 1)</option>
                <option value="0">Not Recommended (Class 0)</option>
              </select>
            </div>

            <fieldset className="space-y-2 border-0 p-0">
              <legend className="mb-1.5 font-semibold text-[var(--text-primary)]">
                Infrastructure overlays
              </legend>
              {[
                {
                  id: 'ov-industrial',
                  label: 'Industrial estates',
                  checked: suitabilityFilters.showIndustrial,
                  key: 'showIndustrial' as const,
                },
                {
                  id: 'ov-tolls',
                  label: 'Toll road corridors',
                  checked: suitabilityFilters.showTollRoads,
                  key: 'showTollRoads' as const,
                },
                {
                  id: 'ov-campuses',
                  label: 'Existing campuses',
                  checked: suitabilityFilters.showCampusesOverlay,
                  key: 'showCampusesOverlay' as const,
                },
              ].map((item) => (
                <label
                  key={item.id}
                  htmlFor={item.id}
                  className="flex min-h-6 cursor-pointer items-center gap-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <input
                    id={item.id}
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) =>
                      onSuitabilityFiltersChange({
                        ...suitabilityFilters,
                        [item.key]: e.target.checked,
                      })
                    }
                    className="h-4 w-4 rounded"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </fieldset>

            <div className="space-y-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-3">
              <div className="font-semibold text-[var(--text-primary)]">Suitability legend</div>
              {suitabilityFilters.displayLayer === 'oof_confidence' ? (
                <div className="space-y-1">
                  <div
                    className="h-2.5 w-full rounded-full"
                    style={{
                      background: 'linear-gradient(to right, #334155, #2563EB, #10B981)',
                    }}
                  />
                  <div className="flex justify-between text-[11px] text-[var(--text-muted)]">
                    <span>40%</span>
                    <span>70%</span>
                    <span>100%</span>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#10B981]" aria-hidden="true" />
                    <span>Highly Recommended (Class 2)</span>
                  </div>
                  <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#F59E0B]" aria-hidden="true" />
                    <span>Moderately Recommended (Class 1)</span>
                  </div>
                  <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#EF4444]" aria-hidden="true" />
                    <span>Not Recommended (Class 0)</span>
                  </div>
                </>
              )}
              <div className="mt-2 border-t border-[var(--border-hairline)] pt-2">
                <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#0EA5E9]" aria-hidden="true" />
                  <span>Industrial estate</span>
                </div>
                <div className="mt-1 flex items-center gap-2 text-[var(--text-secondary)]">
                  <span className="h-0.5 w-3 bg-[#F97316]" aria-hidden="true" />
                  <span>Toll road corridor</span>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
