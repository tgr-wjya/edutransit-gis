"""CLI entrypoint for building all GeoJSON layers, ML artifacts, and evaluation reports."""

from __future__ import annotations

from pathlib import Path

from .config import (
    DATA_PROCESSED_DIR,
    DATA_RAW_DIR,
    PIPELINE_PARITY_FIXTURE_PATH,
    WEB_DATA_DIR,
    WEB_PARITY_FIXTURE_PATH,
)
from .export_tree import build_parity_fixtures, export_random_forest
from .modeling import run_benchmark_and_train
from .spatial import (
    enrich_campuses,
    export_campuses_geojson,
    export_industrial_geojson,
    export_points_geojson,
    export_subdistricts_geojson,
    export_toll_roads_geojson,
    extract_subdistrict_features,
    load_canonical_layers,
    write_json,
)


def run_pipeline(
    raw_dir: Path = DATA_RAW_DIR,
    processed_dir: Path = DATA_PROCESSED_DIR,
    web_data_dir: Path = WEB_DATA_DIR,
) -> dict[str, float]:
    """Execute end-to-end spatial feature extraction, ML benchmarking, and artifact export."""
    print("Loading canonical shapefiles from", raw_dir)
    layers = load_canonical_layers(raw_dir)

    print("Extracting UTM48S spatial features for sub-districts...")
    df_sub, geoms_utm = extract_subdistrict_features(layers)
    print(f"  Extracted {len(df_sub)} sub-districts across {df_sub['kab_kota'].nunique()} regions")

    print("Enriching campus accessibility, nearest transit spiders, and Transit Gap scores...")
    campuses = enrich_campuses(layers)
    n_isolated = sum(1 for c in campuses if c["category"] == "Transit-Isolated")
    print(f"  Processed {len(campuses)} campuses ({n_isolated} Transit-Isolated)")

    print("Running Spatial GroupKFold vs Stratified K-Fold benchmarks...")
    ml_out = run_benchmark_and_train(df_sub)
    df_sub["oof_pred"] = ml_out["oof_spatial_pred"]
    df_sub["oof_prob_0"] = ml_out["oof_spatial_proba"][:, 0]
    df_sub["oof_prob_1"] = ml_out["oof_spatial_proba"][:, 1]
    df_sub["oof_prob_2"] = ml_out["oof_spatial_proba"][:, 2]
    df_sub["oof_confidence"] = ml_out["oof_spatial_proba"].max(axis=1)
    df_sub["full_pred"] = ml_out["full_pred"]

    processed_dir.mkdir(parents=True, exist_ok=True)
    csv_out = processed_dir / "subdistrict_features_oof.csv"
    df_sub.to_csv(csv_out, index=False)

    print("Exporting client-side Random Forest JSON artifact and parity fixtures...")
    serving_features = ml_out["serving_features"]
    artifact = export_random_forest(
        clf=ml_out["serving_rf"],
        feature_names=serving_features,
        feature_stats=ml_out["evaluation"]["feature_stats"],
    )
    X_serving = df_sub[serving_features].to_numpy(dtype=float)
    parity_fixtures = build_parity_fixtures(
        artifact=artifact,
        clf=ml_out["serving_rf"],
        X=X_serving,
        kode_kec_list=df_sub["kode_kec"].tolist(),
    )

    sizes_mb: dict[str, float] = {}
    sizes_mb["subdistricts.geojson"] = export_subdistricts_geojson(
        df_sub, geoms_utm, web_data_dir / "subdistricts.geojson"
    )
    sizes_mb["campuses.geojson"] = export_campuses_geojson(
        campuses, web_data_dir / "campuses.geojson"
    )
    sizes_mb["stations.geojson"] = export_points_geojson(
        layers["stations_wgs"],
        lambda rec, lon, lat: {
            "name": str(rec.get("name", "Station")).strip(),
            "mode": str(rec.get("mode", "KRL")).strip(),
            "lon": lon,
            "lat": lat,
        },
        web_data_dir / "stations.geojson",
    )
    sizes_mb["transjakarta.geojson"] = export_points_geojson(
        layers["transjakarta_wgs"],
        lambda rec, lon, lat: {
            "name": str(rec.get("name", "BRT Stop")).strip(),
            "operator": str(rec.get("operator", "TransJakarta")).strip(),
            "lon": lon,
            "lat": lat,
        },
        web_data_dir / "transjakarta.geojson",
    )
    sizes_mb["industrial_zones.geojson"] = export_industrial_geojson(
        layers["industrial_wgs"], web_data_dir / "industrial_zones.geojson"
    )
    sizes_mb["toll_roads.geojson"] = export_toll_roads_geojson(
        layers["toll_wgs"], web_data_dir / "toll_roads.geojson"
    )
    sizes_mb["model_artifact.json"] = write_json(web_data_dir / "model_artifact.json", artifact)
    sizes_mb["evaluation_metrics.json"] = write_json(
        web_data_dir / "evaluation_metrics.json", ml_out["evaluation"]
    )

    write_json(PIPELINE_PARITY_FIXTURE_PATH, parity_fixtures)
    write_json(WEB_PARITY_FIXTURE_PATH, parity_fixtures)

    print("Export complete:")
    for name, mb in sizes_mb.items():
        print(f"  {name:28s}: {mb:.3f} MB")
    print(f"  Max sklearn parity diff     : {parity_fixtures['max_sklearn_diff']:.2e}")
    return sizes_mb


def main() -> None:
    run_pipeline()


if __name__ == "__main__":
    main()
