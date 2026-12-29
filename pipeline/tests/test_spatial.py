"""Tests for CRS reprojection, spatial feature extraction, and GeoJSON exports."""

from __future__ import annotations

import json

from shapely.geometry import Point

from edutransit_pipeline.config import DATA_RAW_DIR, WEB_DATA_DIR
from edutransit_pipeline.spatial import (
    enrich_campuses,
    extract_subdistrict_features,
    load_canonical_layers,
    round_coords,
    utm_to_wgs,
    wgs_to_utm,
)


def test_wgs_utm_roundtrip():
    monas = Point(106.8272, -6.1754)
    utm = wgs_to_utm(monas)
    assert 698_000 < utm.x < 708_000
    assert 9_312_000 < utm.y < 9_322_000
    back = utm_to_wgs(utm)
    assert abs(back.x - monas.x) < 1e-6
    assert abs(back.y - monas.y) < 1e-6


def test_round_coords_nested():
    raw = [[[106.1234567, -6.9876543], [107.000001, -6.111119]]]
    rounded = round_coords(raw, decimals=5)
    assert rounded == [[[106.12346, -6.98765], [107.0, -6.11112]]]


def test_extract_features_and_campus_enrichment():
    layers = load_canonical_layers(DATA_RAW_DIR)
    df, geoms = extract_subdistrict_features(layers)
    assert len(df) == 299
    assert len(geoms) == 299
    assert (df["area_km2"] > 0).all()
    assert (df["dist_ind_m"] >= 0).all()
    assert (df["dist_rail_m"] >= 0).all()
    assert (df["dist_brt_m"] >= 0).all()
    assert (df["toll_density"] >= 0).all()
    assert df["toll_density"].max() > 100.0  # meters per km2 scale

    campuses = enrich_campuses(layers)
    assert len(campuses) == 266
    isolated = [c for c in campuses if c["category"] == "Transit-Isolated"]
    oriented = [c for c in campuses if c["category"] == "Transit-Oriented"]
    assert len(isolated) > 100
    assert len(oriented) > 100
    ranks = sorted(c["gap_rank"] for c in isolated)
    assert ranks == list(range(1, len(isolated) + 1))
    assert all(0.0 <= c["gap_score"] <= 100.0 for c in isolated)
    assert all(c["gap_rank"] is None for c in oriented)


def test_exported_web_geojsons_valid_and_compact():
    sub_path = WEB_DATA_DIR / "subdistricts.geojson"
    assert sub_path.exists()
    assert sub_path.stat().st_size < 1.2 * 1024 * 1024

    with open(sub_path, encoding="utf-8") as f:
        sub = json.load(f)
    assert sub["type"] == "FeatureCollection"
    assert len(sub["features"]) == 299
    props = sub["features"][0]["properties"]
    for key in [
        "kode_kec",
        "kecamatan",
        "kab_kota",
        "dist_ind_m",
        "camp_dens",
        "toll_density",
        "sma_grad",
        "area_km2",
        "dist_rail_m",
        "dist_brt_m",
        "label_reko",
        "oof_pred",
        "oof_confidence",
    ]:
        assert key in props

    for name in [
        "campuses.geojson",
        "stations.geojson",
        "transjakarta.geojson",
        "industrial_zones.geojson",
        "toll_roads.geojson",
    ]:
        path = WEB_DATA_DIR / name
        assert path.exists(), f"Missing {name}"
        with open(path, encoding="utf-8") as f:
            payload = json.load(f)
        assert payload["type"] == "FeatureCollection"
        assert len(payload["features"]) > 0
