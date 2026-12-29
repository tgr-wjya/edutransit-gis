"""Configuration constants, file paths, CRS definitions, and feature metadata."""

from pathlib import Path

PIPELINE_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = PIPELINE_DIR.parent
DATA_RAW_DIR = ROOT_DIR / "data" / "raw"
DATA_PROCESSED_DIR = ROOT_DIR / "data" / "processed"
WEB_DATA_DIR = ROOT_DIR / "web" / "public" / "data"
WEB_PARITY_FIXTURE_PATH = ROOT_DIR / "web" / "src" / "ml" / "__tests__" / "parity_fixtures.json"
PIPELINE_PARITY_FIXTURE_PATH = PIPELINE_DIR / "tests" / "parity_fixtures.json"

WGS84_CRS = "EPSG:4326"
UTM48S_CRS = "EPSG:32748"

RAIL_BUFFER_M = 1000.0
BRT_BUFFER_M = 500.0

BASELINE_FEATURES = [
    "dist_ind_m",
    "camp_dens",
    "toll_density",
    "sma_grad",
    "area_km2",
]

ENRICHED_FEATURES = [
    "dist_ind_m",
    "camp_dens",
    "toll_density",
    "sma_grad",
    "area_km2",
    "dist_rail_m",
    "dist_brt_m",
]

CLASS_LABELS = {
    0: "Not Recommended",
    1: "Moderately Recommended",
    2: "Highly Recommended",
}

CLASS_COLORS = {
    0: "#EF4444",
    1: "#F59E0B",
    2: "#10B981",
}

FEATURE_METADATA = {
    "sma_grad": {
        "label": "High School Graduates",
        "short_label": "HS Graduates",
        "unit": "students/yr",
        "description": (
            "Annual senior high school graduate cohort representing local enrollment demand."
        ),
        "step": 50,
        "decimals": 0,
    },
    "dist_ind_m": {
        "label": "Distance to Industrial Zone",
        "short_label": "Industrial Dist.",
        "unit": "m",
        "description": (
            "Euclidean UTM48S distance from sub-district centroid to nearest industrial estate."
        ),
        "step": 100,
        "decimals": 0,
    },
    "toll_density": {
        "label": "Toll Road Density",
        "short_label": "Toll Density",
        "unit": "m/km2",
        "description": "Meters of toll road corridor inside the sub-district per square kilometer.",
        "step": 10,
        "decimals": 1,
    },
    "area_km2": {
        "label": "Sub-district Land Area",
        "short_label": "Land Area",
        "unit": "km2",
        "description": "Total administrative land area of the sub-district in square kilometers.",
        "step": 1,
        "decimals": 2,
    },
    "camp_dens": {
        "label": "Existing Campus Density",
        "short_label": "Campus Density",
        "unit": "campuses/km2",
        "description": "Count of existing higher-education institutions per square kilometer.",
        "step": 0.02,
        "decimals": 3,
    },
    "dist_rail_m": {
        "label": "Distance to Nearest Rail Hub",
        "short_label": "Rail Dist.",
        "unit": "m",
        "description": (
            "UTM48S distance from sub-district centroid to nearest KRL, MRT, or LRT station."
        ),
        "step": 100,
        "decimals": 0,
    },
    "dist_brt_m": {
        "label": "Distance to Nearest TransJakarta Stop",
        "short_label": "BRT Dist.",
        "unit": "m",
        "description": (
            "UTM48S distance from sub-district centroid to nearest TransJakarta BRT stop."
        ),
        "step": 100,
        "decimals": 0,
    },
}

ACCREDITATION_LABELS = {
    "Unggul": "Unggul (Excellent)",
    "Baik Sekali": "Baik Sekali (Very Good)",
    "Baik": "Baik (Good)",
}

STATUS_LABELS = {
    "PTN": "PTN (Public)",
    "PTS": "PTS (Private)",
}
