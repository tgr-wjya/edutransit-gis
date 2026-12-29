"""Spatial CV vs Stratified CV benchmarking, calibration, and permutation importance."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.calibration import calibration_curve
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    log_loss,
    precision_recall_fscore_support,
)
from sklearn.model_selection import GroupKFold, StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from .config import BASELINE_FEATURES, CLASS_LABELS, ENRICHED_FEATURES, FEATURE_METADATA


def build_candidate_models(random_state: int = 42) -> dict[str, Any]:
    """Return candidate classifiers for rigorous cross-validation benchmarking."""
    return {
        "random_forest": {
            "label": "Random Forest",
            "estimator": RandomForestClassifier(
                n_estimators=100,
                max_depth=7,
                min_samples_leaf=2,
                random_state=random_state,
            ),
        },
        "hist_gradient_boosting": {
            "label": "HistGradientBoosting",
            "estimator": HistGradientBoostingClassifier(
                max_iter=120,
                max_depth=5,
                learning_rate=0.06,
                min_samples_leaf=8,
                random_state=random_state,
            ),
        },
        "logistic_regression": {
            "label": "Logistic Regression",
            "estimator": make_pipeline(
                StandardScaler(),
                LogisticRegression(max_iter=1000, random_state=random_state),
            ),
        },
    }


def _evaluate_cv(
    estimator: Any,
    X: np.ndarray,
    y: np.ndarray,
    splits: list[tuple[np.ndarray, np.ndarray]],
) -> tuple[dict[str, Any], np.ndarray, np.ndarray]:
    """Run cross-validation over explicit train/test splits and return metrics + OOF predictions."""
    n_samples = len(y)
    oof_proba = np.zeros((n_samples, 3), dtype=np.float64)
    oof_pred = np.zeros(n_samples, dtype=np.int64)
    fold_acc: list[float] = []
    fold_macro_f1: list[float] = []

    for train_idx, test_idx in splits:
        model = clone(estimator)
        model.fit(X[train_idx], y[train_idx])
        probs = model.predict_proba(X[test_idx])
        preds = np.argmax(probs, axis=1)

        oof_proba[test_idx] = probs
        oof_pred[test_idx] = preds
        fold_acc.append(float(accuracy_score(y[test_idx], preds)))
        fold_macro_f1.append(float(f1_score(y[test_idx], preds, average="macro", zero_division=0)))

    acc = float(accuracy_score(y, oof_pred))
    macro_f1 = float(f1_score(y, oof_pred, average="macro", zero_division=0))
    weighted_f1 = float(f1_score(y, oof_pred, average="weighted", zero_division=0))
    ll = float(log_loss(y, np.clip(oof_proba, 1e-15, 1.0), labels=[0, 1, 2]))
    cm = confusion_matrix(y, oof_pred, labels=[0, 1, 2]).tolist()

    prec, rec, f1_cls, sup = precision_recall_fscore_support(
        y, oof_pred, labels=[0, 1, 2], average=None, zero_division=0
    )
    per_class = [
        {
            "class_id": cls_id,
            "label": CLASS_LABELS[cls_id],
            "precision": round(float(prec[cls_id]), 4),
            "recall": round(float(rec[cls_id]), 4),
            "f1": round(float(f1_cls[cls_id]), 4),
            "support": int(sup[cls_id]),
        }
        for cls_id in [0, 1, 2]
    ]

    summary = {
        "accuracy": round(acc, 4),
        "accuracy_std": round(float(np.std(fold_acc)), 4),
        "macro_f1": round(macro_f1, 4),
        "macro_f1_std": round(float(np.std(fold_macro_f1)), 4),
        "weighted_f1": round(weighted_f1, 4),
        "log_loss": round(ll, 4),
        "fold_accuracies": [round(v, 4) for v in fold_acc],
        "confusion_matrix": cm,
        "per_class": per_class,
    }
    return summary, oof_pred, oof_proba


def compute_oof_permutation_importance(
    estimator: Any,
    X: np.ndarray,
    y: np.ndarray,
    feature_names: list[str],
    splits: list[tuple[np.ndarray, np.ndarray]],
    random_state: int = 42,
) -> list[dict[str, Any]]:
    """Compute held-out permutation feature importance aggregated across CV folds."""
    fold_importances: list[np.ndarray] = []
    for fold_idx, (train_idx, test_idx) in enumerate(splits):
        model = clone(estimator)
        model.fit(X[train_idx], y[train_idx])
        perm = permutation_importance(
            model,
            X[test_idx],
            y[test_idx],
            n_repeats=15,
            scoring="f1_macro",
            random_state=random_state + fold_idx,
        )
        fold_importances.append(perm.importances_mean)

    stacked = np.vstack(fold_importances)
    means = stacked.mean(axis=0)
    stds = stacked.std(axis=0)
    pos_sum = float(np.maximum(means, 0.0).sum()) or 1.0

    results = []
    for idx, feat in enumerate(feature_names):
        meta = FEATURE_METADATA[feat]
        results.append(
            {
                "feature": feat,
                "label": meta["label"],
                "short_label": meta["short_label"],
                "mean_drop_f1": round(float(means[idx]), 4),
                "std_drop_f1": round(float(stds[idx]), 4),
                "normalized_pct": round(float(max(0.0, means[idx]) / pos_sum * 100.0), 2),
            }
        )

    results.sort(key=lambda r: r["mean_drop_f1"], reverse=True)
    return results


def compute_calibration_summary(
    y: np.ndarray, oof_proba: np.ndarray, n_bins: int = 6
) -> dict[str, Any]:
    """Compute one-vs-rest reliability curves and Brier scores from OOF probabilities."""
    per_class_curves: list[dict[str, Any]] = []
    brier_scores: list[float] = []

    for cls_id in [0, 1, 2]:
        y_bin = (y == cls_id).astype(int)
        probs_cls = oof_proba[:, cls_id]
        brier = float(brier_score_loss(y_bin, probs_cls))
        brier_scores.append(brier)
        frac_pos, mean_pred = calibration_curve(
            y_bin, probs_cls, n_bins=n_bins, strategy="quantile"
        )
        per_class_curves.append(
            {
                "class_id": cls_id,
                "label": CLASS_LABELS[cls_id],
                "brier_score": round(brier, 4),
                "bins": [
                    {
                        "mean_predicted": round(float(mp), 4),
                        "fraction_positive": round(float(fp), 4),
                    }
                    for mp, fp in zip(mean_pred, frac_pos, strict=True)
                ],
            }
        )

    return {
        "mean_brier_score": round(float(np.mean(brier_scores)), 4),
        "classes": per_class_curves,
    }


def compute_feature_stats(
    df: pd.DataFrame, feature_names: list[str]
) -> dict[str, dict[str, float]]:
    """Compute real data distribution bounds and medians for UI sliders and comparisons."""
    stats: dict[str, dict[str, float]] = {}
    for feat in feature_names:
        vals = df[feat].to_numpy(dtype=np.float64)
        stats[feat] = {
            "min": round(float(np.min(vals)), 4),
            "p05": round(float(np.percentile(vals, 5)), 4),
            "median": round(float(np.median(vals)), 4),
            "mean": round(float(np.mean(vals)), 4),
            "p95": round(float(np.percentile(vals, 95)), 4),
            "max": round(float(np.max(vals)), 4),
        }
    return stats


def run_benchmark_and_train(df: pd.DataFrame, random_state: int = 42) -> dict[str, Any]:
    """Run full Spatial vs Stratified CV benchmark across models and feature sets."""
    y = df["label_reko"].to_numpy(dtype=np.int64)
    groups = df["kab_kota"].to_numpy()

    stratified_splitter = StratifiedKFold(n_splits=5, shuffle=True, random_state=random_state)
    spatial_splitter = GroupKFold(n_splits=5)

    stratified_splits = list(stratified_splitter.split(df, y))
    spatial_splits = list(spatial_splitter.split(df, y, groups=groups))

    feature_sets = {
        "baseline_5": {
            "label": "Baseline (5 Spatial Features)",
            "features": BASELINE_FEATURES,
        },
        "enriched_7": {
            "label": "Enriched (+2 Transit Features)",
            "features": ENRICHED_FEATURES,
        },
    }

    candidates = build_candidate_models(random_state=random_state)
    benchmark_rows: list[dict[str, Any]] = []
    detailed_results: dict[str, Any] = {}
    oof_store: dict[str, tuple[np.ndarray, np.ndarray]] = {}

    for fs_key, fs_cfg in feature_sets.items():
        X = df[fs_cfg["features"]].to_numpy(dtype=np.float64)
        for model_key, model_cfg in candidates.items():
            for cv_key, splits in [
                ("spatial_cv", spatial_splits),
                ("stratified_cv", stratified_splits),
            ]:
                summary, oof_pred, oof_proba = _evaluate_cv(model_cfg["estimator"], X, y, splits)
                run_id = f"{fs_key}__{model_key}__{cv_key}"
                detailed_results[run_id] = summary
                oof_store[run_id] = (oof_pred, oof_proba)
                benchmark_rows.append(
                    {
                        "id": run_id,
                        "feature_set": fs_key,
                        "feature_set_label": fs_cfg["label"],
                        "n_features": len(fs_cfg["features"]),
                        "model": model_key,
                        "model_label": model_cfg["label"],
                        "cv_scheme": cv_key,
                        "accuracy": summary["accuracy"],
                        "accuracy_std": summary["accuracy_std"],
                        "macro_f1": summary["macro_f1"],
                        "macro_f1_std": summary["macro_f1_std"],
                        "weighted_f1": summary["weighted_f1"],
                        "log_loss": summary["log_loss"],
                    }
                )

    # Primary client-side serving model: Random Forest on the 5-feature baseline set,
    # which outperforms the +transit set under Spatial GroupKFold (less geographic shift).
    serving_feature_set = "baseline_5"
    serving_features = BASELINE_FEATURES
    X_serving = df[serving_features].to_numpy(dtype=np.float64)
    serving_rf = clone(candidates["random_forest"]["estimator"])
    serving_rf.fit(X_serving, y)

    # Honest out-of-fold predictions for map display (from Spatial CV to prevent leakage)
    oof_spatial_pred, oof_spatial_proba = oof_store[
        f"{serving_feature_set}__random_forest__spatial_cv"
    ]
    oof_strat_pred, oof_strat_proba = oof_store[
        f"{serving_feature_set}__random_forest__stratified_cv"
    ]

    perm_importance = {
        "baseline_5_spatial": compute_oof_permutation_importance(
            candidates["random_forest"]["estimator"],
            df[BASELINE_FEATURES].to_numpy(dtype=np.float64),
            y,
            BASELINE_FEATURES,
            spatial_splits,
            random_state=random_state,
        ),
        "baseline_5_stratified": compute_oof_permutation_importance(
            candidates["random_forest"]["estimator"],
            df[BASELINE_FEATURES].to_numpy(dtype=np.float64),
            y,
            BASELINE_FEATURES,
            stratified_splits,
            random_state=random_state,
        ),
        "enriched_7_spatial": compute_oof_permutation_importance(
            candidates["random_forest"]["estimator"],
            df[ENRICHED_FEATURES].to_numpy(dtype=np.float64),
            y,
            ENRICHED_FEATURES,
            spatial_splits,
            random_state=random_state,
        ),
        "enriched_7_stratified": compute_oof_permutation_importance(
            candidates["random_forest"]["estimator"],
            df[ENRICHED_FEATURES].to_numpy(dtype=np.float64),
            y,
            ENRICHED_FEATURES,
            stratified_splits,
            random_state=random_state,
        ),
    }

    calibration = {
        "spatial_cv": compute_calibration_summary(y, oof_spatial_proba),
        "stratified_cv": compute_calibration_summary(y, oof_strat_proba),
    }

    evaluation_payload = {
        "dataset_summary": {
            "n_subdistricts": int(len(df)),
            "n_municipalities": int(df["kab_kota"].nunique()),
            "municipalities": sorted(df["kab_kota"].unique().tolist()),
            "class_distribution": {
                str(cls_id): int(np.sum(y == cls_id)) for cls_id in [0, 1, 2]
            },
        },
        "serving_model": {
            "model": "random_forest",
            "model_label": "Random Forest (100 trees, max_depth=7)",
            "feature_set": serving_feature_set,
            "features": serving_features,
            "spatial_cv_run_id": f"{serving_feature_set}__random_forest__spatial_cv",
            "stratified_cv_run_id": f"{serving_feature_set}__random_forest__stratified_cv",
        },
        "benchmarks": benchmark_rows,
        "details": detailed_results,
        "permutation_importance": perm_importance,
        "calibration": calibration,
        "feature_stats": compute_feature_stats(df, ENRICHED_FEATURES),
    }

    return {
        "serving_rf": serving_rf,
        "serving_features": serving_features,
        "oof_spatial_pred": oof_spatial_pred,
        "oof_spatial_proba": oof_spatial_proba,
        "oof_strat_pred": oof_strat_pred,
        "oof_strat_proba": oof_strat_proba,
        "full_pred": serving_rf.predict(X_serving),
        "evaluation": evaluation_payload,
    }
