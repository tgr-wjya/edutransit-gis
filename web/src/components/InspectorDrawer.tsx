import { Bus, SlidersHorizontal, TrainFront, X } from 'lucide-react';
import { extractFeatureVector, predictAndExplain } from '../ml/treeEvaluator';
import type {
  FeatureStats,
  ModelArtifact,
  SelectedEntity,
  SubdistrictProperties,
} from '../types/geo';
import {
  formatFeatureValue,
  formatMeters,
  formatNumber,
  formatPercent,
  getClassColor,
  getClassLabel,
} from '../utils/format';

interface InspectorDrawerProps {
  selected: SelectedEntity;
  onClose: () => void;
  modelArtifact: ModelArtifact;
  featureStats: Record<string, FeatureStats>;
  onLoadInSimulator: (district: SubdistrictProperties) => void;
}

export function InspectorDrawer({
  selected,
  onClose,
  modelArtifact,
  featureStats,
  onLoadInSimulator,
}: InspectorDrawerProps) {
  if (!selected) return null;

  if (selected.kind === 'campus') {
    const c = selected.data;
    const isOriented = c.category === 'Transit-Oriented';
    const railWithin = c.dist_rail_m <= 1000;
    const brtWithin = c.dist_brt_m <= 500;

    return (
      <aside
        aria-label="Campus inspector"
        className="hud-panel pointer-events-auto fixed bottom-4 right-3 top-20 z-20 flex w-[340px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-2xl sm:right-4 sm:w-[370px]"
      >
        <div className="flex items-start justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-3.5">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold text-white"
                style={{ backgroundColor: isOriented ? '#059669' : '#DC2626' }}
              >
                {c.category}
              </span>
              {c.gap_rank !== null && (
                <span className="tabular-nums rounded-md border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-semibold text-[var(--signal-crimson)]">
                  Gap Rank #{c.gap_rank}
                </span>
              )}
            </div>
            <h2 className="m-0 mt-1.5 text-base font-bold leading-snug text-[var(--text-primary)]">
              {c.name}
            </h2>
            <p className="m-0 mt-0.5 text-xs text-[var(--text-secondary)]">
              {c.status_label} / {c.accreditation_label}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 text-xs">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-3">
              <div className="text-[11px] text-[var(--text-secondary)]">Active students</div>
              <div className="tabular-nums mt-0.5 text-lg font-bold text-[var(--text-primary)]">
                {formatNumber(c.students)}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-3">
              <div className="text-[11px] text-[var(--text-secondary)]">Transit Gap score</div>
              <div className="tabular-nums mt-0.5 text-lg font-bold text-[var(--text-primary)]">
                {c.gap_rank !== null ? `${c.gap_score.toFixed(1)} / 100` : 'Served'}
              </div>
            </div>
          </div>

          <section className="space-y-2.5">
            <h3 className="m-0 text-xs font-bold text-[var(--text-primary)]">
              Nearest transit spider connections
            </h3>

            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-solid)] p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrainFront className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                  <div>
                    <div className="font-semibold text-[var(--text-primary)]">
                      {c.nearest_rail_name}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {c.nearest_rail_mode} Station (threshold 1,000 m)
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className="tabular-nums text-sm font-bold"
                    style={{ color: railWithin ? '#10B981' : '#EF4444' }}
                  >
                    {formatMeters(c.dist_rail_m)}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {railWithin ? 'Within radius' : 'Outside radius'}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-solid)] p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bus className="h-4 w-4 text-[#8B5CF6]" aria-hidden="true" />
                  <div>
                    <div className="font-semibold text-[var(--text-primary)]">
                      {c.nearest_brt_name}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      TransJakarta BRT Stop (threshold 500 m)
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className="tabular-nums text-sm font-bold"
                    style={{ color: brtWithin ? '#10B981' : '#EF4444' }}
                  >
                    {formatMeters(c.dist_brt_m)}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {brtWithin ? 'Within radius' : 'Outside radius'}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {isOriented ? (
              <p className="m-0">
                Direct mass-transit coverage serves{' '}
                <strong className="text-[var(--text-primary)]">
                  {formatNumber(c.students)} students
                </strong>{' '}
                within walking distance of rapid rail or BRT feeders. Dashed spider lines on the map
                highlight both nearest hubs.
              </p>
            ) : (
              <p className="m-0">
                This campus lies outside both direct walk thresholds, creating an effective transit
                deficit of{' '}
                <strong className="text-[var(--text-primary)]">
                  {formatMeters(c.transit_deficit_m)}
                </strong>{' '}
                affecting{' '}
                <strong className="text-[var(--text-primary)]">
                  {formatNumber(c.students)} students
                </strong>
                . Adding a microtransit feeder route to {c.nearest_rail_name} ({c.nearest_rail_mode})
                or {c.nearest_brt_name} would directly close this gap.
              </p>
            )}
          </div>

          <div className="font-mono-code text-[11px] text-[var(--text-muted)]">
            WGS84: {c.lat.toFixed(5)}, {c.lon.toFixed(5)}
          </div>
        </div>
      </aside>
    );
  }

  // Sub-district Inspector
  const d = selected.data;
  const xVec = extractFeatureVector(modelArtifact, {
    dist_ind_m: d.dist_ind_m,
    camp_dens: d.camp_dens,
    toll_density: d.toll_density,
    sma_grad: d.sma_grad,
    area_km2: d.area_km2,
  });
  const explanation = predictAndExplain(modelArtifact, xVec);
  const targetCls = explanation.predictedClass;
  const maxAbsContrib = Math.max(
    0.05,
    ...explanation.contributions.map((row) => Math.abs(row[targetCls])),
  );

  const comparisonRows = [
    { key: 'sma_grad', label: 'High school graduates', val: d.sma_grad },
    { key: 'dist_ind_m', label: 'Industrial zone distance', val: d.dist_ind_m },
    { key: 'toll_density', label: 'Toll road density', val: d.toll_density },
    { key: 'area_km2', label: 'Land area', val: d.area_km2 },
    { key: 'camp_dens', label: 'Existing campus density', val: d.camp_dens },
    { key: 'dist_rail_m', label: 'Nearest rail hub', val: d.dist_rail_m },
    { key: 'dist_brt_m', label: 'Nearest TransJakarta stop', val: d.dist_brt_m },
  ];

  return (
    <aside
      aria-label="Sub-district suitability inspector"
      className="hud-panel pointer-events-auto fixed bottom-4 right-3 top-20 z-20 flex w-[350px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-2xl sm:right-4 sm:w-[390px]"
    >
      <div className="flex items-start justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold text-white"
              style={{ backgroundColor: getClassColor(d.oof_pred) }}
            >
              OOF: {getClassLabel(d.oof_pred)}
            </span>
            <span className="font-mono-code rounded-md border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)]">
              {d.kode_kec}
            </span>
          </div>
          <h2 className="m-0 mt-1.5 text-base font-bold leading-snug text-[var(--text-primary)]">
            {d.kecamatan}
          </h2>
          <p className="m-0 mt-0.5 text-xs text-[var(--text-secondary)]">
            {d.kab_kota}, {d.provinsi}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 text-xs">
        <button
          type="button"
          onClick={() => onLoadInSimulator(d)}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-cobalt-solid)] px-3.5 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-95"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Load district into What-If Simulator</span>
        </button>

        {/* Out-of-fold vs Ground truth + Probabilities */}
        <section className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-3">
          <div className="flex items-center justify-between">
            <h3 className="m-0 text-xs font-bold text-[var(--text-primary)]">
              Spatial CV probabilities
            </h3>
            <span className="text-[11px] text-[var(--text-secondary)]">
              Truth:{' '}
              <strong style={{ color: getClassColor(d.label_reko) }}>
                {getClassLabel(d.label_reko)}
              </strong>
            </span>
          </div>
          {[
            { cls: 2, label: 'Highly Recommended', prob: d.oof_prob_2 },
            { cls: 1, label: 'Moderately Recommended', prob: d.oof_prob_1 },
            { cls: 0, label: 'Not Recommended', prob: d.oof_prob_0 },
          ].map((row) => (
            <div key={row.cls} className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[var(--text-secondary)]">{row.label}</span>
                <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                  {formatPercent(row.prob, 1)}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-solid)]">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.round(row.prob * 100)}%`,
                    backgroundColor: getClassColor(row.cls),
                  }}
                />
              </div>
            </div>
          ))}
        </section>

        {/* Exact Saabas Tree-Path Explanation */}
        <section className="space-y-2">
          <div className="flex items-baseline justify-between">
            <h3 className="m-0 text-xs font-bold text-[var(--text-primary)]">
              Local explanation (Saabas tree-path)
            </h3>
            <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
              Prior {formatPercent(explanation.baseProbabilities[targetCls], 1)}
            </span>
          </div>
          <p className="m-0 text-[11px] text-[var(--text-secondary)]">
            How each feature shifts full-model probability for{' '}
            <strong style={{ color: getClassColor(targetCls) }}>{getClassLabel(targetCls)}</strong>:
          </p>
          <div className="space-y-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-solid)] p-3">
            {modelArtifact.features.map((feat, idx) => {
              const delta = explanation.contributions[idx][targetCls];
              const pctWidth = Math.min(100, (Math.abs(delta) / maxAbsContrib) * 100);
              const isPos = delta >= 0;
              return (
                <div key={feat.name} className="grid grid-cols-[108px_1fr_48px] items-center gap-2">
                  <span className="truncate text-[11px] text-[var(--text-secondary)]">
                    {feat.short_label}
                  </span>
                  <div className="grid grid-cols-2 items-center gap-0.5">
                    <div className="flex justify-end">
                      {!isPos && (
                        <div
                          className="h-2 rounded-l-sm bg-[#EF4444]"
                          style={{ width: `${pctWidth}%` }}
                        />
                      )}
                    </div>
                    <div className="flex justify-start">
                      {isPos && (
                        <div
                          className="h-2 rounded-r-sm bg-[#10B981]"
                          style={{ width: `${pctWidth}%` }}
                        />
                      )}
                    </div>
                  </div>
                  <span
                    className="tabular-nums text-right text-[11px] font-semibold"
                    style={{ color: isPos ? '#10B981' : '#EF4444' }}
                  >
                    {isPos ? '+' : ''}
                    {(delta * 100).toFixed(1)}%
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Feature values vs Regional Median */}
        <section className="space-y-2">
          <h3 className="m-0 text-xs font-bold text-[var(--text-primary)]">
            Spatial profile vs regional median
          </h3>
          <div className="divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-solid)]">
            {comparisonRows.map((row) => {
              const median = featureStats[row.key]?.median;
              return (
                <div
                  key={row.key}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-[11px]"
                >
                  <span className="text-[var(--text-secondary)]">{row.label}</span>
                  <div className="text-right">
                    <div className="tabular-nums font-semibold text-[var(--text-primary)]">
                      {formatFeatureValue(row.key, row.val)}
                    </div>
                    {median !== undefined && (
                      <div className="tabular-nums text-[10px] text-[var(--text-muted)]">
                        Median: {formatFeatureValue(row.key, median)}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </aside>
  );
}
