"""Tests for Random Forest JSON serialization, scikit-learn parity, and Saabas additivity."""

from __future__ import annotations

import json

import numpy as np
from sklearn.ensemble import RandomForestClassifier

from edutransit_pipeline.config import ENRICHED_FEATURES, PIPELINE_PARITY_FIXTURE_PATH
from edutransit_pipeline.export_tree import (
    build_parity_fixtures,
    export_random_forest,
    predict_and_explain_artifact,
)


def test_random_forest_export_matches_sklearn_and_saabas_additivity():
    rng = np.random.default_rng(123)
    X = rng.normal(size=(90, len(ENRICHED_FEATURES)))
    y = rng.integers(0, 3, size=90)

    clf = RandomForestClassifier(n_estimators=25, max_depth=5, random_state=42)
    clf.fit(X, y)

    stats = {
        feat: {
            "min": float(X[:, idx].min()),
            "p05": float(np.percentile(X[:, idx], 5)),
            "median": float(np.median(X[:, idx])),
            "mean": float(X[:, idx].mean()),
            "p95": float(np.percentile(X[:, idx], 95)),
            "max": float(X[:, idx].max()),
        }
        for idx, feat in enumerate(ENRICHED_FEATURES)
    }

    artifact = export_random_forest(clf, ENRICHED_FEATURES, stats)
    assert artifact["n_estimators"] == 25
    assert artifact["n_classes"] == 3

    fixtures = build_parity_fixtures(
        artifact=artifact,
        clf=clf,
        X=X,
        kode_kec_list=[f"K-{i}" for i in range(len(X))],
    )
    assert fixtures["max_sklearn_diff"] < 1e-12

    sample = predict_and_explain_artifact(artifact, X[0])
    assert len(sample["probabilities"]) == 3
    assert abs(sum(sample["probabilities"]) - 1.0) < 1e-12
    for c in range(3):
        reconstructed = sample["base_probabilities"][c] + sum(
            row[c] for row in sample["contributions"]
        )
        assert abs(reconstructed - sample["probabilities"][c]) < 1e-12


def test_generated_parity_fixtures_present():
    assert PIPELINE_PARITY_FIXTURE_PATH.exists()
    with open(PIPELINE_PARITY_FIXTURE_PATH, encoding="utf-8") as f:
        data = json.load(f)
    assert data["n_cases"] == 299
    assert data["max_sklearn_diff"] < 1e-10
