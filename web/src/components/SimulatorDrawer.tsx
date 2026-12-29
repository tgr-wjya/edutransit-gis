import { RotateCcw, Sparkles } from 'lucide-react';
import { useMemo } from 'react';
import { extractFeatureVector, predictAndExplain } from '../ml/treeEvaluator';
import type { ModelArtifact, SubdistrictProperties } from '../types/geo';
import { formatFeatureValue, formatPercent, getClassColor, getClassLabel } from '../utils/format';

interface SimulatorDrawerProps {
  modelArtifact: ModelArtifact;
  subdistricts: SubdistrictProperties[];
  values: Record<string, number>;
  presetKode: string;
  onChangeValues: (next: Record<string, number>) => void;
  onSelectPreset: (kode: string) => void;
  onResetMedian: () => void;
}

export function SimulatorDrawer({
  modelArtifact,
  subdistricts,
  values,
  presetKode,
  onChangeValues,
  onSelectPreset,
  onResetMedian,
}: SimulatorDrawerProps) {
  const sortedDistricts = useMemo(
    () =>
      [...subdistricts].sort((a, b) =>
        `${a.kab_kota} ${a.kecamatan}`.localeCompare(`${b.kab_kota} ${b.kecamatan}`),
      ),
    [subdistricts],
  );

  const { explanation, latencyMs } = useMemo(() => {
    const start = performance.now();
    const xVec = extractFeatureVector(modelArtifact, values);
    const res = predictAndExplain(modelArtifact, xVec);
    const elapsed = performance.now() - start;
    return { explanation: res, latencyMs: elapsed };
  }, [modelArtifact, values]);

  const predCls = explanation.predictedClass;
  const maxAbsContrib = Math.max(
    0.05,
    ...explanation.contributions.map((row) => Math.abs(row[predCls])),
  );

  return (
    <aside
      aria-label="What-If ML Simulator"
      className="hud-panel pointer-events-auto fixed bottom-4 right-3 top-20 z-20 flex w-[360px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-2xl sm:right-4 sm:w-[410px]"
    >
      <div className="flex items-start justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-3.5">
        <div>
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[var(--brand-cobalt)]" aria-hidden="true" />
            <h2 className="m-0 text-sm font-bold text-[var(--text-primary)]">
              Live What-If Simulator
            </h2>
          </div>
          <p className="m-0 mt-0.5 text-[11px] text-[var(--text-secondary)]">
            Client-side Random Forest ({modelArtifact.n_estimators} trees) in{' '}
            <span className="tabular-nums font-semibold text-[var(--text-primary)]">
              {latencyMs < 0.1 ? '<0.1' : latencyMs.toFixed(2)} ms
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={onResetMedian}
          className="flex min-h-8 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-solid)] px-2.5 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          <span>Median</span>
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 text-xs">
        {/* Preset Seeder */}
        <div className="space-y-1.5">
          <label htmlFor="sim-preset" className="block font-semibold text-[var(--text-primary)]">
            Seed from real sub-district
          </label>
          <select
            id="sim-preset"
            value={presetKode}
            onChange={(e) => onSelectPreset(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-solid)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
          >
            <option value="">Custom hypothetical scenario</option>
            {sortedDistricts.map((d) => (
              <option key={d.kode_kec} value={d.kode_kec}>
                {d.kecamatan} — {d.kab_kota}
              </option>
            ))}
          </select>
        </div>

        {/* Live Prediction Output */}
        <section
          aria-live="polite"
          className="rounded-xl border p-3.5"
          style={{
            borderColor: getClassColor(predCls),
            backgroundColor: `${getClassColor(predCls)}16`,
          }}
        >
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                Predicted suitability class
              </div>
              <div
                className="mt-0.5 text-base font-bold"
                style={{ color: getClassColor(predCls) }}
              >
                {getClassLabel(predCls)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-[var(--text-secondary)]">Confidence</div>
              <div className="tabular-nums text-lg font-bold text-[var(--text-primary)]">
                {formatPercent(explanation.probabilities[predCls], 1)}
              </div>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            {[2, 1, 0].map((cls) => (
              <div
                key={cls}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-solid)] p-2"
              >
                <div className="truncate text-[10px] text-[var(--text-secondary)]">
                  {cls === 2 ? 'Highly Rec.' : cls === 1 ? 'Moderate' : 'Not Rec.'}
                </div>
                <div
                  className="tabular-nums mt-0.5 text-xs font-bold"
                  style={{ color: getClassColor(cls) }}
                >
                  {formatPercent(explanation.probabilities[cls], 1)}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Live Saabas Feature Contribution Chart */}
        <section className="space-y-1.5">
          <div className="flex items-baseline justify-between">
            <h3 className="m-0 text-xs font-bold text-[var(--text-primary)]">
              Why this prediction? (Saabas delta)
            </h3>
            <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
              Base {formatPercent(explanation.baseProbabilities[predCls], 1)}
            </span>
          </div>
          <div className="space-y-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-solid)] p-3">
            {modelArtifact.features.map((feat, idx) => {
              const delta = explanation.contributions[idx][predCls];
              const pct = Math.min(100, (Math.abs(delta) / maxAbsContrib) * 100);
              const isPos = delta >= 0;
              return (
                <div key={feat.name} className="grid grid-cols-[110px_1fr_48px] items-center gap-2">
                  <span className="truncate text-[11px] text-[var(--text-secondary)]">
                    {feat.short_label}
                  </span>
                  <div className="grid grid-cols-2 items-center gap-0.5">
                    <div className="flex justify-end">
                      {!isPos && (
                        <div
                          className="h-2 rounded-l-sm bg-[#EF4444]"
                          style={{ width: `${pct}%` }}
                        />
                      )}
                    </div>
                    <div className="flex justify-start">
                      {isPos && (
                        <div
                          className="h-2 rounded-r-sm bg-[#10B981]"
                          style={{ width: `${pct}%` }}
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

        {/* Data-Bounded Sliders */}
        <section className="space-y-3">
          <h3 className="m-0 text-xs font-bold text-[var(--text-primary)]">
            Spatial scenario levers (bounded to Jabodetabek data)
          </h3>
          {modelArtifact.features.map((feat) => {
            const val = values[feat.name] ?? feat.stats.median;
            const inputId = `sim-slider-${feat.name}`;
            return (
              <div
                key={feat.name}
                className="space-y-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-solid)] p-3"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor={inputId} className="font-semibold text-[var(--text-primary)]">
                    {feat.label}
                  </label>
                  <span className="tabular-nums font-bold text-[var(--brand-cobalt)]">
                    {formatFeatureValue(feat.name, val)}
                  </span>
                </div>
                <input
                  id={inputId}
                  type="range"
                  min={feat.stats.min}
                  max={feat.stats.max}
                  step={feat.step}
                  value={val}
                  onChange={(e) =>
                    onChangeValues({
                      ...values,
                      [feat.name]: Number(e.target.value),
                    })
                  }
                  className="w-full cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
                  <span className="tabular-nums">Min: {formatFeatureValue(feat.name, feat.stats.min)}</span>
                  <span className="tabular-nums">
                    Median: {formatFeatureValue(feat.name, feat.stats.median)}
                  </span>
                  <span className="tabular-nums">Max: {formatFeatureValue(feat.name, feat.stats.max)}</span>
                </div>
              </div>
            );
          })}
        </section>
      </div>
    </aside>
  );
}
