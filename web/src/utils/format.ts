export function formatMeters(meters: number): string {
  if (!Number.isFinite(meters)) return '--';
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(2)} km`;
  }
  return `${Math.round(meters).toLocaleString('en-US')} m`;
}

export function formatNumber(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return '--';
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatPercent(ratio: number, decimals = 1): string {
  if (!Number.isFinite(ratio)) return '--';
  return `${(ratio * 100).toFixed(decimals)}%`;
}

export function formatFeatureValue(name: string, value: number): string {
  switch (name) {
    case 'sma_grad':
      return `${Math.round(value).toLocaleString('en-US')} students/yr`;
    case 'dist_ind_m':
    case 'dist_rail_m':
    case 'dist_brt_m':
      return formatMeters(value);
    case 'toll_density':
      return `${formatNumber(value, 1)} m/km2`;
    case 'area_km2':
      return `${formatNumber(value, 2)} km2`;
    case 'camp_dens':
      return `${formatNumber(value, 3)} /km2`;
    default:
      return formatNumber(value, 2);
  }
}

export function getClassLabel(cls: number): string {
  if (cls === 2) return 'Highly Recommended';
  if (cls === 1) return 'Moderately Recommended';
  return 'Not Recommended';
}

export function getClassColor(cls: number): string {
  if (cls === 2) return '#10B981';
  if (cls === 1) return '#F59E0B';
  return '#EF4444';
}

/**
 * Generates a geodesic approximate circle polygon in WGS84 for transit buffer rings
 * (e.g., 1,000 m around rail stations or 500 m around BRT stops).
 */
export function createGeoCircleRing(
  lon: number,
  lat: number,
  radiusMeters: number,
  steps = 28,
): [number, number][] {
  const latRad = (lat * Math.PI) / 180;
  const degLat = radiusMeters / 111_320;
  const degLon = radiusMeters / (111_320 * Math.cos(latRad));
  const ring: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    ring.push([
      Number((lon + degLon * Math.cos(theta)).toFixed(5)),
      Number((lat + degLat * Math.sin(theta)).toFixed(5)),
    ]);
  }
  return ring;
}
