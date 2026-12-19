import axios from 'axios';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface RouteEstimate {
  provider: string;
  available: boolean;
  distanceKm: number | null;
  estimatedMinutes: number | null;
  isApproximate: boolean;
  trafficAware: boolean;
  polyline?: Array<[number, number]>;
  unavailableReason?: string;
}

export interface RoutingProvider {
  readonly name: string;
  estimateRoute(from: LatLng, to: LatLng): Promise<RouteEstimate>;
}

export function haversineDistanceKm(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return Number((2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))).toFixed(2));
}

class NoneRoutingProvider implements RoutingProvider {
  readonly name = 'none';

  async estimateRoute(from: LatLng, to: LatLng): Promise<RouteEstimate> {
    const straightLineKm = haversineDistanceKm(from, to);
    return {
      provider: this.name,
      available: false,
      distanceKm: straightLineKm,
      estimatedMinutes: null,
      isApproximate: true,
      trafficAware: false,
      unavailableReason:
        'Road routing provider is not configured. Showing straight-line distance only; live traffic and road ETA are unavailable.',
    };
  }
}

class OsrmRoutingProvider implements RoutingProvider {
  readonly name = 'osrm';
  private readonly baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  async estimateRoute(from: LatLng, to: LatLng): Promise<RouteEstimate> {
    const straightLineKm = haversineDistanceKm(from, to);
    try {
      const url = `${this.baseUrl}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
      const response = await axios.get(url, { timeout: 3500 });
      const route = response.data?.routes?.[0];
      if (!route || typeof route.distance !== 'number' || typeof route.duration !== 'number') {
        return {
          provider: this.name,
          available: false,
          distanceKm: straightLineKm,
          estimatedMinutes: null,
          isApproximate: true,
          trafficAware: false,
          unavailableReason: 'No drivable route returned by routing provider.',
        };
      }
      const coords: Array<[number, number]> = Array.isArray(route.geometry?.coordinates)
        ? route.geometry.coordinates.map((pt: [number, number]) => [pt[1], pt[0]])
        : [];
      return {
        provider: this.name,
        available: true,
        distanceKm: Number((route.distance / 1000).toFixed(2)),
        estimatedMinutes: Math.max(1, Math.round(route.duration / 60)),
        isApproximate: true,
        trafficAware: false,
        polyline: coords.length > 1 ? coords : undefined,
      };
    } catch {
      return {
        provider: this.name,
        available: false,
        distanceKm: straightLineKm,
        estimatedMinutes: null,
        isApproximate: true,
        trafficAware: false,
        unavailableReason: 'Configured routing provider was unreachable. Showing straight-line distance only.',
      };
    }
  }
}

export class MapboxRoutingProvider implements RoutingProvider {
  readonly name = 'mapbox';
  private readonly accessToken: string;

  constructor(accessToken: string) {
    this.accessToken = accessToken.trim();
  }

  async estimateRoute(from: LatLng, to: LatLng): Promise<RouteEstimate> {
    const straightLineKm = haversineDistanceKm(from, to);
    if (!this.accessToken) {
      return {
        provider: this.name,
        available: false,
        distanceKm: straightLineKm,
        estimatedMinutes: null,
        isApproximate: true,
        trafficAware: false,
        unavailableReason: 'Mapbox access token is not configured.',
      };
    }

    try {
      const url = `https://api.mapbox.com/directions/v5/mapbox/driving/${from.lng},${from.lat};${to.lng},${to.lat}?geometries=geojson&overview=full&access_token=${encodeURIComponent(this.accessToken)}`;
      const response = await axios.get(url, { timeout: 4500 });
      const route = response.data?.routes?.[0];
      if (!route || typeof route.distance !== 'number' || typeof route.duration !== 'number') {
        return {
          provider: this.name,
          available: false,
          distanceKm: straightLineKm,
          estimatedMinutes: null,
          isApproximate: true,
          trafficAware: false,
          unavailableReason: 'No drivable route returned by Mapbox Directions API.',
        };
      }

      const coords: Array<[number, number]> = Array.isArray(route.geometry?.coordinates)
        ? route.geometry.coordinates.map((pt: [number, number]) => [pt[1], pt[0]])
        : [];

      return {
        provider: this.name,
        available: true,
        distanceKm: Number((route.distance / 1000).toFixed(2)),
        estimatedMinutes: Math.max(1, Math.round(route.duration / 60)),
        isApproximate: true,
        trafficAware: false,
        polyline: coords.length > 1 ? coords : undefined,
      };
    } catch {
      return {
        provider: this.name,
        available: false,
        distanceKm: straightLineKm,
        estimatedMinutes: null,
        isApproximate: true,
        trafficAware: false,
        unavailableReason: 'Mapbox Directions API request failed or was unreachable. Showing straight-line distance only.',
      };
    }
  }
}

export function getPublicMapboxToken(): string | null {
  const token = (process.env.MAPBOX_ACCESS_TOKEN || '').trim();
  if (!token || !token.startsWith('pk.')) {
    return null;
  }
  return token;
}

export function getRoutingProvider(): RoutingProvider {
  const provider = (process.env.ROUTING_PROVIDER || 'none').toLowerCase().trim();
  const mapboxToken = (process.env.MAPBOX_ACCESS_TOKEN || '').trim();
  const osrmBaseUrl = (process.env.OSRM_BASE_URL || '').trim();

  if (provider === 'mapbox' || (provider === 'none' && mapboxToken)) {
    if (mapboxToken) {
      return new MapboxRoutingProvider(mapboxToken);
    }
  }
  if (provider === 'osrm' && osrmBaseUrl) {
    return new OsrmRoutingProvider(osrmBaseUrl);
  }
  return new NoneRoutingProvider();
}

export async function getRouteEstimate(from: LatLng, to: LatLng): Promise<RouteEstimate> {
  const provider = getRoutingProvider();
  return provider.estimateRoute(from, to);
}
