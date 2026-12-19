import { env } from '../../config/env.js';

export interface DemoWaypoint {
  step: number;
  lat: number;
  lng: number;
  distanceRemainingKm: number;
  estimatedMinutes: number;
  statusText: string;
  stageHint: string;
  arrived: boolean;
}

export interface DemoTrackingPayload {
  enabled: boolean;
  mode: 'simulated';
  label: string;
  routeLabel: string;
  restaurantName: string;
  ngoName: string;
  pickupAddress: string;
  restaurantCoords: { lat: number; lng: number };
  ngoStartCoords: { lat: number; lng: number };
  roadPolyline: Array<[number, number]>;
  waypoints: DemoWaypoint[];
}

const DEMO_ORG_SLUGS = new Set([
  'green-valley-bistro-demo',
  'royal-orchid-hotel-demo',
  'filter-kaapi-cafe-demo',
  'hope-community-kitchen-demo',
  'helping-hands-foundation-demo',
  'neighbourhood-food-support-demo',
]);

const DEMO_RESTAURANT_COORDS = { lat: 12.9784, lng: 77.6408 }; // 42 100ft Rd, Indiranagar, Bengaluru
const DEMO_NGO_START_COORDS = { lat: 12.9612, lng: 77.6387 }; // Domlur / Indiranagar South

// Road-by-road Indiranagar Bengaluru street coordinates (Domlur Flyover -> 100ft Rd -> HAL 2nd Stage -> 42 100ft Rd)
const DEMO_ROAD_POLYLINE: Array<[number, number]> = [
  [12.9612, 77.6387],
  [12.9624, 77.6396],
  [12.9638, 77.6405],
  [12.9652, 77.6409],
  [12.9668, 77.6410],
  [12.9684, 77.6411],
  [12.9699, 77.6411],
  [12.9713, 77.6410],
  [12.9728, 77.6409],
  [12.9741, 77.6408],
  [12.9754, 77.6408],
  [12.9766, 77.6408],
  [12.9776, 77.6408],
  [12.9784, 77.6408],
];

const DEMO_WAYPOINTS: DemoWaypoint[] = [
  {
    step: 0,
    lat: 12.9612,
    lng: 77.6387,
    distanceRemainingKm: 1.92,
    estimatedMinutes: 7,
    statusText: 'NGO is approaching the restaurant',
    stageHint: 'NGO En Route',
    arrived: false,
  },
  {
    step: 1,
    lat: 12.9655,
    lng: 77.6392,
    distanceRemainingKm: 1.44,
    estimatedMinutes: 5,
    statusText: 'NGO is moving north on 100ft Road',
    stageHint: 'NGO En Route',
    arrived: false,
  },
  {
    step: 2,
    lat: 12.9698,
    lng: 77.6398,
    distanceRemainingKm: 0.96,
    estimatedMinutes: 4,
    statusText: 'NGO is halfway through the journey',
    stageHint: 'NGO En Route',
    arrived: false,
  },
  {
    step: 3,
    lat: 12.974,
    lng: 77.6403,
    distanceRemainingKm: 0.49,
    estimatedMinutes: 2,
    statusText: 'NGO is getting closer to Indiranagar pickup',
    stageHint: 'NGO Approaching',
    arrived: false,
  },
  {
    step: 4,
    lat: 12.9769,
    lng: 77.6406,
    distanceRemainingKm: 0.17,
    estimatedMinutes: 1,
    statusText: 'NGO is arriving at 42 100ft Rd',
    stageHint: 'NGO Arriving',
    arrived: false,
  },
  {
    step: 5,
    lat: 12.9784,
    lng: 77.6408,
    distanceRemainingKm: 0,
    estimatedMinutes: 0,
    statusText: 'NGO has reached the pickup location',
    stageHint: 'NGO Arrived',
    arrived: true,
  },
];

export function isDemoOrganization(org?: { slug?: string; name?: string } | null): boolean {
  if (!org) return false;
  if (org.slug && DEMO_ORG_SLUGS.has(org.slug)) return true;
  if (org.name && org.name.includes('[Sample')) return true;
  return false;
}

export function buildDemoTrackingPayload(params: {
  restaurantOrg?: { slug?: string; name?: string } | null;
  ngoOrg?: { slug?: string; name?: string } | null;
  restaurantName: string;
  ngoName: string;
  pickupAddress?: string;
  status: string;
  isRealGpsActive: boolean;
}): DemoTrackingPayload | null {
  if (!env.ENABLE_DEMO) return null;
  if (params.isRealGpsActive) return null;

  const isEligibleStage = [
    'requested',
    'approved',
    'pickup_scheduled',
    'ngo_preparing',
    'en_route',
    'arrived',
    'handover_in_progress',
  ].includes(params.status);

  if (!isEligibleStage) return null;

  const isDemoRest =
    isDemoOrganization(params.restaurantOrg) || params.restaurantName.includes('[Sample');
  const isDemoNgo = isDemoOrganization(params.ngoOrg) || params.ngoName.includes('[Sample');

  if (!isDemoRest || !isDemoNgo) return null;

  return {
    enabled: true,
    mode: 'simulated',
    label: 'DEMO GPS — SIMULATED LOCATION',
    routeLabel: 'Illustrative demo route (Indiranagar 100ft Rd, Bengaluru)',
    restaurantName: params.restaurantName,
    ngoName: params.ngoName,
    pickupAddress: params.pickupAddress || '42 100ft Rd, Indiranagar, Bengaluru',
    restaurantCoords: DEMO_RESTAURANT_COORDS,
    ngoStartCoords: DEMO_NGO_START_COORDS,
    roadPolyline: DEMO_ROAD_POLYLINE,
    waypoints: DEMO_WAYPOINTS,
  };
}

export function buildDemoListingMapPreview(params: {
  restaurantOrg?: { slug?: string; name?: string } | null;
  restaurantName: string;
  ngoName?: string;
  pickupAddress?: string;
}): DemoTrackingPayload | null {
  if (!env.ENABLE_DEMO) return null;
  const isDemoRest =
    isDemoOrganization(params.restaurantOrg) || params.restaurantName.includes('[Sample');
  if (!isDemoRest) return null;

  return {
    enabled: true,
    mode: 'simulated',
    label: 'DEMO GPS — SIMULATED LOCATION',
    routeLabel: 'Illustrative demo route (Indiranagar 100ft Rd, Bengaluru)',
    restaurantName: params.restaurantName,
    ngoName: params.ngoName || 'Hope Community Kitchen [Sample NGO]',
    pickupAddress: params.pickupAddress || '42 100ft Rd, Indiranagar, Bengaluru',
    restaurantCoords: DEMO_RESTAURANT_COORDS,
    ngoStartCoords: DEMO_NGO_START_COORDS,
    roadPolyline: DEMO_ROAD_POLYLINE,
    waypoints: DEMO_WAYPOINTS,
  };
}
