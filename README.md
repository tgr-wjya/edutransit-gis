[![CI Pipeline](https://github.com/tgr-wjya/edutransit-gis/actions/workflows/ci.yml/badge.svg)](https://github.com/tgr-wjya/edutransit-gis/actions/workflows/ci.yml)

# EduTransit GIS

**Jabodetabek Transit Accessibility & Campus Suitability Platform**

Live app: [https://edutransit.tegarwk.dev/](https://edutransit.tegarwk.dev/)

Interactive WebGIS and spatial Machine Learning platform mapping mass-transit accessibility for 266 higher-education institutions and forecasting satellite campus suitability across 299 sub-districts (*kecamatan*) in Greater Jakarta (Jabodetabek) and Karawang.

![EduTransit GIS — Transit Accessibility Explorer with Spider-Line Inspector](docs/images/transit-explorer.png)

## Key Metrics

| Category | Metric | Value |
| :--- | :--- | :--- |
| **Domain Scale** | Higher-education campuses mapped | 266 (`41 PTN` public, `225 PTS` private) |
| **Domain Scale** | Mass-transit nodes & admin zones | 162 rail hubs (`125 KRL`, `24 LRT`, `13 MRT`), 900 TransJakarta stops, 299 sub-districts (22 municipalities) |
| **Transit Deficit** | Transit-Isolated campuses (>1,000 m rail and >500 m BRT) | **138 / 266 (51.9%)** |
| **Student Impact** | Students enrolled at Transit-Isolated campuses | **1,126,456 / 2,297,296 (49.0%)** |
| **Spatial Optimization** | Raw shapefiles -> web GeoJSON payload | `94 MB -> 20 MB` canonical raw -> **1.8 MB** total web GeoJSON (`subdistricts.geojson` 0.95 MB) |
| **Client-Side ML** | Exported Random Forest (100 trees, pure TypeScript) | **0.25 MB** JSON, **`< 0.1 ms`** inference, **`1.11e-16`** max probability diff vs scikit-learn (299/299 parity in CI) |
| **Production Bundle** | Cloudflare Workers Static Assets (`web/dist`) | **3.2 MB** static output, zero backend cold starts |

## Architecture & Data Flow

EduTransit GIS separates metric UTM48S geospatial processing and Spatial Cross-Validation in Python from a zero-cold-start WebGL frontend served on Cloudflare Workers Static Assets.

```mermaid
flowchart LR
    RAW["6 Canonical Shapefiles (20 MB, UTM48S & WGS84)"] --> PY["Python Pipeline (pipeline/)"]
    PY --> FEAT["UTM48S Feature Extraction & Douglas-Peucker Simplification"]
    PY --> CV["Spatial GroupKFold vs Stratified 5-Fold CV"]
    FEAT --> GEO["6 Web GeoJSON Layers (1.8 MB)"]
    CV --> ART["RF Tree JSON (0.25 MB) + Evaluation Metrics + Parity Fixtures"]
    GEO --> CF["Cloudflare Workers Static Assets (edutransit.tegarwk.dev)"]
    ART --> CF
    CF --> MAP["MapLibre GL JS (Carto Vector Tiles, 60 FPS)"]
    CF --> TSML["Pure TypeScript RF + Saabas Explainer (<0.1 ms)"]
```

```text
edutransit-gis/
├── data/
│   ├── raw/                  # 6 canonical deduplicated shapefiles (20 MB total)
│   └── processed/            # Extracted UTM48S features and out-of-fold predictions CSV
├── docs/images/              # Live UI captures and Spatial CV ablation SVG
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
│   └── wrangler.jsonc        # Cloudflare Workers Static Assets configuration
├── .github/workflows/ci.yml  # Python lint/tests, TS typecheck/lint/Vitest parity, Lighthouse CI
└── .lighthouserc.json        # Lighthouse performance and accessibility assertions
```

## Interface Views

### ML Suitability Zoning & Live What-If Simulator
Choropleth of 299 sub-districts (Spatial CV Out-of-Fold Prediction, Ground Truth, or Model Confidence) layered with Industrial Estates and Toll Road corridors. The right drawer runs the 100-tree Random Forest client-side with real-time Saabas tree-path attributions.

![EduTransit GIS — ML Suitability Zoning and Live What-If Simulator](docs/images/suitability-simulator.png)

### Spatial Cross-Validation & Model Evaluation
Compares Random Forest, HistGradientBoosting, and Logistic Regression across 5 canonical spatial features vs 7 features (+nearest rail and BRT distances) under Spatial `GroupKFold` (grouped by municipality) and Stratified 5-Fold CV, with interactive confusion matrices, calibration curves, and held-out permutation importance.

![EduTransit GIS — Spatial Cross-Validation and Model Evaluation](docs/images/model-evaluation.png)

## Spatial Cross-Validation Benchmark

Grouping folds by municipality (`GroupKFold`) prevents spatial autocorrelation leakage between adjacent sub-districts. Adding raw rail and TransJakarta distances drops Spatial CV accuracy across all models because BRT coverage is concentrated inside DKI Jakarta and shifts across outer regencies — justifying the spatially robust 5-feature baseline for client-side serving.

![Spatial GroupKFold vs Stratified 5-Fold Accuracy Ablation](docs/images/spatial-cv-ablation.svg)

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

---

made with ◉‿◉
