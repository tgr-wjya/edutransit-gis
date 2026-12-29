[![CI Pipeline](https://github.com/tgr-wjya/edutransit-gis/actions/workflows/ci.yml/badge.svg)](https://github.com/tgr-wjya/edutransit-gis/actions/workflows/ci.yml)

# EduTransit GIS

**Jabodetabek Transit Accessibility & Campus Suitability Platform**

Live app: [https://edutransit.tegarwk.dev/](https://edutransit.tegarwk.dev/)

Interactive WebGIS and spatial Machine Learning platform mapping mass-transit accessibility for 266 higher-education institutions and forecasting satellite campus suitability across 299 sub-districts (*kecamatan*) in Greater Jakarta (Jabodetabek) and Karawang.

## Architecture Overview

EduTransit GIS separates heavy metric geospatial processing and cross-validation in Python from a zero-cold-start WebGL frontend designed for static CDN deployment (Cloudflare Pages):

```text
edutransit-gis/
├── data/
│   ├── raw/                  # 6 canonical deduplicated shapefiles (20 MB total)
│   └── processed/            # Extracted UTM48S features and out-of-fold predictions CSV
├── pipeline/                 # Python spatial feature engineering, Spatial CV, and model export
│   ├── pyproject.toml
│   ├── edutransit_pipeline/
│   │   ├── config.py         # CRS constants, feature metadata, class labels
│   │   ├── spatial.py        # UTM48S metric calculations, Douglas-Peucker simplification
│   │   ├── modeling.py       # Spatial GroupKFold vs Stratified CV, calibration, permutation importance
│   │   ├── export_tree.py    # Compact JSON tree serializer + Saabas path attribution reference
│   │   └── build.py          # End-to-end build CLI (`edutransit-build`)
│   └── tests/                # Pytest suite (CRS, spatial extraction, CV schema, sklearn parity)
├── web/                      # Vite + React + TypeScript + Tailwind CSS + MapLibre GL JS
│   ├── public/data/          # Optimized GeoJSONs (<1 MB polygons) + model_artifact.json + metrics
│   ├── src/
│   │   ├── ml/               # Pure TypeScript Random Forest evaluator + Saabas explainer (<0.1 ms)
│   │   ├── components/       # MapCanvas, FilterDock, InspectorDrawer, SimulatorDrawer,
│   │   │                     # TransitGapView, ModelEvaluationView, TopBar
│   │   └── hooks/            # Dataset loader and system-aware color-scheme controller
│   └── wrangler.jsonc        # Cloudflare Pages static output configuration
├── .github/workflows/ci.yml  # Python lint/tests, TS typecheck/lint/Vitest parity, Lighthouse CI
└── .lighthouserc.json        # Lighthouse performance and accessibility assertions
```

## Key Capabilities

1. **Transit Accessibility Explorer (MapLibre GL JS WebGL)**
   - Maps 266 universities (PTN Public and PTS Private), 162 KRL/MRT/LRT stations, and 900 TransJakarta BRT stops on Carto Dark Matter / Positron vector tiles (no API key required).
   - Classifies campuses using metric UTM Zone 48S (`EPSG:32748`) buffers: **Transit-Oriented** (within 1,000 m of rail or 500 m of TransJakarta) vs **Transit-Isolated**.
   - Clicking any campus renders live spider lines to both its nearest rail hub and nearest TransJakarta stop inside the Inspector Drawer.

2. **ML Suitability Zoning & Infrastructure Overlays**
   - Choropleth of 299 sub-districts switching cleanly between **Spatial CV Out-of-Fold Predictions**, **Ground Truth**, and **Model Confidence**.
   - Overlays newly exported **Industrial Estates** and **Toll Road Corridors** directly onto the suitability map.
   - Clicking any sub-district reveals class probabilities, exact local Saabas tree-path explanations, and regional median comparisons, with one-click handoff to the What-If Simulator.

3. **Zero-Latency What-If Simulator (Pure TypeScript Random Forest)**
   - Executes the exported 100-tree Random Forest artifact (`0.25 MB` JSON) client-side in under 0.1 ms with zero WASM overhead or server cold starts.
   - Verified via automated cross-language Vitest suite (`web/src/ml/__tests__/treeEvaluator.test.ts`) to match scikit-learn `predict_proba` and Python Saabas attributions within `1e-10` across all 299 sub-districts.

4. **Transit Gap Prioritization**
   - Ranks all 138 Transit-Isolated campuses by a composite impact score (60% log-normalized student enrollment + 40% effective transit deficit distance) in an accessible sortable table with one-click map fly-to.

5. **Spatial Cross-Validation & Model Evaluation**
   - Benchmarks **Random Forest**, **HistGradientBoosting**, and **Logistic Regression** across 5 canonical spatial features vs 7 features (+nearest rail and BRT distances) under both **Spatial `GroupKFold` (by municipality)** and **Stratified 5-Fold CV**.
   - Spatial CV reveals that adding raw BRT distance introduces geographic shift between DKI Jakarta and outer regencies (dropping Random Forest Spatial CV accuracy from 83.6% to 78.6%), justifying the spatially robust 5-feature baseline for client-side serving.

## Spatial Cross-Validation Summary (299 Sub-districts, 22 Municipalities)

| Model | Feature Set | Spatial GroupKFold Acc | Stratified 5-Fold Acc | Spatial Macro F1 | Spatial Log Loss |
| :--- | :--- | :---: | :---: | :---: | :---: |
| Logistic Regression | Baseline (5 Spatial) | 93.3% | 94.3% | 0.935 | 0.242 |
| HistGradientBoosting | Baseline (5 Spatial) | 89.3% | 90.0% | 0.896 | 0.425 |
| **Random Forest (Serving)** | **Baseline (5 Spatial)** | **83.6%** | **85.3%** | **0.841** | **0.407** |
| Random Forest | Enriched (+2 Transit) | 78.6% | 81.3% | 0.791 | 0.521 |

## Local Development

### 1. Run the Python GIS & ML Pipeline
```bash
cd pipeline
python3 -m venv .venv
.venv/bin/pip install -e ".[dev]"
.venv/bin/edutransit-build
.venv/bin/ruff check .
.venv/bin/pytest --cov=edutransit_pipeline tests
```

### 2. Run the WebGIS Frontend
```bash
cd web
bun install
bun run dev
```

### 3. Verify Typecheck, Lint, ML Parity Tests, and Production Build
```bash
cd web
bun run typecheck
bun run lint
bun run test
bun run build
```

## Deploying to Cloudflare Workers (Static Assets)

Configured in `web/wrangler.jsonc` for Cloudflare Workers Static Assets with SPA fallback and observability enabled:
- **Root directory**: `/web`
- **Build command**: `bun run build`
- **Deploy command**: `npx wrangler deploy`
- **Preview command**: `npx wrangler preview`

Or deploy manually via Wrangler from `web/`:
```bash
bun run build
bunx wrangler deploy
```
