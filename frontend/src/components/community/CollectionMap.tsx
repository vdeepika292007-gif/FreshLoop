import React from 'react';
import { MapPin, Navigation, ExternalLink, Radio } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { formatDateTime } from '../../lib/format';

interface CollectionMapProps {
  restaurantName: string;
  pickupLocation?: {
    address?: string;
    city?: string;
    area?: string;
    coordinates?: { lat: number; lng: number };
  } | null;
  ngoName: string;
  ngoDestination?: {
    address?: string;
    city?: string;
    coordinates?: { lat: number; lng: number };
  } | null;
  locationFreshness?: 'fresh' | 'stale' | 'expired' | 'inactive';
  routeInfo?: {
    provider?: string;
    available?: boolean;
    distanceKm?: number | null;
    estimatedMinutes?: number | null;
    isApproximate?: boolean;
    trafficAware?: boolean;
    polyline?: Array<[number, number]>;
    unavailableReason?: string;
  } | null;
  tracking?: {
    isLocationSharingActive?: boolean;
    locationPermissionState?: string;
    latestLocation?: {
      lat: number;
      lng: number;
      accuracyMeters?: number;
      updatedAt?: string;
    };
    distanceToRestaurantKm?: number | null;
    stoppedAt?: string;
    stopReason?: string;
  } | null;
  currentStatus: string;
  timeZone?: string;
}

export const CollectionMap: React.FC<CollectionMapProps> = ({
  restaurantName,
  pickupLocation,
  ngoName,
  ngoDestination,
  locationFreshness,
  routeInfo,
  tracking,
  currentStatus,
  timeZone = 'Asia/Kolkata',
}) => {
  const restCoords = pickupLocation?.coordinates;
  const ngoCoords = tracking?.isLocationSharingActive ? tracking?.latestLocation : undefined;
  const isValidCoord = (c?: { lat?: number; lng?: number }) =>
    typeof c?.lat === 'number' &&
    typeof c?.lng === 'number' &&
    Number.isFinite(c.lat) &&
    Number.isFinite(c.lng) &&
    c.lat >= -90 &&
    c.lat <= 90 &&
    c.lng >= -180 &&
    c.lng <= 180;

  const hasBothCoords = isValidCoord(restCoords) && isValidCoord(ngoCoords);

  // Compute relative SVG positions when both coordinates exist
  let restSvg = { x: 220, y: 90 };
  let ngoSvg = { x: 80, y: 90 };
  if (hasBothCoords && restCoords && ngoCoords) {
    const minLat = Math.min(restCoords.lat, ngoCoords.lat);
    const maxLat = Math.max(restCoords.lat, ngoCoords.lat);
    const minLng = Math.min(restCoords.lng, ngoCoords.lng);
    const maxLng = Math.max(restCoords.lng, ngoCoords.lng);
    const spanLat = Math.max(maxLat - minLat, 0.005);
    const spanLng = Math.max(maxLng - minLng, 0.005);

    const project = (lat: number, lng: number) => ({
      x: 45 + ((lng - minLng) / spanLng) * 230,
      y: 145 - ((lat - minLat) / spanLat) * 110,
    });
    restSvg = project(restCoords.lat, restCoords.lng);
    ngoSvg = project(ngoCoords.lat, ngoCoords.lng);
  }

  const isApproaching =
    tracking?.isLocationSharingActive &&
    ((typeof tracking.distanceToRestaurantKm === 'number' && tracking.distanceToRestaurantKm <= 1.5) ||
      currentStatus === 'en_route' ||
      currentStatus === 'arrived');

  const sharingStatusBadge = () => {
    if (tracking?.isLocationSharingActive) {
      if (locationFreshness === 'stale') {
        return <Badge variant="warning">Location Stale (Stale &gt; 10m)</Badge>;
      }
      return (
        <Badge variant="success" className="flex items-center gap-1">
          <Radio className="w-3 h-3 animate-pulse" />
          Live Location Shared • Sharing Active
        </Badge>
      );
    }
    if (tracking?.locationPermissionState === 'denied') {
      return <Badge variant="danger">Location Permission Required</Badge>;
    }
    if (tracking?.locationPermissionState === 'unavailable') {
      return <Badge variant="warning">Location Unavailable</Badge>;
    }
    if (tracking?.stoppedAt) {
      return <Badge variant="neutral">GPS Sharing Stopped</Badge>;
    }
    return <Badge variant="neutral">GPS Not Shared</Badge>;
  };

  return (
    <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
      <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-charcoal-900">
          <MapPin className="w-4 h-4 text-forest-700" />
          <span>Pickup Location &amp; Live Collection Map</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isApproaching && (
            <Badge variant="info">
              {currentStatus === 'arrived' ? 'NGO Arrived at Pickup' : 'NGO Approaching Restaurant'}
            </Badge>
          )}
          {sharingStatusBadge()}
        </div>
      </div>

      <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
        {/* Coordinate / Vector Map */}
        <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
          {hasBothCoords ? (
            <svg viewBox="0 0 320 180" className="w-full h-44 rounded bg-white border border-slate-100">
              <defs>
                <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
                  <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#f1f5f9" strokeWidth="1" />
                </pattern>
              </defs>
              <rect width="320" height="180" fill="url(#grid)" />
              <line
                x1={ngoSvg.x}
                y1={ngoSvg.y}
                x2={restSvg.x}
                y2={restSvg.y}
                stroke="#059669"
                strokeWidth="2"
                strokeDasharray="5,4"
              />
              <circle cx={ngoSvg.x} cy={ngoSvg.y} r="7" fill="#0284c7" />
              <text x={ngoSvg.x} y={ngoSvg.y - 11} textAnchor="middle" fontSize="9" fontWeight="700" fill="#0369a1">
                NGO
              </text>
              <circle cx={restSvg.x} cy={restSvg.y} r="7" fill="#15803d" />
              <text x={restSvg.x} y={restSvg.y - 11} textAnchor="middle" fontSize="9" fontWeight="700" fill="#14532d">
                Pickup
              </text>
            </svg>
          ) : (
            <div className="h-44 flex flex-col items-center justify-center text-center px-4 text-xs text-gray-500 space-y-2">
              <Navigation className="w-6 h-6 text-gray-400" />
              <p className="font-medium text-charcoal-800">
                {tracking?.isLocationSharingActive
                  ? 'NGO location shared; waiting for restaurant coordinates for distance plot.'
                  : tracking?.locationPermissionState === 'denied'
                  ? 'Location permission was denied by the NGO browser.'
                  : tracking?.locationPermissionState === 'unavailable'
                  ? 'NGO device GPS is currently unavailable.'
                  : 'Live GPS location is not currently shared.'}
              </p>
              <p className="text-[11px] text-gray-500">
                {tracking?.isLocationSharingActive
                  ? 'Showing confirmed pickup location and latest shared coordinates.'
                  : `Workflow stage is "${currentStatus.replace(/_/g, ' ')}". Showing confirmed pickup location; live GPS is only shown when explicitly started by the NGO.`}
              </p>
            </div>
          )}
        </div>

        {/* Location Details */}
        <div className="space-y-3 text-xs">
          <div className="p-3 rounded-lg bg-forest-50/70 border border-forest-200">
            <span className="text-[10px] font-bold uppercase text-forest-800 block">Pickup Location ({restaurantName})</span>
            <p className="font-semibold text-charcoal-900 mt-0.5">
              {pickupLocation?.address || 'Address not specified'}
              {pickupLocation?.area ? `, ${pickupLocation.area}` : ''}
              {pickupLocation?.city ? `, ${pickupLocation.city}` : ''}
            </p>
            {restCoords && (
              <a
                href={`https://www.openstreetmap.org/?mlat=${restCoords.lat}&mlon=${restCoords.lng}#map=16/${restCoords.lat}/${restCoords.lng}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-forest-700 font-semibold hover:underline mt-1"
              >
                Open Pickup in OpenStreetMap <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          <div className="p-3 rounded-lg bg-sky-50/70 border border-sky-200">
            <span className="text-[10px] font-bold uppercase text-sky-800 block">NGO Live Location ({ngoName})</span>
            {tracking?.isLocationSharingActive && tracking?.latestLocation ? (
              <div className="mt-1 space-y-1">
                <p className="font-mono text-charcoal-900">
                  {tracking.latestLocation.lat.toFixed(5)}, {tracking.latestLocation.lng.toFixed(5)}
                  {typeof tracking.distanceToRestaurantKm === 'number' && (
                    <span className="ml-2 font-bold text-emerald-700">
                      ({routeInfo?.available && routeInfo.distanceKm != null
                        ? `${routeInfo.distanceKm} km road distance`
                        : `~${tracking.distanceToRestaurantKm} km straight-line`})
                    </span>
                  )}
                </p>
                {routeInfo?.available && routeInfo.estimatedMinutes != null ? (
                  <p className="text-[11px] font-semibold text-emerald-800">
                    Estimated Arrival: ~{routeInfo.estimatedMinutes} min (approximate; live traffic not included)
                  </p>
                ) : (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                    Route/ETA unavailable — {routeInfo?.unavailableReason || 'showing confirmed straight-line distance only.'}
                  </p>
                )}
                <p className="text-[11px] text-gray-600">
                  Last updated: {formatDateTime(tracking.latestLocation.updatedAt, timeZone)}
                  {typeof tracking.latestLocation.accuracyMeters === 'number' &&
                    ` • ±${tracking.latestLocation.accuracyMeters}m`}
                </p>
                <a
                  href={`https://www.openstreetmap.org/?mlat=${tracking.latestLocation.lat}&mlon=${tracking.latestLocation.lng}#map=16/${tracking.latestLocation.lat}/${tracking.latestLocation.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-sky-700 font-semibold hover:underline"
                >
                  View NGO Pin in OpenStreetMap <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            ) : (
              <p className="text-gray-600 mt-1">
                {tracking?.stoppedAt
                  ? `Sharing stopped (${tracking.stopReason || 'completed'}) at ${formatDateTime(tracking.stoppedAt, timeZone)}.`
                  : 'Location unavailable — NGO has not started live location sharing for this pickup.'}
              </p>
            )}
          </div>

          {ngoDestination && (ngoDestination.address || ngoDestination.city) && (
            <div className="p-2.5 rounded-lg bg-gray-50 border border-gray-200 text-[11px] text-gray-600">
              <strong className="text-charcoal-800">NGO Destination Area:</strong>{' '}
              {ngoDestination.address || ngoDestination.city}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
