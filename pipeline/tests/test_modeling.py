"""Tests for Spatial GroupKFold vs Stratified CV benchmarking and calibration."""

from __future__ import annotations

import numpy as np
import pandas as pd

from edutransit_pipeline.config import ENRICHED_FEATURES
from edutransit_pipeline.modeling import compute_feature_stats, run_benchmark_and_train


def _make_synthetic_df(n: int = 120) -> pd.DataFrame:
    rng = np.random.default_rng(7)
    regions = [f"Region_{i % 6}" for i in range(n)]
    sma = rng.integers(800, 5500, size=n)
    dist_ind = rng.uniform(500, 35000, size=n)
    toll = rng.uniform(0, 1200, size=n)
    area = rng.uniform(5, 120, size=n)
    camp_dens = rng.uniform(0, 1.2, size=n)
    dist_rail = rng.uniform(300, 20000, size=n)
    dist_brt = rng.uniform(300, 25000, size=n)

    score = (sma / 5500.0) - (dist_ind / 35000.0) + (toll / 2400.0)
    labels = np.where(score > 0.35, 2, np.where(score > -0.1, 1, 0))

    return pd.DataFrame(
        {
            "kode_kec": [f"31.01.{i:02d}" for i in range(n)],
            "kecamatan": [f"District {i}" for i in range(n)],
            "kab_kota": regions,
            "provinsi": ["DKI Jakarta"] * n,
            "dist_ind_m": dist_ind,
            "camp_dens": camp_dens,
            "toll_density": toll,
            "sma_grad": sma,
            "area_km2": area,
            "dist_rail_m": dist_rail,
            "dist_brt_m": dist_brt,
            "label_reko": labels,
        }
    )


def test_feature_stats_ordered():
    df = _make_synthetic_df()
    stats = compute_feature_stats(df, ENRICHED_FEATURES)
    for feat in ENRICHED_FEATURES:
        s = stats[feat]
        assert s["min"] <= s["p05"] <= s["median"] <= s["p95"] <= s["max"]


def test_benchmark_and_train_structure():
    df = _make_synthetic_df()
    result = run_benchmark_and_train(df, random_state=42)
    ev = result["evaluation"]

    # 2 feature sets x 3 models x 2 CV schemes = 12 benchmark runs
    assert len(ev["benchmarks"]) == 12
    assert len(ev["details"]) == 12

    for row in ev["benchmarks"]:
        assert 0.0 <= row["accuracy"] <= 1.0
        assert 0.0 <= row["macro_f1"] <= 1.0
        assert row["log_loss"] > 0.0

    for scheme in ["spatial_cv", "stratified_cv"]:
        cal = ev["calibration"][scheme]
        assert 0.0 <= cal["mean_brier_score"] <= 1.0
        assert len(cal["classes"]) == 3

    assert len(ev["permutation_importance"]["baseline_5_spatial"]) == 5
    assert len(ev["permutation_importance"]["enriched_7_spatial"]) == 7
    assert result["oof_spatial_proba"].shape == (len(df), 3)
    assert np.allclose(result["oof_spatial_proba"].sum(axis=1), 1.0, atol=1e-6)
