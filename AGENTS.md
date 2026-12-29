# Project Agent Instructions

Project-specific guidelines for **EduTransit GIS — Jabodetabek Transit Accessibility & Campus Suitability Platform**.

## 1. Architecture & Domain Logic
- **Monorepo Layout**:
  - `data/raw/`: 6 canonical deduplicated shapefiles (`subdistricts`, `campuses`, `stations`, `transjakarta`, `industrial_zones`, `toll_roads`).
  - `data/processed/`: Intermediate extracted spatial features and out-of-fold prediction CSVs.
  - `pipeline/`: Python ML & GIS pipeline (`pyproject.toml`, `edutransit_pipeline/`, `tests/`). Computes UTM Zone 48S (`EPSG:32748`) spatial features, benchmarks models under Spatial GroupKFold (by `KAB_KOTA`) vs Stratified K-Fold CV across 5-feature baseline and 7-feature (+transit) sets, simplifies WGS84 (`EPSG:4326`) GeoJSONs, and exports compact tree-ensemble JSON artifacts for zero-latency client-side inference.
  - `web/`: Vite + React + TypeScript + Tailwind CSS + MapLibre GL JS SPA served statically (Cloudflare Pages target, root `/`). Runs a pure TypeScript tree-ensemble evaluator with exact Saabas per-feature path contributions parity-tested against scikit-learn (`< 1e-6`).
- **Branding & Language**: 100% English UI and documentation, zero academic framing (`Soal 1/2`, `UAS`). Keep Indonesian higher-ed taxonomy with English labels (`PTN (Public)`, `PTS (Private)`, `Unggul (Excellent)`, `Baik Sekali (Very Good)`, `Baik (Good)`).

## 2. Coding & Communication Rules
- **Zero-Emoji Rule**: Under no circumstances generate emojis in code, comments, console logs, documentation, artifacts, or responses.
- **Modern Web Guidance**: Consult `modern-web-guidance` for UI primitives (drawers, tables, dark mode, accessibility) before writing web UI components.

## 3. Verification & Quality Gates
- **Python Pipeline**: `ruff check .` and `pytest --cov=edutransit_pipeline` inside `pipeline/`.
- **Web App**: `bun run typecheck`, `bun run lint`, `bun run test` (including Python-vs-TypeScript ML inference parity tests), `bun run build`, and Lighthouse CI (`.lighthouserc.json`, Performance >= 0.90, Accessibility >= 0.90).

## 4. Git Constraints
- Confirm `user.name` (`Tegar Wijaya Kusuma`) and `user.email` (`64220909+tgr-wjya@users.noreply.github.com`).
- Explicitly inform the user beforehand prior to executing commit or push commands.
- Exclude `.venv/`, `web/node_modules/`, `web/dist/`, `.coverage`, `coverage.xml`, `screenshot/`, and `*.zip` in `.gitignore`.
