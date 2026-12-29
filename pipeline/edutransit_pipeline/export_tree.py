"""Export scikit-learn RandomForestClassifier to compact JSON + exact Saabas explainer."""

from __future__ import annotations

from typing import Any

import numpy as np
from sklearn.ensemble import RandomForestClassifier

from .config import CLASS_COLORS, CLASS_LABELS, FEATURE_METADATA


def _normalize_node_values(raw_values: np.ndarray) -> list[list[float]]:
    """Normalize tree.value (n_nodes, 1, n_classes) to per-node probability vectors."""
    mat = raw_values[:, 0, :].astype(np.float64)
    row_sums = mat.sum(axis=1, keepdims=True)
    safe_sums = np.where(row_sums == 0.0, 1.0, row_sums)
    probs = mat / safe_sums
    return probs.tolist()


def export_random_forest(
    clf: RandomForestClassifier,
    feature_names: list[str],
    feature_stats: dict[str, dict[str, float]],
) -> dict[str, Any]:
    """Serialize a fitted RandomForestClassifier into a compact zero-dependency JSON artifact."""
    trees: list[dict[str, Any]] = []
    for estimator in clf.estimators_:
        t = estimator.tree_
        trees.append(
            {
                "f": [int(v) for v in t.feature.tolist()],
                "t": [float(v) for v in t.threshold.tolist()],
                "l": [int(v) for v in t.children_left.tolist()],
                "r": [int(v) for v in t.children_right.tolist()],
                "v": _normalize_node_values(t.value),
            }
        )

    classes = [
        {
            "id": int(cls_id),
            "label": CLASS_LABELS[int(cls_id)],
            "color": CLASS_COLORS[int(cls_id)],
        }
        for cls_id in clf.classes_.tolist()
    ]

    features_payload = [
        {
            "name": name,
            **FEATURE_METADATA[name],
            "stats": feature_stats[name],
        }
        for name in feature_names
    ]

    return {
        "schema_version": "1.0",
        "model_type": "random_forest_classifier",
        "n_estimators": len(trees),
        "n_classes": len(classes),
        "feature_names": feature_names,
        "features": features_payload,
        "classes": classes,
        "trees": trees,
    }


def predict_and_explain_artifact(
    artifact: dict[str, Any],
    x_vector: list[float] | np.ndarray,
) -> dict[str, Any]:
    """Reference Python evaluator matching the TypeScript runtime (exact predict_proba + Saabas)."""
    n_features = len(artifact["feature_names"])
    n_classes = int(artifact["n_classes"])
    trees = artifact["trees"]
    n_trees = len(trees)

    base_proba = [0.0] * n_classes
    leaf_proba = [0.0] * n_classes
    contributions = [[0.0] * n_classes for _ in range(n_features)]

    for tree in trees:
        f_arr = tree["f"]
        t_arr = tree["t"]
        l_arr = tree["l"]
        r_arr = tree["r"]
        v_arr = tree["v"]

        node = 0
        root_probs = v_arr[0]
        for c in range(n_classes):
            base_proba[c] += root_probs[c]

        prev_probs = root_probs
        while f_arr[node] >= 0:
            feat_idx = f_arr[node]
            next_node = l_arr[node] if x_vector[feat_idx] <= t_arr[node] else r_arr[node]
            next_probs = v_arr[next_node]
            for c in range(n_classes):
                contributions[feat_idx][c] += next_probs[c] - prev_probs[c]
            prev_probs = next_probs
            node = next_node

        for c in range(n_classes):
            leaf_proba[c] += prev_probs[c]

    inv_n = 1.0 / n_trees
    base_proba = [v * inv_n for v in base_proba]
    probabilities = [v * inv_n for v in leaf_proba]
    contributions = [[val * inv_n for val in row] for row in contributions]

    predicted_class = max(range(n_classes), key=lambda idx: probabilities[idx])

    return {
        "predicted_class": predicted_class,
        "probabilities": probabilities,
        "base_probabilities": base_proba,
        "contributions": contributions,
    }


def build_parity_fixtures(
    artifact: dict[str, Any],
    clf: RandomForestClassifier,
    X: np.ndarray,
    kode_kec_list: list[str],
) -> dict[str, Any]:
    """Verify exact scikit-learn parity and generate cross-language test fixtures."""
    sklearn_proba = clf.predict_proba(X)
    cases = []
    max_diff = 0.0

    for idx, kode in enumerate(kode_kec_list):
        x_row = [float(v) for v in X[idx].tolist()]
        result = predict_and_explain_artifact(artifact, x_row)
        diff = float(np.max(np.abs(np.array(result["probabilities"]) - sklearn_proba[idx])))
        if diff > max_diff:
            max_diff = diff

        # Verify exact Saabas additivity: base + sum(contributions) == probabilities
        for c in range(artifact["n_classes"]):
            reconstructed = result["base_probabilities"][c] + sum(
                row[c] for row in result["contributions"]
            )
            if abs(reconstructed - result["probabilities"][c]) > 1e-10:
                raise AssertionError(
                    f"Saabas additivity failed for {kode} class {c}: "
                    f"{reconstructed} vs {result['probabilities'][c]}"
                )

        cases.append(
            {
                "kode_kec": kode,
                "x": x_row,
                "predicted_class": result["predicted_class"],
                "probabilities": result["probabilities"],
                "base_probabilities": result["base_probabilities"],
                "contributions": result["contributions"],
            }
        )

    if max_diff > 1e-10:
        raise AssertionError(f"Artifact probability mismatch vs scikit-learn: {max_diff}")

    return {
        "n_cases": len(cases),
        "max_sklearn_diff": max_diff,
        "feature_names": artifact["feature_names"],
        "cases": cases,
    }
