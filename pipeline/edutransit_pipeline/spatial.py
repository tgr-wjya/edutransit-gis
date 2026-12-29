"""Spatial I/O, CRS reprojection, metric feature engineering, and GeoJSON optimization."""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import shapefile
from pyproj import Transformer
from shapely import transform as shapely_transform
from shapely.geometry import Point, mapping, shape
from shapely.geometry.base import BaseGeometry

from .config import (
    ACCREDITATION_LABELS,
    BRT_BUFFER_M,
    RAIL_BUFFER_M,
    STATUS_LABELS,
    UTM48S_CRS,
    WGS84_CRS,
)

_TO_UTM = Transformer.from_crs(WGS84_CRS, UTM48S_CRS, always_xy=True)
_TO_WGS = Transformer.from_crs(UTM48S_CRS, WGS84_CRS, always_xy=True)


def _reproject_coords(coords: np.ndarray, transformer: Transformer) -> np.ndarray:
    xs, ys = transformer.transform(coords[:, 0], coords[:, 1])
    return np.column_stack((xs, ys))


def wgs_to_utm(geom: BaseGeometry) -> BaseGeometry:
    """Reproject a Shapely geometry from WGS84 (EPSG:4326) to UTM Zone 48S (EPSG:32748)."""
    return shapely_transform(geom, lambda c: _reproject_coords(c, _TO_UTM))


def utm_to_wgs(geom: BaseGeometry) -> BaseGeometry:
    """Reproject a Shapely geometry from UTM Zone 48S (EPSG:32748) to WGS84 (EPSG:4326)."""
    return shapely_transform(geom, lambda c: _reproject_coords(c, _TO_WGS))


def round_coords(coords: Any, decimals: int = 5) -> Any:
    """Recursively round GeoJSON coordinate arrays to fixed decimal precision."""
    if isinstance(coords, (list, tuple)):
        if len(coords) >= 2 and isinstance(coords[0], (int, float)):
            return [round(float(coords[0]), decimals), round(float(coords[1]), decimals)]
        return [round_coords(c, decimals=decimals) for c in coords]
    return coords


def read_shapefile(path: Path) -> list[tuple[BaseGeometry, dict[str, Any]]]:
    """Read a shapefile into a list of (shapely_geometry, record_dict) tuples."""
    sf = shapefile.Reader(str(path))
    field_names = [f[0] for f in sf.fields[1:]]
    records: list[tuple[BaseGeometry, dict[str, Any]]] = []
    for sr in sf.shapeRecords():
        geom = shape(sr.shape.__geo_interface__)
        if geom.is_empty:
            continue
        if not geom.is_valid:
            geom = geom.buffer(0)
        rec = dict(zip(field_names, sr.record, strict=False))
        records.append((geom, rec))
    return records


def _nearest_point_index(
    origin: Point, targets: list[Point]
) -> tuple[int, float]:
    """Return (index, euclidean_distance_m) of the nearest point in targets."""
    best_idx = 0
    best_dist = float("inf")
    ox, oy = origin.x, origin.y
    for idx, pt in enumerate(targets):
        dx = ox - pt.x
        dy = oy - pt.y
        dist = math.hypot(dx, dy)
        if dist < best_dist:
            best_dist = dist
            best_idx = idx
    return best_idx, best_dist


def load_canonical_layers(raw_dir: Path) -> dict[str, Any]:
    """Load all 6 canonical shapefiles and prepare UTM48S + WGS84 representations."""
    subdistricts_utm = read_shapefile(raw_dir / "subdistricts.shp")
    campuses_wgs = read_shapefile(raw_dir / "campuses.shp")
    stations_wgs = read_shapefile(raw_dir / "stations.shp")
    transjakarta_wgs = read_shapefile(raw_dir / "transjakarta.shp")
    industrial_wgs = read_shapefile(raw_dir / "industrial_zones.shp")
    toll_wgs = read_shapefile(raw_dir / "toll_roads.shp")

    return {
        "subdistricts_utm": subdistricts_utm,
        "campuses_wgs": campuses_wgs,
        "campuses_utm": [(wgs_to_utm(g), r) for g, r in campuses_wgs],
        "stations_wgs": stations_wgs,
        "stations_utm": [(wgs_to_utm(g), r) for g, r in stations_wgs],
        "transjakarta_wgs": transjakarta_wgs,
        "transjakarta_utm": [(wgs_to_utm(g), r) for g, r in transjakarta_wgs],
        "industrial_wgs": industrial_wgs,
        "industrial_utm": [(wgs_to_utm(g), r) for g, r in industrial_wgs],
        "toll_wgs": toll_wgs,
        "toll_utm": [(wgs_to_utm(g), r) for g, r in toll_wgs],
    }


def extract_subdistrict_features(layers: dict[str, Any]) -> tuple[pd.DataFrame, list[BaseGeometry]]:
    """Compute metric spatial features per sub-district in UTM Zone 48S."""
    campus_pts_utm = [g for g, _ in layers["campuses_utm"]]
    station_pts_utm = [g for g, _ in layers["stations_utm"]]
    brt_pts_utm = [g for g, _ in layers["transjakarta_utm"]]
    ind_centroids_utm = [g.centroid for g, _ in layers["industrial_utm"]]
    toll_lines_utm = [g for g, _ in layers["toll_utm"]]

    rows: list[dict[str, Any]] = []
    geoms_utm: list[BaseGeometry] = []

    for geom_utm, rec in layers["subdistricts_utm"]:
        area_m2 = float(geom_utm.area)
        area_km2 = area_m2 / 1_000_000.0
        centroid_utm = geom_utm.centroid
        centroid_wgs = utm_to_wgs(centroid_utm)

        _, dist_ind_m = _nearest_point_index(centroid_utm, ind_centroids_utm)
        _, dist_rail_m = _nearest_point_index(centroid_utm, station_pts_utm)
        _, dist_brt_m = _nearest_point_index(centroid_utm, brt_pts_utm)

        campus_count = sum(1 for pt in campus_pts_utm if geom_utm.contains(pt))
        camp_dens = (campus_count / area_km2) if area_km2 > 0 else 0.0

        toll_length_m = sum(
            float(geom_utm.intersection(line).length)
            for line in toll_lines_utm
            if geom_utm.intersects(line)
        )
        # Canonical toll road density in meters per km2 (1000x more legible than m/m2).
        toll_density = (toll_length_m / area_km2) if area_km2 > 0 else 0.0

        sma_grad = int(round(float(rec.get("sma_grad") or 0)))
        label_reko = int(round(float(rec.get("Label_Reko") or 0)))

        rows.append(
            {
                "kode_kec": str(rec.get("KODE_KEC", "")).strip(),
                "kecamatan": str(rec.get("KECAMATAN", "")).strip(),
                "kab_kota": str(rec.get("KAB_KOTA", "")).strip(),
                "provinsi": str(rec.get("PROVINSI", "")).strip(),
                "dist_ind_m": round(dist_ind_m, 2),
                "camp_count": campus_count,
                "camp_dens": round(camp_dens, 5),
                "toll_length_m": round(toll_length_m, 2),
                "toll_density": round(toll_density, 2),
                "sma_grad": sma_grad,
                "area_km2": round(area_km2, 4),
                "dist_rail_m": round(dist_rail_m, 2),
                "dist_brt_m": round(dist_brt_m, 2),
                "label_reko": label_reko,
                "centroid_lon": round(float(centroid_wgs.x), 5),
                "centroid_lat": round(float(centroid_wgs.y), 5),
            }
        )
        geoms_utm.append(geom_utm)

    df = pd.DataFrame(rows)
    return df, geoms_utm


def enrich_campuses(layers: dict[str, Any]) -> list[dict[str, Any]]:
    """Compute nearest transit hubs, spider line targets, and Transit Gap priority scores."""
    stations_utm = [g for g, _ in layers["stations_utm"]]
    stations_wgs = layers["stations_wgs"]
    brt_utm = [g for g, _ in layers["transjakarta_utm"]]
    brt_wgs = layers["transjakarta_wgs"]

    enriched: list[dict[str, Any]] = []
    for (geom_wgs, rec), (geom_utm, _) in zip(
        layers["campuses_wgs"], layers["campuses_utm"], strict=True
    ):
        rail_idx, rail_dist = _nearest_point_index(geom_utm, stations_utm)
        brt_idx, brt_dist = _nearest_point_index(geom_utm, brt_utm)

        rail_geom_wgs, rail_rec = stations_wgs[rail_idx]
        brt_geom_wgs, brt_rec = brt_wgs[brt_idx]

        is_oriented = (rail_dist <= RAIL_BUFFER_M) or (brt_dist <= BRT_BUFFER_M)
        category = "Transit-Oriented" if is_oriented else "Transit-Isolated"

        status_code = str(rec.get("status", "PTS")).strip()
        akred_code = str(rec.get("akreditasi", "Baik")).strip()
        students = int(round(float(rec.get("mahasiswa") or 0)))

        rail_excess = max(0.0, rail_dist - RAIL_BUFFER_M)
        brt_excess = max(0.0, brt_dist - BRT_BUFFER_M)
        effective_deficit_m = min(rail_excess, brt_excess * 2.0)

        enriched.append(
            {
                "id": str(rec.get("osm_id") or f"campus-{len(enriched) + 1}").strip(),
                "name": str(rec.get("name", "Unknown Campus")).strip(),
                "status": status_code,
                "status_label": STATUS_LABELS.get(status_code, status_code),
                "accreditation": akred_code,
                "accreditation_label": ACCREDITATION_LABELS.get(akred_code, akred_code),
                "students": students,
                "category": category,
                "dist_rail_m": round(rail_dist, 1),
                "dist_brt_m": round(brt_dist, 1),
                "nearest_rail_name": str(rail_rec.get("name", "Unknown Station")).strip(),
                "nearest_rail_mode": str(rail_rec.get("mode", "KRL")).strip(),
                "nearest_rail_lon": round(float(rail_geom_wgs.x), 5),
                "nearest_rail_lat": round(float(rail_geom_wgs.y), 5),
                "nearest_brt_name": str(brt_rec.get("name", "Unknown Stop")).strip(),
                "nearest_brt_lon": round(float(brt_geom_wgs.x), 5),
                "nearest_brt_lat": round(float(brt_geom_wgs.y), 5),
                "lon": round(float(geom_wgs.x), 5),
                "lat": round(float(geom_wgs.y), 5),
                "transit_deficit_m": round(effective_deficit_m, 1),
                "gap_score": 0.0,
                "gap_rank": None,
            }
        )

    isolated = [c for c in enriched if c["category"] == "Transit-Isolated"]
    if isolated:
        max_log_students = max(math.log1p(c["students"]) for c in isolated) or 1.0
        deficit_cap = float(np.percentile([c["transit_deficit_m"] for c in isolated], 95)) or 1.0
        for c in isolated:
            student_norm = math.log1p(c["students"]) / max_log_students
            deficit_norm = min(c["transit_deficit_m"], deficit_cap) / deficit_cap
            # Transparent 60% student impact + 40% transit deficit composite score (0-100).
            c["gap_score"] = round((0.60 * student_norm + 0.40 * deficit_norm) * 100.0, 1)

        isolated_sorted = sorted(
            isolated,
            key=lambda x: (x["gap_score"], x["students"]),
            reverse=True,
        )
        for rank, item in enumerate(isolated_sorted, start=1):
            item["gap_rank"] = rank

    return enriched


def write_json(path: Path, payload: Any) -> float:
    """Write compact UTF-8 JSON and return file size in MB."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, separators=(",", ":"), ensure_ascii=False)
    return path.stat().st_size / (1024 * 1024)


def export_subdistricts_geojson(
    df: pd.DataFrame,
    geoms_utm: list[BaseGeometry],
    output_path: Path,
    tolerance: float = 0.0004,
) -> float:
    """Reproject sub-districts to WGS84, simplify polygons, and export GeoJSON."""
    features: list[dict[str, Any]] = []
    for (_, row), geom_utm in zip(df.iterrows(), geoms_utm, strict=True):
        geom_wgs = utm_to_wgs(geom_utm)
        simplified = geom_wgs.simplify(tolerance=tolerance, preserve_topology=True)
        raw_geom = mapping(simplified)
        raw_geom["coordinates"] = round_coords(raw_geom["coordinates"], decimals=5)

        props = {
            "kode_kec": str(row["kode_kec"]),
            "kecamatan": str(row["kecamatan"]),
            "kab_kota": str(row["kab_kota"]),
            "provinsi": str(row["provinsi"]),
            "dist_ind_m": float(row["dist_ind_m"]),
            "camp_count": int(row["camp_count"]),
            "camp_dens": float(row["camp_dens"]),
            "toll_length_m": float(row["toll_length_m"]),
            "toll_density": float(row["toll_density"]),
            "sma_grad": int(row["sma_grad"]),
            "area_km2": float(row["area_km2"]),
            "dist_rail_m": float(row["dist_rail_m"]),
            "dist_brt_m": float(row["dist_brt_m"]),
            "label_reko": int(row["label_reko"]),
            "oof_pred": int(row["oof_pred"]),
            "oof_prob_0": round(float(row["oof_prob_0"]), 4),
            "oof_prob_1": round(float(row["oof_prob_1"]), 4),
            "oof_prob_2": round(float(row["oof_prob_2"]), 4),
            "oof_confidence": round(float(row["oof_confidence"]), 4),
            "full_pred": int(row["full_pred"]),
            "centroid_lon": float(row["centroid_lon"]),
            "centroid_lat": float(row["centroid_lat"]),
        }
        features.append({"type": "Feature", "properties": props, "geometry": raw_geom})

    return write_json(output_path, {"type": "FeatureCollection", "features": features})


def export_campuses_geojson(campuses: list[dict[str, Any]], output_path: Path) -> float:
    """Export enriched campus points as GeoJSON."""
    features = [
        {
            "type": "Feature",
            "properties": c,
            "geometry": {"type": "Point", "coordinates": [c["lon"], c["lat"]]},
        }
        for c in campuses
    ]
    return write_json(output_path, {"type": "FeatureCollection", "features": features})


def export_points_geojson(
    records: list[tuple[BaseGeometry, dict[str, Any]]],
    prop_builder: Any,
    output_path: Path,
) -> float:
    """Export a WGS84 point layer as compact GeoJSON."""
    features = []
    for geom, rec in records:
        lon, lat = round(float(geom.x), 5), round(float(geom.y), 5)
        features.append(
            {
                "type": "Feature",
                "properties": prop_builder(rec, lon, lat),
                "geometry": {"type": "Point", "coordinates": [lon, lat]},
            }
        )
    return write_json(output_path, {"type": "FeatureCollection", "features": features})


def export_industrial_geojson(
    records: list[tuple[BaseGeometry, dict[str, Any]]],
    output_path: Path,
    tolerance: float = 0.0003,
) -> float:
    """Export simplified WGS84 industrial estate polygons as GeoJSON."""
    features = []
    for geom, rec in records:
        simplified = geom.simplify(tolerance=tolerance, preserve_topology=True)
        raw_geom = mapping(simplified)
        raw_geom["coordinates"] = round_coords(raw_geom["coordinates"], decimals=5)
        features.append(
            {
                "type": "Feature",
                "properties": {
                    "id": str(rec.get("ID_KI", "")).strip(),
                    "name": str(rec.get("NAMOBJ", "Industrial Estate")).strip(),
                    "operator": str(rec.get("PENGELOLA", "")).strip(),
                    "kab_kota": str(rec.get("Kab_Kota", "")).strip(),
                    "area_ha": str(rec.get("Luas_IUKI", "")).strip(),
                },
                "geometry": raw_geom,
            }
        )
    return write_json(output_path, {"type": "FeatureCollection", "features": features})


def export_toll_roads_geojson(
    records: list[tuple[BaseGeometry, dict[str, Any]]],
    output_path: Path,
    tolerance: float = 0.0004,
) -> float:
    """Export simplified WGS84 toll road corridors as GeoJSON."""
    features = []
    for geom, rec in records:
        simplified = geom.simplify(tolerance=tolerance, preserve_topology=True)
        raw_geom = mapping(simplified)
        raw_geom["coordinates"] = round_coords(raw_geom["coordinates"], decimals=5)
        features.append(
            {
                "type": "Feature",
                "properties": {
                    "name": str(rec.get("nm_inf", "Toll Road")).strip(),
                    "status": str(rec.get("status", "")).strip(),
                    "concession": str(rec.get("konsesi", "")).strip(),
                },
                "geometry": raw_geom,
            }
        )
    return write_json(output_path, {"type": "FeatureCollection", "features": features})
