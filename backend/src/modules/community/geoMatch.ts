export interface Coordinates {
  lat: number;
  lng: number;
}

/**
 * Haversine great-circle distance in kilometers.
 * Returns null if coordinates are missing or invalid.
 */
export function computeDistanceKm(a?: Coordinates | null, b?: Coordinates | null): number | null {
  if (
    !a ||
    !b ||
    typeof a.lat !== 'number' ||
    typeof a.lng !== 'number' ||
    typeof b.lat !== 'number' ||
    typeof b.lng !== 'number'
  ) {
    return null;
  }
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;

  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(R * c * 10) / 10;
}

export function matchNgoToListing(opts: {
  listingCity?: string;
  listingArea?: string;
  listingCategory?: string;
  listingCoords?: Coordinates | null;
  ngoCity?: string;
  ngoServiceAreas?: string[];
  ngoRadiusKm?: number;
  ngoCoords?: Coordinates | null;
  ngoCategories?: string[];
}): { matches: boolean; distanceKm: number | null; matchBasis: 'coordinates' | 'city_area' | 'none' } {
  const distanceKm = computeDistanceKm(opts.listingCoords, opts.ngoCoords);

  const categoryMatches =
    !opts.ngoCategories ||
    opts.ngoCategories.length === 0 ||
    !opts.listingCategory ||
    opts.ngoCategories.some((c) => c.toLowerCase() === opts.listingCategory!.toLowerCase());

  if (!categoryMatches) {
    return { matches: false, distanceKm, matchBasis: 'none' };
  }

  if (distanceKm !== null) {
    const radius = opts.ngoRadiusKm || 15;
    return {
      matches: distanceKm <= radius,
      distanceKm,
      matchBasis: 'coordinates',
    };
  }

  // Honest city / service-area fallback when coordinates are unavailable
  const lCity = (opts.listingCity || '').trim().toLowerCase();
  const lArea = (opts.listingArea || '').trim().toLowerCase();
  const nCity = (opts.ngoCity || '').trim().toLowerCase();
  const areas = (opts.ngoServiceAreas || []).map((a) => a.trim().toLowerCase());

  const cityMatch = Boolean(lCity && nCity && lCity === nCity);
  const areaMatch = Boolean(lArea && areas.some((a) => a.includes(lArea) || lArea.includes(a)));

  return {
    matches: cityMatch || areaMatch,
    distanceKm: null,
    matchBasis: cityMatch || areaMatch ? 'city_area' : 'none',
  };
}
