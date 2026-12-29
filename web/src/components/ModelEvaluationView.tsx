import { X } from 'lucide-react';
import { useState } from 'react';
import type { EvaluationMetrics } from '../types/geo';
import { formatPercent, getClassColor } from '../utils/format';

interface ModelEvaluationViewProps {
  metrics: EvaluationMetrics;
  onClose: () => void;
}

export function ModelEvaluationView({ metrics, onClose }: ModelEvaluationViewProps) {
  const [selectedRunId, setSelectedRunId] = useState<string>(
    metrics.serving_model.spatial_cv_run_id,
  );
  const [cvFilter, setCvFilter] = useState<'all' | 'spatial_cv' | 'stratified_cv'>('all');
  const [permKey, setPermKey] = useState<string>('baseline_5_spatial');
  const [calScheme, setCalScheme] = useState<'spatial_cv' | 'stratified_cv'>('spatial_cv');

  const visibleBenchmarks = metrics.benchmarks.filter((b) =>
    cvFilter === 'all' ? true : b.cv_scheme === cvFilter,
  );

  const selectedDetail = metrics.details[selectedRunId];
  const selectedRow = metrics.benchmarks.find((b) => b.id === selectedRunId);
  const permItems = metrics.permutation_importance[permKey] ?? [];
  const maxPerm = Math.max(0.05, ...permItems.map((p) => Math.abs(p.mean_drop_f1) + p.std_drop_f1));
  const calData = metrics.calibration[calScheme];

  const cm = selectedDetail?.confusion_matrix ?? [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];

  return (
    <section
      aria-label="Machine learning model evaluation"
      className="pointer-events-auto fixed inset-x-3 bottom-4 top-20 z-20 mx-auto flex max-w-6xl flex-col overflow-hidden rounded-2xl hud-panel sm:inset-x-4"
    >
      <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-4">
        <div>
          <h2 className="m-0 text-lg font-bold text-[var(--text-primary)]">
            Spatial Cross-Validation & Model Evaluation
          </h2>
          <p className="m-0 mt-0.5 text-xs text-[var(--text-secondary)]">
            Comparing Random Forest, HistGradientBoosting, and Logistic Regression across{' '}
            {metrics.dataset_summary.n_subdistricts} sub-districts and{' '}
            {metrics.dataset_summary.n_municipalities} municipalities under Spatial GroupKFold (by
            municipality) vs Stratified 5-Fold CV.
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

      <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 text-xs">
        {/* Key Ablation Takeaway */}
        <div className="rounded-xl border-l-4 border-[var(--brand-cobalt-solid)] bg-[var(--surface-subtle)] p-4">
          <h3 className="m-0 text-sm font-bold text-[var(--text-primary)]">
            Key Spatial Validation Finding
          </h3>
          <p className="m-0 mt-1.5 max-w-4xl leading-relaxed text-[var(--text-secondary)]">
            Grouping folds by municipality (<code className="font-mono-code">GroupKFold</code>)
            prevents spatial autocorrelation leakage between neighboring districts. Under Spatial
            CV, adding raw rail and TransJakarta distances (7 features) reduces Random Forest
            accuracy from <strong className="text-[var(--text-primary)]">83.6%</strong> to{' '}
            <strong className="text-[var(--text-primary)]">78.6%</strong> because BRT coverage is
            concentrated inside DKI Jakarta and shifts across outer regencies. We therefore serve
            the spatially robust 5-feature Random Forest for client-side tree-path explanations
            while transparently benchmarking Logistic Regression (
            <strong className="text-[var(--text-primary)]">93.3%</strong> Spatial CV) and
            HistGradientBoosting (<strong className="text-[var(--text-primary)]">89.3%</strong>{' '}
            Spatial CV).
          </p>
        </div>

        {/* Benchmark Matrix Table */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="m-0 text-sm font-bold text-[var(--text-primary)]">
                Model & Feature Ablation Benchmark
              </h3>
              <p className="m-0 text-[11px] text-[var(--text-secondary)]">
                Select any row to inspect its out-of-fold confusion matrix and per-class scores.
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-solid)] p-1">
              {[
                { id: 'all', label: 'All (12)' },
                { id: 'spatial_cv', label: 'Spatial CV' },
                { id: 'stratified_cv', label: 'Stratified CV' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCvFilter(opt.id as typeof cvFilter)}
                  className={`min-h-7 rounded-md px-2.5 text-[11px] font-semibold ${
                    cvFilter === opt.id
                      ? 'bg-[var(--brand-cobalt-solid)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-solid)]">
            <table className="w-full min-w-[680px] border-collapse text-xs">
              <caption className="visually-hidden">
                Cross-validation benchmark comparing classifiers and feature sets
              </caption>
              <thead className="border-b border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[11px] text-[var(--text-secondary)]">
                <tr>
                  <th scope="col" className="px-3 py-2.5 text-left font-semibold">
                    Model
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-left font-semibold">
                    Feature Set
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-left font-semibold">
                    Validation
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                    Accuracy
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                    Macro F1
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                    Log Loss
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {visibleBenchmarks.map((row) => {
                  const isSelected = row.id === selectedRunId;
                  const isServing = row.id === metrics.serving_model.spatial_cv_run_id;
                  return (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedRunId(row.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[var(--brand-cobalt-solid)]/15'
                          : 'hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      <td className="px-3 py-2.5 font-semibold text-[var(--text-primary)]">
                        <span>{row.model_label}</span>
                        {isServing && (
                          <span className="ml-2 rounded bg-[var(--brand-cobalt-solid)] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            Serving
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-[var(--text-secondary)]">
                        {row.feature_set_label}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                            row.cv_scheme === 'spatial_cv'
                              ? 'bg-[#0EA5E9]/15 text-[var(--signal-cyan)]'
                              : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {row.cv_scheme === 'spatial_cv' ? 'Spatial GroupKFold' : 'Stratified 5-Fold'}
                        </span>
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-right font-semibold text-[var(--text-primary)]">
                        {formatPercent(row.accuracy, 1)}{' '}
                        <span className="text-[10px] font-normal text-[var(--text-muted)]">
                          +/-{(row.accuracy_std * 100).toFixed(1)}
                        </span>
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-right font-semibold text-[var(--text-primary)]">
                        {row.macro_f1.toFixed(3)}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-right text-[var(--text-secondary)]">
                        {row.log_loss.toFixed(3)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Bottom Analytical Grid: Confusion Matrix + Calibration + Permutation Importance */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Confusion Matrix & Per-Class Metrics */}
          <section className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-solid)] p-4">
            <div>
              <h3 className="m-0 text-sm font-bold text-[var(--text-primary)]">
                Out-of-Fold Confusion Matrix
              </h3>
              <p className="m-0 text-[11px] text-[var(--text-secondary)]">
                {selectedRow
                  ? `${selectedRow.model_label} — ${selectedRow.feature_set_label} (${
                      selectedRow.cv_scheme === 'spatial_cv' ? 'Spatial CV' : 'Stratified CV'
                    })`
                  : ''}
              </p>
            </div>

            <div className="grid grid-cols-[90px_repeat(3,1fr)] gap-1.5 text-center text-[11px]">
              <div />
              <div className="font-semibold text-[var(--text-secondary)]">Pred 0</div>
              <div className="font-semibold text-[var(--text-secondary)]">Pred 1</div>
              <div className="font-semibold text-[var(--text-secondary)]">Pred 2</div>

              {[0, 1, 2].map((trueCls) => {
                const rowTotal = cm[trueCls].reduce((a, b) => a + b, 0) || 1;
                return (
                  <div key={trueCls} className="contents">
                    <div className="flex items-center justify-end pr-2 font-semibold text-[var(--text-secondary)]">
                      True {trueCls}
                    </div>
                    {[0, 1, 2].map((predCls) => {
                      const val = cm[trueCls][predCls];
                      const ratio = val / rowTotal;
                      const isDiag = trueCls === predCls;
                      const bg = isDiag
                        ? `rgba(16, 185, 129, ${0.15 + ratio * 0.65})`
                        : val > 0
                          ? `rgba(239, 68, 68, ${0.12 + ratio * 0.55})`
                          : 'var(--surface-subtle)';
                      return (
                        <div
                          key={`${trueCls}-${predCls}`}
                          className="font-mono-code rounded-lg border border-[var(--border-hairline)] py-3"
                          style={{ backgroundColor: bg }}
                        >
                          <div className="text-sm font-bold text-[var(--text-primary)]">{val}</div>
                          <div className="text-[10px] text-[var(--text-secondary)]">
                            {(ratio * 100).toFixed(0)}%
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {selectedDetail && (
              <table className="mt-2 w-full border-collapse text-[11px]">
                <caption className="visually-hidden">Per-class precision, recall, and F1 score</caption>
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                    <th scope="col" className="py-1.5 text-left font-semibold">
                      Class
                    </th>
                    <th scope="col" className="py-1.5 text-right font-semibold">
                      Precision
                    </th>
                    <th scope="col" className="py-1.5 text-right font-semibold">
                      Recall
                    </th>
                    <th scope="col" className="py-1.5 text-right font-semibold">
                      F1
                    </th>
                    <th scope="col" className="py-1.5 text-right font-semibold">
                      Support
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {selectedDetail.per_class.map((c) => (
                    <tr key={c.class_id}>
                      <td className="py-1.5 font-medium text-[var(--text-primary)]">
                        <span
                          className="mr-1.5 inline-block h-2 w-2 rounded-full"
                          style={{ backgroundColor: getClassColor(c.class_id) }}
                          aria-hidden="true"
                        />
                        {c.label}
                      </td>
                      <td className="tabular-nums py-1.5 text-right">{c.precision.toFixed(3)}</td>
                      <td className="tabular-nums py-1.5 text-right">{c.recall.toFixed(3)}</td>
                      <td className="tabular-nums py-1.5 text-right font-semibold">
                        {c.f1.toFixed(3)}
                      </td>
                      <td className="tabular-nums py-1.5 text-right text-[var(--text-muted)]">
                        {c.support}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {/* Calibration Reliability Curve */}
          <section className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-solid)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="m-0 text-sm font-bold text-[var(--text-primary)]">
                  Probability Calibration (Serving RF)
                </h3>
                <p className="m-0 text-[11px] text-[var(--text-secondary)]">
                  Mean Brier score:{' '}
                  <strong className="tabular-nums text-[var(--text-primary)]">
                    {calData.mean_brier_score.toFixed(4)}
                  </strong>{' '}
                  (lower is better)
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-1">
                {(['spatial_cv', 'stratified_cv'] as const).map((scheme) => (
                  <button
                    key={scheme}
                    type="button"
                    onClick={() => setCalScheme(scheme)}
                    className={`min-h-7 rounded px-2 text-[11px] font-semibold ${
                      calScheme === scheme
                        ? 'bg-[var(--brand-cobalt-solid)] text-white'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {scheme === 'spatial_cv' ? 'Spatial CV' : 'Stratified'}
                  </button>
                ))}
              </div>
            </div>

            <figure className="m-0">
              <svg
                role="img"
                aria-label="One-vs-rest reliability diagram showing predicted probability versus observed frequency for Classes 0, 1, and 2"
                viewBox="0 0 360 220"
                className="h-52 w-full"
              >
                {/* Gridlines */}
                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                  const x = 44 + t * 290;
                  const y = 190 - t * 165;
                  return (
                    <g key={t}>
                      <line
                        x1={44}
                        y1={y}
                        x2={334}
                        y2={y}
                        stroke="currentColor"
                        strokeOpacity="0.12"
                      />
                      <line
                        x1={x}
                        y1={25}
                        x2={x}
                        y2={190}
                        stroke="currentColor"
                        strokeOpacity="0.12"
                      />
                      <text
                        x={38}
                        y={y + 4}
                        textAnchor="end"
                        fontSize="10"
                        fill="var(--text-muted)"
                      >
                        {(t * 100).toFixed(0)}%
                      </text>
                      <text
                        x={x}
                        y={206}
                        textAnchor="middle"
                        fontSize="10"
                        fill="var(--text-muted)"
                      >
                        {(t * 100).toFixed(0)}%
                      </text>
                    </g>
                  );
                })}
                {/* Perfect calibration diagonal */}
                <line
                  x1={44}
                  y1={190}
                  x2={334}
                  y2={25}
                  stroke="var(--text-muted)"
                  strokeDasharray="4 4"
                  strokeWidth="1.2"
                />
                {/* Per-class curves */}
                {calData.classes.map((cls) => {
                  const color = getClassColor(cls.class_id);
                  const pts = cls.bins
                    .map((b) => `${44 + b.mean_predicted * 290},${190 - b.fraction_positive * 165}`)
                    .join(' ');
                  return (
                    <g key={cls.class_id}>
                      <polyline fill="none" stroke={color} strokeWidth="2.2" points={pts} />
                      {cls.bins.map((b, i) => (
                        <circle
                          key={i}
                          cx={44 + b.mean_predicted * 290}
                          cy={190 - b.fraction_positive * 165}
                          r="3.2"
                          fill={color}
                        />
                      ))}
                    </g>
                  );
                })}
              </svg>
              <figcaption className="mt-2 flex flex-wrap gap-3 text-[11px] text-[var(--text-secondary)]">
                {calData.classes.map((cls) => (
                  <span key={cls.class_id} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: getClassColor(cls.class_id) }}
                      aria-hidden="true"
                    />
                    <span>
                      {cls.label} (Brier {cls.brier_score.toFixed(3)})
                    </span>
                  </span>
                ))}
              </figcaption>
            </figure>
          </section>
        </div>

        {/* Held-out Permutation Feature Importance */}
        <section className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-solid)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="m-0 text-sm font-bold text-[var(--text-primary)]">
                Held-Out Permutation Feature Importance (Macro-F1 Drop)
              </h3>
              <p className="m-0 text-[11px] text-[var(--text-secondary)]">
                Measured on unseen validation folds (15 repeats per fold) rather than biased
                in-sample Gini impurity.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-1">
              {[
                { key: 'baseline_5_spatial', label: 'Baseline 5 (Spatial)' },
                { key: 'baseline_5_stratified', label: 'Baseline 5 (Stratified)' },
                { key: 'enriched_7_spatial', label: 'Enriched 7 (Spatial)' },
                { key: 'enriched_7_stratified', label: 'Enriched 7 (Stratified)' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setPermKey(opt.key)}
                  className={`min-h-7 rounded px-2 text-[11px] font-semibold ${
                    permKey === opt.key
                      ? 'bg-[var(--brand-cobalt-solid)] text-white'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            {permItems.map((item) => {
              const barPct = Math.max(0, (item.mean_drop_f1 / maxPerm) * 100);
              return (
                <div
                  key={item.feature}
                  className="grid grid-cols-[190px_1fr_110px] items-center gap-3"
                >
                  <div className="truncate font-medium text-[var(--text-primary)]">
                    {item.label}
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${barPct}%`,
                        backgroundColor: item.mean_drop_f1 >= 0 ? '#2563EB' : '#EF4444',
                      }}
                    />
                  </div>
                  <div className="tabular-nums text-right text-[11px] text-[var(--text-secondary)]">
                    <strong className="text-[var(--text-primary)]">
                      {item.mean_drop_f1 >= 0 ? '+' : ''}
                      {item.mean_drop_f1.toFixed(3)}
                    </strong>{' '}
                    +/-{item.std_drop_f1.toFixed(3)}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </section>
  );
}
