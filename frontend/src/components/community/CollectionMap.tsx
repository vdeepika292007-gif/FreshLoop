import React, { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { MapPin, Navigation, ExternalLink, Radio, RotateCcw, Box, LocateFixed, Maximize2, AlertTriangle } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { formatDateTime } from '../../lib/format';

function createStartMarkerElement(): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'flex items-center justify-center w-7 h-7';
  el.innerHTML = `
    <div style="width:24px;height:24px;border-radius:9999px;background:#0284c7;border:2px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.3);color:#ffffff;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;">
      S
    </div>
  `;
  return el;
}

function computeBearingDegrees(from: { lat: number; lng: number }, to: { lat: number; lng: number }): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const dLng = toRad(to.lng - from.lng);
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function createTruckMarkerElement(): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'relative flex items-center justify-center w-11 h-11';
  el.innerHTML = `
    <span style="position:absolute;inset:2px;border-radius:9999px;background:rgba(21,128,61,0.22);animation:ping 1.8s cubic-bezier(0,0,0.2,1) infinite;"></span>
    <div class="freshloop-truck-rotor" style="position:relative;width:36px;height:36px;border-radius:9999px;background:#ffffff;border:2.5px solid #15803d;box-shadow:0 4px 12px rgba(20,83,45,0.35);display:flex;align-items:center;justify-content:center;transition:transform 0.35s ease-out;">
      <svg viewBox="0 0 32 32" width="22" height="22" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Food collection truck">
        <rect x="3" y="8" width="16" height="12" rx="2.5" fill="#15803d"/>
        <path d="M19 11H24.5L28 15.5V20H19V11Z" fill="#22c55e"/>
        <rect x="20.5" y="12.5" width="4" height="3" rx="0.5" fill="#ecfdf5"/>
        <circle cx="8.5" cy="22" r="2.6" fill="#14532d" stroke="#ffffff" stroke-width="1.2"/>
        <circle cx="23.5" cy="22" r="2.6" fill="#14532d" stroke="#ffffff" stroke-width="1.2"/>
        <path d="M8.5 14L10.5 16L14 12" stroke="#d9f99d" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </div>
  `;
  return el;
}

function createPickupMarkerElement(): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'flex items-center justify-center w-9 h-9';
  el.innerHTML = `
    <div style="width:32px;height:32px;border-radius:9999px;background:#14532d;border:2.5px solid #ffffff;box-shadow:0 3px 10px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#d9f99d" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
        <polyline points="9 22 9 12 15 12 15 22"/>
      </svg>
    </div>
  `;
  return el;
}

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

export interface DemoTrackingData {
  enabled: boolean;
  mode: 'simulated';
  label: string;
  routeLabel: string;
  restaurantName: string;
  ngoName: string;
  pickupAddress: string;
  restaurantCoords: { lat: number; lng: number };
  ngoStartCoords: { lat: number; lng: number };
  roadPolyline?: Array<[number, number]>;
  waypoints: DemoWaypoint[];
}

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
  demoTracking?: DemoTrackingData | null;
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
  mapboxToken?: string | null;
}

export const CollectionMap: React.FC<CollectionMapProps> = ({
  restaurantName,
  pickupLocation,
  ngoName,
  ngoDestination,
  locationFreshness,
  demoTracking,
  routeInfo,
  tracking,
  currentStatus,
  timeZone = 'Asia/Kolkata',
  mapboxToken,
}) => {
  const isDemoSimulated = Boolean(demoTracking?.enabled && !tracking?.isLocationSharingActive && demoTracking.waypoints.length > 0);
  const [demoStep, setDemoStep] = useState(0);
  const [lastSimUpdate, setLastSimUpdate] = useState<string>(() => new Date().toISOString());

  useEffect(() => {
    if (!isDemoSimulated || !demoTracking) return;
    setDemoStep(0);
    setLastSimUpdate(new Date().toISOString());
    const timer = setInterval(() => {
      setDemoStep((prev) => {
        if (prev >= demoTracking.waypoints.length - 1) {
          return prev;
        }
        setLastSimUpdate(new Date().toISOString());
        return prev + 1;
      });
    }, 2500);
    return () => clearInterval(timer);
  }, [isDemoSimulated, demoTracking]);

  const handleRestartSimulation = () => {
    setDemoStep(0);
    setLastSimUpdate(new Date().toISOString());
  };

  const activeDemoWaypoint = isDemoSimulated && demoTracking
    ? demoTracking.waypoints[Math.min(demoStep, demoTracking.waypoints.length - 1)]
    : null;

  // Map demo step proportionally onto Mapbox/OpenFreeMap road polyline when available
  const effectiveRoadPolyline =
    routeInfo?.available && Array.isArray(routeInfo.polyline) && routeInfo.polyline.length > 1
      ? routeInfo.polyline
      : isDemoSimulated && Array.isArray(demoTracking?.roadPolyline) && demoTracking.roadPolyline.length > 1
      ? demoTracking.roadPolyline
      : undefined;

  const roadAlignedDemoCoord = (() => {
    if (!activeDemoWaypoint) return undefined;
    if (effectiveRoadPolyline && demoTracking) {
      const ratio = demoTracking.waypoints.length > 1 ? demoStep / (demoTracking.waypoints.length - 1) : 1;
      const idx = Math.min(
        effectiveRoadPolyline.length - 1,
        Math.max(0, Math.round(ratio * (effectiveRoadPolyline.length - 1)))
      );
      const [lat, lng] = effectiveRoadPolyline[idx];
      return { lat, lng };
    }
    return { lat: activeDemoWaypoint.lat, lng: activeDemoWaypoint.lng };
  })();

  const restCoords = pickupLocation?.coordinates || (isDemoSimulated ? demoTracking?.restaurantCoords : undefined);
  const ngoCoords = tracking?.isLocationSharingActive
    ? tracking?.latestLocation
    : roadAlignedDemoCoord;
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
  const hasRestCoord = isValidCoord(restCoords);

  const effectiveMapboxToken = (
    mapboxToken ||
    (import.meta.env.VITE_MAPBOX_ACCESS_TOKEN as string | undefined) ||
    ''
  ).trim();
  const hasMapboxToken = Boolean(effectiveMapboxToken && effectiveMapboxToken.startsWith('pk.'));
  const canUseMapbox = Boolean(hasMapboxToken && (hasBothCoords || hasRestCoord));

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<any>(null);
  const mapLibRef = useRef<any>(null);
  const restMarkerRef = useRef<any>(null);
  const ngoMarkerRef = useRef<any>(null);
  const startMarkerRef = useRef<any>(null);
  const destMarkerRef = useRef<any>(null);
  const prevNgoCoordRef = useRef<{ lat: number; lng: number } | null>(null);
  const truckBearingRef = useRef<number>(0);
  const hasFittedBoundsRef = useRef<boolean>(false);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [mapboxError, setMapboxError] = useState(false);
  const [mapboxErrorReason, setMapboxErrorReason] = useState<string | null>(null);
  const [is3D, setIs3D] = useState(true);
  const [followVehicle, setFollowVehicle] = useState(false);

  const toggle3DView = () => {
    const next = !is3D;
    setIs3D(next);
    if (mapInstanceRef.current) {
      mapInstanceRef.current.easeTo({
        pitch: next ? 54 : 0,
        bearing: next ? -15 : 0,
        duration: 600,
      });
    }
  };

  const handleFitRouteOverview = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    setFollowVehicle(false);
    if (isValidCoord(restCoords) && restCoords && isValidCoord(ngoCoords) && ngoCoords) {
      const bounds = new mapboxgl.LngLatBounds();
      bounds.extend([restCoords.lng, restCoords.lat]);
      bounds.extend([ngoCoords.lng, ngoCoords.lat]);
      if (effectiveRoadPolyline && effectiveRoadPolyline.length > 1) {
        for (const [lat, lng] of effectiveRoadPolyline) {
          bounds.extend([lng, lat]);
        }
      }
      map.fitBounds(bounds, { padding: 64, maxZoom: 15.5, pitch: is3D ? 54 : 0, bearing: is3D ? -15 : 0, duration: 600 });
    } else if (isValidCoord(restCoords) && restCoords) {
      map.flyTo({ center: [restCoords.lng, restCoords.lat], zoom: 15, pitch: is3D ? 54 : 0, bearing: is3D ? -15 : 0, duration: 500 });
    }
  };

  const toggleFollowVehicle = () => {
    const next = !followVehicle;
    setFollowVehicle(next);
    if (next && mapInstanceRef.current && isValidCoord(ngoCoords) && ngoCoords) {
      mapInstanceRef.current.easeTo({
        center: [ngoCoords.lng, ngoCoords.lat],
        zoom: 16,
        pitch: is3D ? 58 : 0,
        duration: 650,
      });
    }
  };

  // Initialize 3D Mapbox Streets GL JS (mapbox://styles/mapbox/streets-v12)
  useEffect(() => {
    if (!canUseMapbox || mapboxError || !mapContainerRef.current) return;

    const initialCenter: [number, number] = restCoords
      ? [restCoords.lng, restCoords.lat]
      : ngoCoords
      ? [ngoCoords.lng, ngoCoords.lat]
      : [77.6408, 12.9784];

    let map: any;
    mapLibRef.current = mapboxgl;

    try {
      mapboxgl.accessToken = effectiveMapboxToken;
      map = new mapboxgl.Map({
        container: mapContainerRef.current,
        style: 'mapbox://styles/mapbox/streets-v12',
        center: initialCenter,
        zoom: 14.5,
        pitch: 54,
        bearing: -15,
        antialias: true,
        attributionControl: true,
      });
    } catch (err: any) {
      setMapboxErrorReason(err?.message || 'Failed to initialize Mapbox WebGL map');
      setMapboxError(true);
      return;
    }

    map.addControl(new mapboxgl.NavigationControl({ visualizePitch: true }), 'top-right');

    map.on('error', (e: any) => {
      const status = e?.error?.status;
      const msg = e?.error?.message || '';
      if (status === 401 || status === 403 || !map.isStyleLoaded()) {
        setMapboxErrorReason(
          status === 401 || status === 403
            ? 'Mapbox access token was rejected (401/403). Verify your public pk. token and URL restrictions.'
            : msg || 'Mapbox Streets style failed to load.'
        );
        setMapboxError(true);
      }
    });

    const ensureRouteSourcesAndLayers = () => {
      if (!map.isStyleLoaded()) return;
      setMapLoaded(true);

      // Add 3D extruded buildings layer for Mapbox Streets if available
      if (hasMapboxToken && map.getSource('composite') && !map.getLayer('freshloop-3d-buildings')) {
        try {
          map.addLayer({
            id: 'freshloop-3d-buildings',
            source: 'composite',
            'source-layer': 'building',
            filter: ['==', 'extrude', 'true'],
            type: 'fill-extrusion',
            minzoom: 13,
            paint: {
              'fill-extrusion-color': '#cbd5e1',
              'fill-extrusion-height': ['get', 'height'],
              'fill-extrusion-base': ['get', 'min_height'],
              'fill-extrusion-opacity': 0.72,
            },
          });
        } catch {
          // Ignore if style lacks composite building layer
        }
      }

      if (!map.getSource('collection-route')) {
        map.addSource('collection-route', {
          type: 'geojson',
          data: {
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: [] },
          },
        });
      }
      if (!map.getSource('collection-route-travelled')) {
        map.addSource('collection-route-travelled', {
          type: 'geojson',
          data: {
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: [] },
          },
        });
      }
      if (!map.getLayer('collection-route-casing')) {
        map.addLayer({
          id: 'collection-route-casing',
          type: 'line',
          source: 'collection-route',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#14532d',
            'line-width': 8,
            'line-opacity': 0.45,
          },
        });
      }
      if (!map.getLayer('collection-route-line')) {
        map.addLayer({
          id: 'collection-route-line',
          type: 'line',
          source: 'collection-route',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#22c55e',
            'line-width': 4.5,
            'line-opacity': 0.98,
          },
        });
      }
      if (!map.getLayer('collection-route-travelled-line')) {
        map.addLayer({
          id: 'collection-route-travelled-line',
          type: 'line',
          source: 'collection-route-travelled',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#0284c7',
            'line-width': 4.5,
            'line-opacity': 0.9,
          },
        });
      }
    };

    map.on('style.load', ensureRouteSourcesAndLayers);
    map.on('load', ensureRouteSourcesAndLayers);

    mapInstanceRef.current = map;

    return () => {
      setMapLoaded(false);
      hasFittedBoundsRef.current = false;
      restMarkerRef.current?.remove();
      restMarkerRef.current = null;
      ngoMarkerRef.current?.remove();
      ngoMarkerRef.current = null;
      startMarkerRef.current?.remove();
      startMarkerRef.current = null;
      destMarkerRef.current?.remove();
      destMarkerRef.current = null;
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [canUseMapbox, effectiveMapboxToken, mapboxError]);

  // Update markers, route polyline, and bounds when coordinates or routeInfo change
  useEffect(() => {
    const map = mapInstanceRef.current;
    const lib = mapLibRef.current;
    if (!map || !lib || !canUseMapbox || mapboxError) return;

    if (isValidCoord(restCoords) && restCoords) {
      if (!restMarkerRef.current) {
        restMarkerRef.current = new lib.Marker({ element: createPickupMarkerElement(), anchor: 'center' })
          .setLngLat([restCoords.lng, restCoords.lat])
          .setPopup(
            new lib.Popup({ offset: 20 }).setHTML(
              `<strong>Pickup: ${restaurantName}</strong><br/><span style="font-size:11px">${pickupLocation?.address || ''}</span>`
            )
          )
          .addTo(map);
      } else {
        restMarkerRef.current.setLngLat([restCoords.lng, restCoords.lat]);
      }
    }

    const destCoords = ngoDestination?.coordinates;
    if (isValidCoord(destCoords) && destCoords) {
      if (!destMarkerRef.current) {
        destMarkerRef.current = new lib.Marker({ color: '#0284c7' })
          .setLngLat([destCoords.lng, destCoords.lat])
          .setPopup(
            new lib.Popup({ offset: 20 }).setHTML(
              `<strong>NGO Destination: ${ngoName}</strong><br/><span style="font-size:11px">${ngoDestination?.address || ngoDestination?.city || ''}</span>`
            )
          )
          .addTo(map);
      } else {
        destMarkerRef.current.setLngLat([destCoords.lng, destCoords.lat]);
      }
    }

    if (isValidCoord(ngoCoords) && ngoCoords) {
      // Compute movement bearing toward next coord or toward pickup
      const prev = prevNgoCoordRef.current;
      if (prev && (Math.abs(prev.lat - ngoCoords.lat) > 1e-6 || Math.abs(prev.lng - ngoCoords.lng) > 1e-6)) {
        truckBearingRef.current = computeBearingDegrees(prev, ngoCoords);
      } else if (isValidCoord(restCoords) && restCoords) {
        truckBearingRef.current = computeBearingDegrees(ngoCoords, restCoords);
      }
      prevNgoCoordRef.current = { lat: ngoCoords.lat, lng: ngoCoords.lng };

      if (!ngoMarkerRef.current) {
        ngoMarkerRef.current = new lib.Marker({ element: createTruckMarkerElement(), anchor: 'center' })
          .setLngLat([ngoCoords.lng, ngoCoords.lat])
          .setPopup(
            new lib.Popup({ offset: 22 }).setHTML(
              `<strong>${isDemoSimulated ? 'Demo Vehicle' : 'NGO Vehicle'}: ${ngoName}</strong>`
            )
          )
          .addTo(map);
      } else {
        ngoMarkerRef.current.setLngLat([ngoCoords.lng, ngoCoords.lat]);
      }

      // Rotate the truck SVG gently toward heading (truck SVG faces right = 90deg east)
      const markerEl = ngoMarkerRef.current.getElement();
      const rotor = markerEl?.querySelector('.freshloop-truck-rotor') as HTMLElement | null;
      if (rotor) {
        const visualDeg = Math.max(-45, Math.min(45, (truckBearingRef.current - 90) * 0.35));
        rotor.style.transform = `rotate(${visualDeg.toFixed(1)}deg)`;
      }
    } else if (ngoMarkerRef.current) {
      ngoMarkerRef.current.remove();
      ngoMarkerRef.current = null;
      prevNgoCoordRef.current = null;
    }

    if (isDemoSimulated && demoTracking?.ngoStartCoords && isValidCoord(demoTracking.ngoStartCoords)) {
      if (!startMarkerRef.current) {
        startMarkerRef.current = new lib.Marker({ element: createStartMarkerElement(), anchor: 'center' })
          .setLngLat([demoTracking.ngoStartCoords.lng, demoTracking.ngoStartCoords.lat])
          .setPopup(new lib.Popup({ offset: 18 }).setHTML(`<strong>Start: ${ngoName}</strong>`))
          .addTo(map);
      }
    } else if (startMarkerRef.current) {
      startMarkerRef.current.remove();
      startMarkerRef.current = null;
    }

    // Update route line (road-by-road polyline when available) and travelled trail
    if (map.getSource('collection-route')) {
      const routeSource = map.getSource('collection-route');
      let lineCoords: Array<[number, number]> = [];
      let travelledCoords: Array<[number, number]> = [];

      if (effectiveRoadPolyline && effectiveRoadPolyline.length > 1) {
        const fullCoords: Array<[number, number]> = effectiveRoadPolyline.map(([lat, lng]) => [lng, lat]);
        if (isDemoSimulated && demoTracking) {
          const ratio = demoTracking.waypoints.length > 1 ? demoStep / (demoTracking.waypoints.length - 1) : 1;
          const splitIdx = Math.min(fullCoords.length - 1, Math.max(0, Math.round(ratio * (fullCoords.length - 1))));
          travelledCoords = fullCoords.slice(0, splitIdx + 1);
          lineCoords = fullCoords.slice(splitIdx);
          if (lineCoords.length < 2) {
            lineCoords = fullCoords.slice(-2);
          }
        } else {
          lineCoords = fullCoords;
        }
      } else if (isValidCoord(ngoCoords) && ngoCoords && isValidCoord(restCoords) && restCoords) {
        lineCoords = [
          [ngoCoords.lng, ngoCoords.lat],
          [restCoords.lng, restCoords.lat],
        ];
        if (isDemoSimulated && demoTracking?.ngoStartCoords) {
          travelledCoords = [
            [demoTracking.ngoStartCoords.lng, demoTracking.ngoStartCoords.lat],
            [ngoCoords.lng, ngoCoords.lat],
          ];
        }
      }

      routeSource.setData({
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: lineCoords,
        },
      });

      const travelledSource = map.getSource('collection-route-travelled');
      if (travelledSource) {
        travelledSource.setData({
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: travelledCoords.length >= 2 ? travelledCoords : [],
          },
        });
      }
    }

    // Follow vehicle smoothly when Follow Van is toggled on
    if (followVehicle && isValidCoord(ngoCoords) && ngoCoords) {
      map.easeTo({
        center: [ngoCoords.lng, ngoCoords.lat],
        duration: 700,
      });
    }

    // Fit map bounds once when coordinates first appear so user zoom/pan isn't interrupted
    if (!hasFittedBoundsRef.current) {
      if (isValidCoord(restCoords) && restCoords && isValidCoord(ngoCoords) && ngoCoords) {
        const bounds = new lib.LngLatBounds();
        bounds.extend([restCoords.lng, restCoords.lat]);
        bounds.extend([ngoCoords.lng, ngoCoords.lat]);
        if (effectiveRoadPolyline && effectiveRoadPolyline.length > 1) {
          for (const [lat, lng] of effectiveRoadPolyline) {
            bounds.extend([lng, lat]);
          }
        }
        map.fitBounds(bounds, { padding: 64, maxZoom: 15.5, pitch: is3D ? 54 : 0, bearing: is3D ? -15 : 0, duration: 600 });
        hasFittedBoundsRef.current = true;
      } else if (isValidCoord(restCoords) && restCoords) {
        map.flyTo({ center: [restCoords.lng, restCoords.lat], zoom: 15, pitch: is3D ? 54 : 0, bearing: is3D ? -15 : 0, duration: 500 });
        hasFittedBoundsRef.current = true;
      }
    }
  }, [
    canUseMapbox,
    mapboxError,
    mapLoaded,
    followVehicle,
    restCoords?.lat,
    restCoords?.lng,
    ngoCoords?.lat,
    ngoCoords?.lng,
    effectiveRoadPolyline,
    ngoDestination?.coordinates?.lat,
    ngoDestination?.coordinates?.lng,
    restaurantName,
    ngoName,
    pickupLocation?.address,
    isDemoSimulated,
    is3D,
  ]);

  // Compute relative SVG positions when both coordinates exist (used as zero-cost fallback)
  let restSvg = { x: 245, y: 55 };
  let ngoSvg = { x: 70, y: 135 };
  let demoStartSvg = { x: 70, y: 135 };
  let svgPolylinePoints = '';
  if (hasBothCoords && restCoords && ngoCoords) {
    const refLat = isDemoSimulated && demoTracking ? demoTracking.ngoStartCoords.lat : ngoCoords.lat;
    const refLng = isDemoSimulated && demoTracking ? demoTracking.ngoStartCoords.lng : ngoCoords.lng;
    const minLat = Math.min(restCoords.lat, ngoCoords.lat, refLat);
    const maxLat = Math.max(restCoords.lat, ngoCoords.lat, refLat);
    const minLng = Math.min(restCoords.lng, ngoCoords.lng, refLng);
    const maxLng = Math.max(restCoords.lng, ngoCoords.lng, refLng);
    const spanLat = Math.max(maxLat - minLat, 0.005);
    const spanLng = Math.max(maxLng - minLng, 0.005);

    const project = (lat: number, lng: number) => ({
      x: 45 + ((lng - minLng) / spanLng) * 230,
      y: 145 - ((lat - minLat) / spanLat) * 110,
    });
    restSvg = project(restCoords.lat, restCoords.lng);
    ngoSvg = project(ngoCoords.lat, ngoCoords.lng);
    demoStartSvg = project(refLat, refLng);

    if (routeInfo?.available && Array.isArray(routeInfo.polyline) && routeInfo.polyline.length > 1) {
      svgPolylinePoints = routeInfo.polyline
        .map(([lat, lng]) => {
          const pt = project(lat, lng);
          return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
        })
        .join(' ');
    }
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
    if (isDemoSimulated && activeDemoWaypoint) {
      return (
        <Badge variant="info" className="flex items-center gap-1">
          <Radio className="w-3 h-3 animate-pulse" />
          DEMO GPS — SIMULATED LOCATION
        </Badge>
      );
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
          {canUseMapbox && !mapboxError && (
            <>
              {(isDemoSimulated || tracking?.isLocationSharingActive) && (
                <button
                  type="button"
                  onClick={toggleFollowVehicle}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors ${
                    followVehicle
                      ? 'bg-[#14532d] border-[#14532d] text-white'
                      : 'bg-white border-gray-300 text-charcoal-800 hover:bg-gray-100'
                  }`}
                  title="Keep camera centered on the moving collection van"
                >
                  <LocateFixed className="w-3 h-3" />
                  {followVehicle ? 'Following Van' : 'Follow Van'}
                </button>
              )}
              <button
                type="button"
                onClick={handleFitRouteOverview}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white border border-gray-300 text-charcoal-800 hover:bg-gray-100 cursor-pointer"
                title="Zoom out to show the complete route"
              >
                <Maximize2 className="w-3 h-3 text-forest-700" />
                Route Overview
              </button>
              <button
                type="button"
                onClick={toggle3DView}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white border border-gray-300 text-charcoal-800 hover:bg-gray-100 cursor-pointer"
                title="Toggle 3D buildings & tilted camera vs 2D top-down view"
              >
                <Box className="w-3 h-3 text-forest-700" />
                {is3D ? '3D View' : '2D View'}
              </button>
            </>
          )}
          {isDemoSimulated && (
            <button
              type="button"
              onClick={handleRestartSimulation}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white border border-gray-300 text-charcoal-800 hover:bg-gray-100 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Restart Simulation
            </button>
          )}
          {isApproaching && (
            <Badge variant="info">
              {currentStatus === 'arrived' ? 'NGO Arrived at Pickup' : 'NGO Approaching Restaurant'}
            </Badge>
          )}
          {sharingStatusBadge()}
        </div>
      </div>

      <div className="p-4 space-y-4">
        {/* Interactive 3D Mapbox Streets Map with SVG Coordinate Fallback */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
          {canUseMapbox && !mapboxError ? (
            <div className="relative">
              {(isDemoSimulated || tracking?.isLocationSharingActive) && (
                <div className="absolute top-3 left-3 z-10 max-w-xs sm:max-w-sm rounded-xl bg-[#14532d]/95 backdrop-blur-xs text-white px-3.5 py-2.5 shadow-lg border border-emerald-700/80 text-xs pointer-events-none">
                  <div className="flex items-center gap-2">
                    <Navigation className="w-4 h-4 text-[#d9f99d] shrink-0" />
                    <span className="font-bold tracking-tight">
                      {isDemoSimulated && activeDemoWaypoint
                        ? activeDemoWaypoint.statusText
                        : tracking?.isLocationSharingActive
                        ? 'Live Navigation Active toward Pickup'
                        : 'Pickup Location'}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-3 text-[11px] text-emerald-100">
                    <span>
                      {isDemoSimulated && activeDemoWaypoint
                        ? activeDemoWaypoint.arrived
                          ? '0.0 km • Arrived'
                          : `${activeDemoWaypoint.distanceRemainingKm} km • ~${activeDemoWaypoint.estimatedMinutes} min`
                        : routeInfo?.available && routeInfo.distanceKm != null
                        ? `${routeInfo.distanceKm} km • ~${routeInfo.estimatedMinutes ?? '?'} min`
                        : typeof tracking?.distanceToRestaurantKm === 'number'
                        ? `~${tracking.distanceToRestaurantKm} km straight-line`
                        : 'Route calculating...'}
                    </span>
                  </div>
                </div>
              )}
              <div
                ref={mapContainerRef}
                data-testid="mapbox-map-container"
                className="w-full h-72 sm:h-96 rounded-lg bg-white border border-slate-100 overflow-hidden"
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-600">
                <span className="font-medium text-charcoal-700">
                  Interactive 3D Mapbox Streets (3D Buildings, Zoom, Pan &amp; Rotate Enabled)
                </span>
                <span className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#14532d]" /> Pickup Location
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#22c55e] border border-[#15803d]" />{' '}
                    {isDemoSimulated ? 'Food Collection Van (Demo)' : 'Food Collection Van (Live)'}
                  </span>
                </span>
              </div>
            </div>
          ) : hasBothCoords ? (
            <div className="space-y-2">
              {(!hasMapboxToken || mapboxError) && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      {!hasMapboxToken
                        ? 'Mapbox public access token (pk.) is not configured.'
                        : 'Interactive Mapbox map could not be loaded in this view.'}
                    </p>
                    <p className="text-[11px] text-amber-800">
                      {mapboxErrorReason ||
                        'Showing route coordinate fallback. Ensure MAPBOX_ACCESS_TOKEN in .env is a valid public pk. token and WebGL is enabled.'}
                    </p>
                  </div>
                </div>
              )}
              <svg viewBox="0 0 320 180" className="w-full h-44 rounded bg-white border border-slate-100">
              <defs>
                <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
                  <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#f1f5f9" strokeWidth="1" />
                </pattern>
              </defs>
              <rect width="320" height="180" fill="url(#grid)" />
              {isDemoSimulated && (
                <>
                  <line
                    x1={demoStartSvg.x}
                    y1={demoStartSvg.y}
                    x2={restSvg.x}
                    y2={restSvg.y}
                    stroke="#cbd5e1"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                  <line
                    x1={demoStartSvg.x}
                    y1={demoStartSvg.y}
                    x2={ngoSvg.x}
                    y2={ngoSvg.y}
                    stroke="#0284c7"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                </>
              )}
              {svgPolylinePoints ? (
                <polyline
                  points={svgPolylinePoints}
                  fill="none"
                  stroke="#059669"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : (
                <line
                  x1={ngoSvg.x}
                  y1={ngoSvg.y}
                  x2={restSvg.x}
                  y2={restSvg.y}
                  stroke="#059669"
                  strokeWidth="2.5"
                  strokeDasharray="5,4"
                />
              )}
              <circle cx={ngoSvg.x} cy={ngoSvg.y} r="11" fill="#bae6fd" opacity="0.65" />
              <circle cx={ngoSvg.x} cy={ngoSvg.y} r="7" fill="#0284c7" />
              <text x={ngoSvg.x} y={ngoSvg.y - 13} textAnchor="middle" fontSize="9" fontWeight="700" fill="#0369a1">
                {isDemoSimulated ? 'NGO (Demo)' : 'NGO'}
              </text>
              <circle cx={restSvg.x} cy={restSvg.y} r="7" fill="#15803d" />
              <text x={restSvg.x} y={restSvg.y - 11} textAnchor="middle" fontSize="9" fontWeight="700" fill="#14532d">
                Pickup
              </text>
            </svg>
            </div>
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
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
            <span className="text-[10px] font-bold uppercase text-sky-800 block">
              {isDemoSimulated ? `NGO Simulated Location (${ngoName})` : `NGO Live Location (${ngoName})`}
            </span>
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
            ) : isDemoSimulated && activeDemoWaypoint && demoTracking ? (
              <div className="mt-1 space-y-1">
                <p className="font-bold text-sky-900">
                  {activeDemoWaypoint.arrived ? 'NGO Arrived (Simulated)' : 'Simulated tracking active'} &bull;{' '}
                  <span className="font-semibold">{activeDemoWaypoint.statusText}</span>
                </p>
                <p className="font-mono text-charcoal-900">
                  {activeDemoWaypoint.lat.toFixed(4)}, {activeDemoWaypoint.lng.toFixed(4)}
                  <span className="ml-2 font-bold text-emerald-700">
                    (Approx. distance: {activeDemoWaypoint.distanceRemainingKm} km)
                  </span>
                </p>
                <p className="text-[11px] font-semibold text-emerald-800">
                  Estimated arrival:{' '}
                  {activeDemoWaypoint.arrived
                    ? 'Arrived at pickup location'
                    : `~${activeDemoWaypoint.estimatedMinutes} min (simulated estimate)`}
                </p>
                <p className="text-[11px] text-gray-600">
                  Last simulated update: {formatDateTime(lastSimUpdate, timeZone)} &bull; {demoTracking.routeLabel}
                </p>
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
