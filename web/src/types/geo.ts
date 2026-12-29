export type WorkspaceMode =
  | 'transit'
  | 'suitability'
  | 'simulator'
  | 'transit-gap'
  | 'evaluation';

export type SuitabilityDisplayLayer = 'oof_pred' | 'label_reko' | 'oof_confidence';

export interface CampusProperties {
  id: string;
  name: string;
  status: 'PTN' | 'PTS' | string;
  status_label: string;
  accreditation: 'Unggul' | 'Baik Sekali' | 'Baik' | string;
  accreditation_label: string;
  students: number;
  category: 'Transit-Oriented' | 'Transit-Isolated';
  dist_rail_m: number;
  dist_brt_m: number;
  nearest_rail_name: string;
  nearest_rail_mode: string;
  nearest_rail_lon: number;
  nearest_rail_lat: number;
  nearest_brt_name: string;
  nearest_brt_lon: number;
  nearest_brt_lat: number;
  lon: number;
  lat: number;
  transit_deficit_m: number;
  gap_score: number;
  gap_rank: number | null;
}

export interface SubdistrictProperties {
  kode_kec: string;
  kecamatan: string;
  kab_kota: string;
  provinsi: string;
  dist_ind_m: number;
  camp_count: number;
  camp_dens: number;
  toll_length_m: number;
  toll_density: number;
  sma_grad: number;
  area_km2: number;
  dist_rail_m: number;
  dist_brt_m: number;
  label_reko: 0 | 1 | 2;
  oof_pred: 0 | 1 | 2;
  oof_prob_0: number;
  oof_prob_1: number;
  oof_prob_2: number;
  oof_confidence: number;
  full_pred: 0 | 1 | 2;
  centroid_lon: number;
  centroid_lat: number;
}

export interface StationProperties {
  name: string;
  mode: 'KRL' | 'MRT' | 'LRT' | string;
  lon: number;
  lat: number;
}

export interface TransJakartaProperties {
  name: string;
  operator: string;
  lon: number;
  lat: number;
}

export interface IndustrialProperties {
  id: string;
  name: string;
  operator: string;
  kab_kota: string;
  area_ha: string;
}

export interface TollRoadProperties {
  name: string;
  status: string;
  concession: string;
}

export interface GeoFeature<P, G = GeoJSON.Geometry> {
  type: 'Feature';
  properties: P;
  geometry: G;
}

export interface GeoCollection<P, G = GeoJSON.Geometry> {
  type: 'FeatureCollection';
  features: GeoFeature<P, G>[];
}

export interface FeatureStats {
  min: number;
  p05: number;
  median: number;
  mean: number;
  p95: number;
  max: number;
}

export interface ModelFeatureMeta {
  name: string;
  label: string;
  short_label: string;
  unit: string;
  description: string;
  step: number;
  decimals: number;
  stats: FeatureStats;
}

export interface ModelClassMeta {
  id: number;
  label: string;
  color: string;
}

export interface ExportedTree {
  f: number[];
  t: number[];
  l: number[];
  r: number[];
  v: number[][];
}

export interface ModelArtifact {
  schema_version: string;
  model_type: 'random_forest_classifier';
  n_estimators: number;
  n_classes: number;
  feature_names: string[];
  features: ModelFeatureMeta[];
  classes: ModelClassMeta[];
  trees: ExportedTree[];
}

export interface BenchmarkRow {
  id: string;
  feature_set: string;
  feature_set_label: string;
  n_features: number;
  model: string;
  model_label: string;
  cv_scheme: 'spatial_cv' | 'stratified_cv';
  accuracy: number;
  accuracy_std: number;
  macro_f1: number;
  macro_f1_std: number;
  weighted_f1: number;
  log_loss: number;
}

export interface PerClassMetric {
  class_id: number;
  label: string;
  precision: number;
  recall: number;
  f1: number;
  support: number;
}

export interface RunDetail {
  accuracy: number;
  accuracy_std: number;
  macro_f1: number;
  macro_f1_std: number;
  weighted_f1: number;
  log_loss: number;
  fold_accuracies: number[];
  confusion_matrix: number[][];
  per_class: PerClassMetric[];
}

export interface PermutationImportanceItem {
  feature: string;
  label: string;
  short_label: string;
  mean_drop_f1: number;
  std_drop_f1: number;
  normalized_pct: number;
}

export interface CalibrationClass {
  class_id: number;
  label: string;
  brier_score: number;
  bins: { mean_predicted: number; fraction_positive: number }[];
}

export interface EvaluationMetrics {
  dataset_summary: {
    n_subdistricts: number;
    n_municipalities: number;
    municipalities: string[];
    class_distribution: Record<string, number>;
  };
  serving_model: {
    model: string;
    model_label: string;
    feature_set: string;
    features: string[];
    spatial_cv_run_id: string;
    stratified_cv_run_id: string;
  };
  benchmarks: BenchmarkRow[];
  details: Record<string, RunDetail>;
  permutation_importance: Record<string, PermutationImportanceItem[]>;
  calibration: {
    spatial_cv: {
      mean_brier_score: number;
      classes: CalibrationClass[];
    };
    stratified_cv: {
      mean_brier_score: number;
      classes: CalibrationClass[];
    };
  };
  feature_stats: Record<string, FeatureStats>;
}

export type SelectedEntity =
  | { kind: 'campus'; data: CampusProperties }
  | { kind: 'subdistrict'; data: SubdistrictProperties }
  | null;
