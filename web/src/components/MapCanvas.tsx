import maplibregl from 'maplibre-gl';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ResolvedTheme } from '../hooks/useColorScheme';
import type { LoadedDatasets } from '../hooks/useDatasets';
import type {
  CampusProperties,
  SelectedEntity,
  SubdistrictProperties,
  WorkspaceMode,
} from '../types/geo';
import { createGeoCircleRing, formatMeters, getClassLabel } from '../utils/format';
import type { SuitabilityFilters, TransitFilters } from './FilterDock';

interface MapCanvasProps {
  datasets: LoadedDatasets;
  mode: WorkspaceMode;
  theme: ResolvedTheme;
  transitFilters: TransitFilters;
  suitabilityFilters: SuitabilityFilters;
  filteredCampuses: CampusProperties[];
  filteredSubdistricts: SubdistrictProperties[];
  selected: SelectedEntity;
  onSelect: (entity: SelectedEntity) => void;
  flyToTarget: { lon: number; lat: number; zoom: number; nonce: number } | null;
}

const DARK_STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
const LIGHT_STYLE = 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';

interface HoverTip {
  x: number;
  y: number;
  title: string;
  subtitle: string;
}

export function MapCanvas({
  datasets,
  mode,
  theme,
  transitFilters,
  suitabilityFilters,
  filteredCampuses,
  filteredSubdistricts,
  selected,
  onSelect,
  flyToTarget,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [styleReadyVersion, setStyleReadyVersion] = useState(0);
  const [hoverTip, setHoverTip] = useState<HoverTip | null>(null);

  const campusMap = useMemo(() => {
    const m = new Map<string, CampusProperties>();
    for (const f of datasets.campuses.features) {
      m.set(f.properties.id, f.properties);
    }
    return m;
  }, [datasets.campuses]);

  const subdistrictMap = useMemo(() => {
    const m = new Map<string, SubdistrictProperties>();
    for (const f of datasets.subdistricts.features) {
      m.set(f.properties.kode_kec, f.properties);
    }
    return m;
  }, [datasets.subdistricts]);

  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // Build filtered GeoJSON payloads
  const filteredCampusGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    const validIds = new Set(filteredCampuses.map((c) => c.id));
    return {
      type: 'FeatureCollection',
      features: datasets.campuses.features.filter((f) => validIds.has(f.properties.id)),
    };
  }, [datasets.campuses, filteredCampuses]);

  const filteredSubdistrictGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    const validCodes = new Set(filteredSubdistricts.map((s) => s.kode_kec));
    return {
      type: 'FeatureCollection',
      features: datasets.subdistricts.features.filter((f) => validCodes.has(f.properties.kode_kec)),
    };
  }, [datasets.subdistricts, filteredSubdistricts]);

  const transitBufferGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    const features: GeoJSON.Feature[] = [];
    for (const st of datasets.stations.features) {
      const [lon, lat] = st.geometry.coordinates;
      features.push({
        type: 'Feature',
        properties: { kind: 'rail' },
        geometry: {
          type: 'Polygon',
          coordinates: [createGeoCircleRing(lon, lat, 1000, 24)],
        },
      });
    }
    return { type: 'FeatureCollection', features };
  }, [datasets.stations]);

  const spiderGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    if (!selected || selected.kind !== 'campus') {
      return { type: 'FeatureCollection', features: [] };
    }
    const c = selected.data;
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { kind: 'rail', label: `${c.nearest_rail_name} (${formatMeters(c.dist_rail_m)})` },
          geometry: {
            type: 'LineString',
            coordinates: [
              [c.lon, c.lat],
              [c.nearest_rail_lon, c.nearest_rail_lat],
            ],
          },
        },
        {
          type: 'Feature',
          properties: { kind: 'brt', label: `${c.nearest_brt_name} (${formatMeters(c.dist_brt_m)})` },
          geometry: {
            type: 'LineString',
            coordinates: [
              [c.lon, c.lat],
              [c.nearest_brt_lon, c.nearest_brt_lat],
            ],
          },
        },
      ],
    };
  }, [selected]);

  // Initialize MapLibre instance once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: theme === 'dark' ? DARK_STYLE : LIGHT_STYLE,
      center: [106.84, -6.24],
      zoom: 10.2,
      minZoom: 8.5,
      maxZoom: 16.5,
      attributionControl: { compact: true },
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');

    const handleStyleLoad = () => {
      setStyleReadyVersion((v) => v + 1);
    };

    map.on('style.load', handleStyleLoad);
    mapRef.current = map;

    return () => {
      map.off('style.load', handleStyleLoad);
      map.remove();
      mapRef.current = null;
    };
    // Theme swaps are handled by the dedicated effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Swap Carto basemap style cleanly when theme toggles
  const prevThemeRef = useRef(theme);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || prevThemeRef.current === theme) return;
    prevThemeRef.current = theme;
    map.setStyle(theme === 'dark' ? DARK_STYLE : LIGHT_STYLE);
  }, [theme]);

  // Register sources, layers, and interaction handlers after every style.load
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleReadyVersion === 0) return;

    const addOrUpdateSource = (id: string, data: GeoJSON.FeatureCollection) => {
      const existing = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
      if (existing) {
        existing.setData(data);
      } else {
        map.addSource(id, { type: 'geojson', data });
      }
    };

    addOrUpdateSource('subdistricts', filteredSubdistrictGeoJson);
    addOrUpdateSource('subdistricts-all', datasets.subdistricts);
    addOrUpdateSource('industrial', datasets.industrialZones);
    addOrUpdateSource('tolls', datasets.tollRoads);
    addOrUpdateSource('buffers', transitBufferGeoJson);
    addOrUpdateSource('transjakarta', datasets.transjakarta);
    addOrUpdateSource('stations', datasets.stations);
    addOrUpdateSource('campuses', filteredCampusGeoJson);
    addOrUpdateSource('spider', spiderGeoJson);

    if (!map.getLayer('subdistricts-fill')) {
      map.addLayer({
        id: 'subdistricts-fill',
        type: 'fill',
        source: 'subdistricts',
        paint: {
          'fill-color': [
            'match',
            ['get', 'oof_pred'],
            2,
            '#10B981',
            1,
            '#F59E0B',
            '#EF4444',
          ],
          'fill-opacity': 0.56,
        },
      });
    }

    if (!map.getLayer('subdistricts-outline')) {
      map.addLayer({
        id: 'subdistricts-outline',
        type: 'line',
        source: 'subdistricts-all',
        paint: {
          'line-color': theme === 'dark' ? '#334155' : '#94A3B8',
          'line-width': 0.9,
          'line-opacity': 0.75,
        },
      });
    }

    if (!map.getLayer('subdistricts-selected')) {
      map.addLayer({
        id: 'subdistricts-selected',
        type: 'line',
        source: 'subdistricts-all',
        filter: ['==', ['get', 'kode_kec'], ''],
        paint: {
          'line-color': '#FFFFFF',
          'line-width': 2.6,
        },
      });
    }

    if (!map.getLayer('industrial-fill')) {
      map.addLayer({
        id: 'industrial-fill',
        type: 'fill',
        source: 'industrial',
        paint: {
          'fill-color': '#0EA5E9',
          'fill-opacity': 0.34,
        },
      });
      map.addLayer({
        id: 'industrial-line',
        type: 'line',
        source: 'industrial',
        paint: {
          'line-color': '#38BDF8',
          'line-width': 1.2,
        },
      });
    }

    if (!map.getLayer('tolls-line')) {
      map.addLayer({
        id: 'tolls-line',
        type: 'line',
        source: 'tolls',
        paint: {
          'line-color': '#F97316',
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.5, 13, 3.0],
          'line-opacity': 0.9,
        },
      });
    }

    if (!map.getLayer('buffers-fill')) {
      map.addLayer({
        id: 'buffers-fill',
        type: 'fill',
        source: 'buffers',
        paint: {
          'fill-color': '#2563EB',
          'fill-opacity': 0.11,
        },
      });
      map.addLayer({
        id: 'buffers-line',
        type: 'line',
        source: 'buffers',
        paint: {
          'line-color': '#3B82F6',
          'line-width': 0.8,
          'line-opacity': 0.4,
        },
      });
    }

    if (!map.getLayer('transjakarta-dots')) {
      map.addLayer({
        id: 'transjakarta-dots',
        type: 'circle',
        source: 'transjakarta',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 1.6, 13, 3.4],
          'circle-color': '#8B5CF6',
          'circle-opacity': 0.72,
          'circle-stroke-width': 0.5,
          'circle-stroke-color': '#FFFFFF',
        },
      });
    }

    if (!map.getLayer('stations-dots')) {
      map.addLayer({
        id: 'stations-dots',
        type: 'circle',
        source: 'stations',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 3.2, 13, 5.5],
          'circle-color': [
            'match',
            ['get', 'mode'],
            'MRT',
            '#1D4ED8',
            'LRT',
            '#0EA5E9',
            '#2563EB',
          ],
          'circle-stroke-width': 1.2,
          'circle-stroke-color': '#FFFFFF',
        },
      });
    }

    if (!map.getLayer('spider-lines')) {
      map.addLayer({
        id: 'spider-lines',
        type: 'line',
        source: 'spider',
        paint: {
          'line-color': ['match', ['get', 'kind'], 'rail', '#3B82F6', '#A78BFA'],
          'line-width': 2.4,
          'line-dasharray': [3, 2],
        },
      });
    }

    if (!map.getLayer('campuses-dots')) {
      map.addLayer({
        id: 'campuses-dots',
        type: 'circle',
        source: 'campuses',
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['get', 'students'],
            500,
            4.5,
            8000,
            7.2,
            25000,
            10.5,
          ],
          'circle-color': [
            'match',
            ['get', 'category'],
            'Transit-Oriented',
            '#10B981',
            '#EF4444',
          ],
          'circle-opacity': 0.92,
          'circle-stroke-width': 1.5,
          'circle-stroke-color': theme === 'dark' ? '#0F172A' : '#FFFFFF',
        },
      });
    }

    if (!map.getLayer('campuses-selected')) {
      map.addLayer({
        id: 'campuses-selected',
        type: 'circle',
        source: 'campuses',
        filter: ['==', ['get', 'id'], ''],
        paint: {
          'circle-radius': 13,
          'circle-color': 'transparent',
          'circle-stroke-width': 3,
          'circle-stroke-color': '#FACC15',
        },
      });
    }

    // Event bindings (re-registered safely when style reloads)
    const onCampusClick = (e: maplibregl.MapLayerMouseEvent) => {
      const feat = e.features?.[0];
      const id = feat?.properties?.id as string | undefined;
      if (!id) return;
      const item = campusMap.get(id);
      if (item) {
        onSelectRef.current({ kind: 'campus', data: item });
      }
    };

    const onSubdistrictClick = (e: maplibregl.MapLayerMouseEvent) => {
      const feat = e.features?.[0];
      const kode = feat?.properties?.kode_kec as string | undefined;
      if (!kode) return;
      const item = subdistrictMap.get(kode);
      if (item) {
        onSelectRef.current({ kind: 'subdistrict', data: item });
      }
    };

    const onCampusMove = (e: maplibregl.MapLayerMouseEvent) => {
      map.getCanvas().style.cursor = 'pointer';
      const p = e.features?.[0]?.properties;
      if (!p) return;
      setHoverTip({
        x: e.point.x,
        y: e.point.y,
        title: String(p.name ?? ''),
        subtitle: `${String(p.category ?? '')} — Rail ${formatMeters(Number(p.dist_rail_m ?? 0))}`,
      });
    };

    const onSubdistrictMove = (e: maplibregl.MapLayerMouseEvent) => {
      map.getCanvas().style.cursor = 'pointer';
      const p = e.features?.[0]?.properties;
      if (!p) return;
      setHoverTip({
        x: e.point.x,
        y: e.point.y,
        title: `${String(p.kecamatan ?? '')}, ${String(p.kab_kota ?? '')}`,
        subtitle: `OOF: ${getClassLabel(Number(p.oof_pred ?? 0))}`,
      });
    };

    const onLeave = () => {
      map.getCanvas().style.cursor = '';
      setHoverTip(null);
    };

    map.on('click', 'campuses-dots', onCampusClick);
    map.on('click', 'subdistricts-fill', onSubdistrictClick);
    map.on('mousemove', 'campuses-dots', onCampusMove);
    map.on('mouseleave', 'campuses-dots', onLeave);
    map.on('mousemove', 'subdistricts-fill', onSubdistrictMove);
    map.on('mouseleave', 'subdistricts-fill', onLeave);

    return () => {
      map.off('click', 'campuses-dots', onCampusClick);
      map.off('click', 'subdistricts-fill', onSubdistrictClick);
      map.off('mousemove', 'campuses-dots', onCampusMove);
      map.off('mouseleave', 'campuses-dots', onLeave);
      map.off('mousemove', 'subdistricts-fill', onSubdistrictMove);
      map.off('mouseleave', 'subdistricts-fill', onLeave);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [styleReadyVersion]);

  // Fast incremental source data updates (zero map rebuild!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleReadyVersion === 0) return;
    (map.getSource('campuses') as maplibregl.GeoJSONSource | undefined)?.setData(
      filteredCampusGeoJson,
    );
  }, [filteredCampusGeoJson, styleReadyVersion]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleReadyVersion === 0) return;
    (map.getSource('subdistricts') as maplibregl.GeoJSONSource | undefined)?.setData(
      filteredSubdistrictGeoJson,
    );
  }, [filteredSubdistrictGeoJson, styleReadyVersion]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleReadyVersion === 0) return;
    (map.getSource('spider') as maplibregl.GeoJSONSource | undefined)?.setData(spiderGeoJson);

    if (map.getLayer('campuses-selected')) {
      map.setFilter('campuses-selected', [
        '==',
        ['get', 'id'],
        selected?.kind === 'campus' ? selected.data.id : '',
      ]);
    }
    if (map.getLayer('subdistricts-selected')) {
      map.setFilter('subdistricts-selected', [
        '==',
        ['get', 'kode_kec'],
        selected?.kind === 'subdistrict' ? selected.data.kode_kec : '',
      ]);
    }
  }, [selected, spiderGeoJson, styleReadyVersion]);

  // Sync layer visibility & choropleth color encoding whenever mode or filter toggles change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleReadyVersion === 0) return;

    const setVis = (layerId: string, visible: boolean) => {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', visible ? 'visible' : 'none');
      }
    };

    const isTransitMode = mode === 'transit' || mode === 'transit-gap';
    const isSuitabilityMode = mode === 'suitability' || mode === 'simulator' || mode === 'evaluation';

    setVis('campuses-dots', isTransitMode || suitabilityFilters.showCampusesOverlay);
    setVis('campuses-selected', isTransitMode || suitabilityFilters.showCampusesOverlay);
    setVis('spider-lines', isTransitMode && selected?.kind === 'campus');
    setVis('stations-dots', isTransitMode && transitFilters.showStations);
    setVis('transjakarta-dots', isTransitMode && transitFilters.showTransJakarta);
    setVis('buffers-fill', isTransitMode && transitFilters.showBuffers);
    setVis('buffers-line', isTransitMode && transitFilters.showBuffers);

    setVis('subdistricts-fill', isSuitabilityMode);
    setVis(
      'subdistricts-outline',
      isSuitabilityMode || (isTransitMode && transitFilters.showDistrictOutlines),
    );
    setVis('subdistricts-selected', isSuitabilityMode);
    setVis('industrial-fill', isSuitabilityMode && suitabilityFilters.showIndustrial);
    setVis('industrial-line', isSuitabilityMode && suitabilityFilters.showIndustrial);
    setVis('tolls-line', isSuitabilityMode && suitabilityFilters.showTollRoads);

    if (map.getLayer('subdistricts-fill')) {
      if (suitabilityFilters.displayLayer === 'oof_confidence') {
        map.setPaintProperty('subdistricts-fill', 'fill-color', [
          'interpolate',
          ['linear'],
          ['get', 'oof_confidence'],
          0.4,
          '#334155',
          0.7,
          '#2563EB',
          0.95,
          '#10B981',
        ]);
      } else {
        const field = suitabilityFilters.displayLayer === 'label_reko' ? 'label_reko' : 'oof_pred';
        map.setPaintProperty('subdistricts-fill', 'fill-color', [
          'match',
          ['get', field],
          2,
          '#10B981',
          1,
          '#F59E0B',
          '#EF4444',
        ]);
      }
    }
  }, [mode, transitFilters, suitabilityFilters, selected, styleReadyVersion]);

  // Smooth flyTo animation
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToTarget) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    map.flyTo({
      center: [flyToTarget.lon, flyToTarget.lat],
      zoom: flyToTarget.zoom,
      duration: prefersReduced ? 0 : 900,
    });
  }, [flyToTarget]);

  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        className="h-full w-full"
        role="region"
        aria-label="Interactive WebGIS map of Jabodetabek and Karawang"
      />
      {hoverTip && (
        <div
          className="hud-panel pointer-events-none fixed z-30 max-w-xs rounded-lg px-2.5 py-1.5 text-xs"
          style={{
            left: Math.min(hoverTip.x + 14, window.innerWidth - 260),
            top: Math.max(hoverTip.y - 48, 72),
          }}
        >
          <div className="font-semibold text-[var(--text-primary)]">{hoverTip.title}</div>
          <div className="text-[11px] text-[var(--text-secondary)]">{hoverTip.subtitle}</div>
        </div>
      )}
    </div>
  );
}
