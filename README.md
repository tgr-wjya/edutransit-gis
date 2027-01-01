[![ci](https://github.com/tgr-wjya/edutransit-gis/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/tgr-wjya/edutransit-gis/actions/workflows/ci.yml)

# edutransit gis

an old academic project turned into an interactive web map. it checks how close universities in greater jakarta (jabodetabek) and karawang are to public transit, and tries to guess which sub-districts (*kecamatan*) might make sense for a future satellite campus.

live at [edutransit.tegarwk.dev](https://edutransit.tegarwk.dev/)

![edutransit gis map showing campuses and lines to their nearest transit stops](docs/images/transit-explorer.png)

## what it covers

- 266 campuses (41 public / `ptn`, 225 private / `pts`) across 299 sub-districts in 22 cities and regencies
- 162 rail stations (125 `krl`, 24 `lrt`, 13 `mrt`) and 900 transjakarta stops
- 138 of 266 campuses (51.9%) are more than 1,000 m from a train station and more than 500 m from a transjakarta stop
- those campuses account for 1,126,456 of 2,297,296 enrolled students (49.0%)

## views

### campus suitability and what-if tool

colors each of the 299 sub-districts by model prediction, actual label, or confidence, with industrial estates and toll roads drawn on top. you can change the inputs in the side panel and watch the random forest prediction update right in the browser, along with which inputs pushed it up or down.

![suitability map and side panel what-if simulator](docs/images/suitability-simulator.png)

### model evaluation

compares three models (`logistic regression`, `histgradientboosting`, and `random forest`) with calibration curves, confusion matrices, and feature importance charts.

![model evaluation view with comparison charts](docs/images/model-evaluation.png)

when testing, sub-districts are grouped by city or regency (`GroupKFold`) instead of split at random. that keeps neighboring sub-districts from ending up in both training and test sets and making the score look better than it is.

adding raw distance to rail and transjakarta made accuracy drop across all models when tested on unseen cities or regencies. transjakarta is mostly inside dki jakarta, so that pattern doesn't hold up as well in outer areas. because of that, the app uses the simpler 5-feature version.

![chart comparing grouped vs random 5-fold accuracy](docs/images/spatial-cv-ablation.svg)

| model | features | grouped accuracy | random 5-fold | macro f1 | log loss |
| :--- | :--- | :---: | :---: | :---: | :---: |
| logistic regression | 5 spatial | 93.3% | 94.3% | 0.935 | 0.242 |
| histgradientboosting | 5 spatial | 89.3% | 90.0% | 0.896 | 0.425 |
| random forest (used in app) | 5 spatial | 83.6% | 85.3% | 0.841 | 0.407 |
| random forest | 5 spatial + 2 transit | 78.6% | 81.3% | 0.791 | 0.521 |

## how it works

![how edutransit gis works: raw shapefiles through python pipeline to static geojson and random forest json on cloudflare workers](docs/images/data-flow.svg)

the map cleanup and model training happen ahead of time in python:

- distances are measured in meters (`utm48s`), and map shapes are simplified so the browser doesn't choke on them (94 mb raw shapefiles down to 20 mb cleaned, then 1.8 mb of geojson; `subdistricts.geojson` is 0.95 mb)
- the 100-tree random forest is exported as a 0.25 mb json file
- the frontend is just static files (3.2 mb built) with no backend to wake up. a small typescript function reads the json file and runs predictions in the browser in under 0.1 ms, matching scikit-learn across all 299 sub-districts (`1.11e-16` max probability difference, checked in ci)

project layout:

- `data/` holds the 6 cleaned shapefiles (20 mb) and exported csv files
- `pipeline/` holds the python scripts and tests for map processing, training, and exporting
- `web/` holds the react map app, the typescript random forest runner, and cloudflare config

## stack

- python, pandas, scikit-learn, shapely, pyproj, pyshp
- react, typescript, vite, tailwind css, maplibre gl js
- cloudflare workers static assets

## running locally

1. run the python pipeline and tests:

```bash
cd pipeline
python3 -m venv .venv
.venv/bin/pip install -e ".[dev]"
.venv/bin/edutransit-build
.venv/bin/ruff check .
.venv/bin/pytest --cov=edutransit_pipeline tests
```

2. start the web app:

```bash
cd web
bun install
bun run dev
```

3. run typecheck, lint, tests (including python-vs-typescript model parity), and build:

```bash
cd web
bun run typecheck
bun run lint
bun run test
bun run build
```

## deployment

configured in `web/wrangler.jsonc` for cloudflare workers static assets:

- root directory: `/web`
- build command: `bun run build`
- deploy command: `npx wrangler deploy`
- preview command: `npx wrangler preview`

## license

all rights reserved — see [LICENSE](LICENSE). copyright registration (*hak cipta / hki*) for the compiled dataset and spatial analysis is currently in progress.

---

made with ◉‿◉
