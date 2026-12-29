import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FilterDock,
  type SuitabilityFilters,
  type TransitFilters,
} from './components/FilterDock';
import { InspectorDrawer } from './components/InspectorDrawer';
import { MapCanvas } from './components/MapCanvas';
import { ModelEvaluationView } from './components/ModelEvaluationView';
import { SimulatorDrawer } from './components/SimulatorDrawer';
import { TopBar } from './components/TopBar';
import { TransitGapView } from './components/TransitGapView';
import { useColorScheme } from './hooks/useColorScheme';
import { useDatasets } from './hooks/useDatasets';
import type {
  CampusProperties,
  SelectedEntity,
  SubdistrictProperties,
  WorkspaceMode,
} from './types/geo';

const MODE_TITLES: Record<WorkspaceMode, string> = {
  transit: 'Transit Accessibility Explorer | EduTransit GIS',
  suitability: 'ML Suitability Zoning | EduTransit GIS',
  simulator: 'Live What-If ML Simulator | EduTransit GIS',
  'transit-gap': 'Transit Gap Prioritization | EduTransit GIS',
  evaluation: 'Spatial CV Model Evaluation | EduTransit GIS',
};

export function App() {
  const { resolvedTheme, toggleTheme } = useColorScheme();
  const { data, error, loading } = useDatasets();

  const [mode, setMode] = useState<WorkspaceMode>('transit');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [selected, setSelected] = useState<SelectedEntity>(null);
  const [flyToTarget, setFlyToTarget] = useState<{
    lon: number;
    lat: number;
    zoom: number;
    nonce: number;
  } | null>(null);

  const [transitFilters, setTransitFilters] = useState<TransitFilters>({
    status: 'All',
    accreditation: 'All',
    category: 'All',
    searchQuery: '',
    showStations: true,
    showTransJakarta: true,
    showBuffers: false,
    showDistrictOutlines: true,
  });

  const [suitabilityFilters, setSuitabilityFilters] = useState<SuitabilityFilters>({
    municipality: 'All',
    rekoClass: 'All',
    displayLayer: 'oof_pred',
    showIndustrial: true,
    showTollRoads: true,
    showCampusesOverlay: false,
  });

  const [simValues, setSimValues] = useState<Record<string, number>>({});
  const [simPresetKode, setSimPresetKode] = useState<string>('');

  // Keep page <title> synchronized with active workspace mode
  useEffect(() => {
    document.title = MODE_TITLES[mode];
  }, [mode]);

  // Seed simulator defaults to regional medians once model artifact loads
  useEffect(() => {
    if (!data) return;
    setSimValues((prev) => {
      if (Object.keys(prev).length > 0) return prev;
      const defaults: Record<string, number> = {};
      for (const feat of data.modelArtifact.features) {
        defaults[feat.name] = feat.stats.median;
      }
      return defaults;
    });
  }, [data]);

  const allCampuses = useMemo(
    () => (data ? data.campuses.features.map((f) => f.properties) : []),
    [data],
  );

  const allSubdistricts = useMemo(
    () => (data ? data.subdistricts.features.map((f) => f.properties) : []),
    [data],
  );

  const filteredCampuses = useMemo(() => {
    const q = transitFilters.searchQuery.trim().toLowerCase();
    return allCampuses.filter((c) => {
      if (transitFilters.status !== 'All' && c.status !== transitFilters.status) return false;
      if (
        transitFilters.accreditation !== 'All' &&
        c.accreditation !== transitFilters.accreditation
      ) {
        return false;
      }
      if (transitFilters.category !== 'All' && c.category !== transitFilters.category) return false;
      if (q && !c.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allCampuses, transitFilters]);

  const filteredSubdistricts = useMemo(() => {
    return allSubdistricts.filter((s) => {
      if (
        suitabilityFilters.municipality !== 'All' &&
        s.kab_kota !== suitabilityFilters.municipality
      ) {
        return false;
      }
      if (suitabilityFilters.rekoClass !== 'All') {
        const target = Number(suitabilityFilters.rekoClass);
        const value =
          suitabilityFilters.displayLayer === 'label_reko' ? s.label_reko : s.oof_pred;
        if (value !== target) return false;
      }
      return true;
    });
  }, [allSubdistricts, suitabilityFilters]);

  const handleSelectCampus = useCallback((campus: CampusProperties) => {
    setMode('transit');
    setSelected({ kind: 'campus', data: campus });
    setFlyToTarget({ lon: campus.lon, lat: campus.lat, zoom: 13.8, nonce: Date.now() });
  }, []);

  const handleLoadInSimulator = useCallback((district: SubdistrictProperties) => {
    setSimPresetKode(district.kode_kec);
    setSimValues({
      dist_ind_m: district.dist_ind_m,
      camp_dens: district.camp_dens,
      toll_density: district.toll_density,
      sma_grad: district.sma_grad,
      area_km2: district.area_km2,
    });
    setSelected({ kind: 'subdistrict', data: district });
    setMode('simulator');
    setFlyToTarget({
      lon: district.centroid_lon,
      lat: district.centroid_lat,
      zoom: 12.2,
      nonce: Date.now(),
    });
  }, []);

  const handleSelectSimPreset = useCallback(
    (kode: string) => {
      setSimPresetKode(kode);
      if (!kode) return;
      const match = allSubdistricts.find((d) => d.kode_kec === kode);
      if (!match) return;
      setSimValues({
        dist_ind_m: match.dist_ind_m,
        camp_dens: match.camp_dens,
        toll_density: match.toll_density,
        sma_grad: match.sma_grad,
        area_km2: match.area_km2,
      });
      setSelected({ kind: 'subdistrict', data: match });
      setFlyToTarget({
        lon: match.centroid_lon,
        lat: match.centroid_lat,
        zoom: 12.2,
        nonce: Date.now(),
      });
    },
    [allSubdistricts],
  );

  const handleResetMedian = useCallback(() => {
    if (!data) return;
    setSimPresetKode('');
    const defaults: Record<string, number> = {};
    for (const feat of data.modelArtifact.features) {
      defaults[feat.name] = feat.stats.median;
    }
    setSimValues(defaults);
  }, [data]);

  const spatialAccuracy = useMemo(() => {
    if (!data) return 0;
    const run = data.evaluationMetrics.details[data.evaluationMetrics.serving_model.spatial_cv_run_id];
    return run ? run.accuracy : 0;
  }, [data]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[var(--surface-canvas)]">
      <a href="#main-workspace" className="skip-link visually-hidden">
        Skip to map workspace
      </a>

      <TopBar
        mode={mode}
        onModeChange={(nextMode) => {
          setMode(nextMode);
          if (nextMode === 'transit' && selected?.kind === 'subdistrict') {
            setSelected(null);
          } else if (nextMode === 'suitability' && selected?.kind === 'campus') {
            setSelected(null);
          }
        }}
        resolvedTheme={resolvedTheme}
        onToggleTheme={toggleTheme}
      />

      <main id="main-workspace" tabIndex={-1} className="relative h-full w-full">
        {loading && (
          <div className="flex h-full w-full items-center justify-center">
            <div className="hud-panel rounded-2xl px-6 py-5 text-center">
              <div className="text-sm font-bold text-[var(--text-primary)]">
                Loading Jabodetabek spatial layers...
              </div>
              <p className="m-0 mt-1 text-xs text-[var(--text-secondary)]">
                Fetching 299 sub-districts, 266 campuses, transit hubs, and Random Forest model
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="flex h-full w-full items-center justify-center p-4">
            <div
              role="alert"
              className="hud-panel max-w-md rounded-2xl border-[var(--signal-crimson)] p-5"
            >
              <h2 className="m-0 text-sm font-bold text-[var(--signal-crimson)]">
                Dataset Load Error
              </h2>
              <p className="m-0 mt-1 text-xs text-[var(--text-secondary)]">{error}</p>
            </div>
          </div>
        )}

        {data && (
          <>
            <MapCanvas
              datasets={data}
              mode={mode}
              theme={resolvedTheme}
              transitFilters={transitFilters}
              suitabilityFilters={suitabilityFilters}
              filteredCampuses={filteredCampuses}
              filteredSubdistricts={filteredSubdistricts}
              selected={selected}
              onSelect={setSelected}
              flyToTarget={flyToTarget}
            />

            <FilterDock
              mode={mode}
              collapsed={dockCollapsed}
              onToggleCollapse={() => setDockCollapsed((c) => !c)}
              transitFilters={transitFilters}
              onTransitFiltersChange={setTransitFilters}
              suitabilityFilters={suitabilityFilters}
              onSuitabilityFiltersChange={setSuitabilityFilters}
              filteredCampuses={filteredCampuses}
              filteredSubdistricts={filteredSubdistricts}
              municipalities={data.evaluationMetrics.dataset_summary.municipalities}
              spatialAccuracy={spatialAccuracy}
              onSelectCampus={handleSelectCampus}
            />

            {mode !== 'simulator' && mode !== 'transit-gap' && mode !== 'evaluation' && (
              <InspectorDrawer
                selected={selected}
                onClose={() => setSelected(null)}
                modelArtifact={data.modelArtifact}
                featureStats={data.evaluationMetrics.feature_stats}
                onLoadInSimulator={handleLoadInSimulator}
              />
            )}

            {mode === 'simulator' && (
              <SimulatorDrawer
                modelArtifact={data.modelArtifact}
                subdistricts={allSubdistricts}
                values={simValues}
                presetKode={simPresetKode}
                onChangeValues={(next) => {
                  setSimPresetKode('');
                  setSimValues(next);
                }}
                onSelectPreset={handleSelectSimPreset}
                onResetMedian={handleResetMedian}
              />
            )}

            {mode === 'transit-gap' && (
              <TransitGapView
                campuses={allCampuses}
                onLocateCampus={handleSelectCampus}
                onClose={() => setMode('transit')}
              />
            )}

            {mode === 'evaluation' && (
              <ModelEvaluationView
                metrics={data.evaluationMetrics}
                onClose={() => setMode('suitability')}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default App;
