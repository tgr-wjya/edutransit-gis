import { useEffect, useState } from 'react';
import type {
  CampusProperties,
  EvaluationMetrics,
  GeoCollection,
  IndustrialProperties,
  ModelArtifact,
  StationProperties,
  SubdistrictProperties,
  TollRoadProperties,
  TransJakartaProperties,
} from '../types/geo';

export interface LoadedDatasets {
  subdistricts: GeoCollection<SubdistrictProperties>;
  campuses: GeoCollection<CampusProperties, GeoJSON.Point>;
  stations: GeoCollection<StationProperties, GeoJSON.Point>;
  transjakarta: GeoCollection<TransJakartaProperties, GeoJSON.Point>;
  industrialZones: GeoCollection<IndustrialProperties>;
  tollRoads: GeoCollection<TollRoadProperties>;
  modelArtifact: ModelArtifact;
  evaluationMetrics: EvaluationMetrics;
}

async function fetchJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url} (HTTP ${res.status})`);
  }
  return (await res.json()) as T;
}

export function useDatasets() {
  const [data, setData] = useState<LoadedDatasets | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    Promise.all([
      fetchJson<GeoCollection<SubdistrictProperties>>('/data/subdistricts.geojson', signal),
      fetchJson<GeoCollection<CampusProperties, GeoJSON.Point>>('/data/campuses.geojson', signal),
      fetchJson<GeoCollection<StationProperties, GeoJSON.Point>>('/data/stations.geojson', signal),
      fetchJson<GeoCollection<TransJakartaProperties, GeoJSON.Point>>(
        '/data/transjakarta.geojson',
        signal,
      ),
      fetchJson<GeoCollection<IndustrialProperties>>('/data/industrial_zones.geojson', signal),
      fetchJson<GeoCollection<TollRoadProperties>>('/data/toll_roads.geojson', signal),
      fetchJson<ModelArtifact>('/data/model_artifact.json', signal),
      fetchJson<EvaluationMetrics>('/data/evaluation_metrics.json', signal),
    ])
      .then(
        ([
          subdistricts,
          campuses,
          stations,
          transjakarta,
          industrialZones,
          tollRoads,
          modelArtifact,
          evaluationMetrics,
        ]) => {
          setData({
            subdistricts,
            campuses,
            stations,
            transjakarta,
            industrialZones,
            tollRoads,
            modelArtifact,
            evaluationMetrics,
          });
          setLoading(false);
        },
      )
      .catch((err: unknown) => {
        if (signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Unable to load spatial datasets.');
        setLoading(false);
      });

    return () => controller.abort();
  }, []);

  return { data, error, loading };
}
