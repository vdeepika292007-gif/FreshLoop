import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Radio, Square, CheckCircle2, MapPin } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { CollectionMap } from '../components/community/CollectionMap';
import { CollectionTimeline, COLLECTION_STAGE_INDEX } from '../components/community/CollectionTimeline';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';

const ACTIVE_STAGE_ORDER = [
  'approved',
  'pickup_scheduled',
  'ngo_preparing',
  'en_route',
  'arrived',
  'handover_in_progress',
] as const;

export default function CollectionTrackingPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { activeOrg, login } = useAuth();
  const tz = activeOrg?.timezone || 'Asia/Kolkata';
  const isNgo = activeOrg?.organizationType === 'ngo' || activeOrg?.organizationType === 'community_org';

  const [collection, setCollection] = useState<any | null>(null);
  const [sessionMismatch, setSessionMismatch] = useState(false);
  const [fallbackPickups, setFallbackPickups] = useState<Array<{ id: string; foodName: string; status: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [collectedQty, setCollectedQty] = useState('');
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [sharingLocally, setSharingLocally] = useState(false);
  const [isUpdatingStage, setIsUpdatingStage] = useState(false);
  const [isConfirmingHandover, setIsConfirmingHandover] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const lastSentAtRef = useRef<number>(0);

  const loadCollection = async () => {
    if (!id || !activeOrg?.id) return;
    setError(null);
    try {
      const res = await api.get<{ data: any }>(`/v1/community/collections/${id}`);
      setSessionMismatch(false);
      setCollection(res.data);
      if (!collectedQty) {
        setCollectedQty(String(res.data.approvedQuantity || res.data.requestedQuantity || ''));
      }
    } catch (err: any) {
      setCollection(null);
      const msg = err.message || 'Failed to load collection tracking';
      if (err.statusCode === 403 || msg.toLowerCase().includes('not an active member')) {
        setSessionMismatch(true);
        setError(
          'Your browser login session changed in another tab (browser tabs share one session cookie). Click below to restore this portal, or open Restaurant & NGO in separate Incognito/browser windows.'
        );
      } else {
        setSessionMismatch(false);
        setError(msg);
      }
      if (activeOrg?.name?.includes('[Sample')) {
        try {
          if (isNgo) {
            const reqRes = await api.get<{ data: any[] }>('/v1/community/ngo/requests');
            setFallbackPickups(
              (reqRes.data || [])
                .filter((r) => ['approved', 'pickup_scheduled', 'ngo_preparing', 'en_route', 'arrived', 'handover_in_progress'].includes(r.status))
                .slice(0, 5)
                .map((r) => ({ id: r.id, foodName: r.foodName, status: r.status }))
            );
          } else {
            const ovRes = await api.get<{ data: any }>('/v1/community/restaurant/overview');
            setFallbackPickups(
              (ovRes.data?.liveCollections || [])
                .slice(0, 5)
                .map((r: any) => ({ id: r.id, foodName: r.foodName, status: r.status }))
            );
          }
        } catch {
          // Ignore fallback fetch error
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!activeOrg?.id) return;
    loadCollection();
    const interval = setInterval(loadCollection, 10000);
    window.addEventListener('freshloop:data-updated', loadCollection);
    return () => {
      clearInterval(interval);
      window.removeEventListener('freshloop:data-updated', loadCollection);
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [id, activeOrg?.id]);

  const isActiveStage =
    collection &&
    ['approved', 'pickup_scheduled', 'ngo_preparing', 'en_route', 'arrived', 'handover_in_progress'].includes(
      collection.status
    );

  const reportPermissionState = async (permissionState: 'denied' | 'unavailable') => {
    try {
      await api.post(`/v1/community/ngo/requests/${id}/location/state`, { permissionState });
      await loadCollection();
    } catch {
      // Non-blocking fallback
    }
  };

  const startLocationSharing = () => {
    setError(null);
    setGeoMessage(null);
    if (!navigator.geolocation) {
      setGeoMessage('Browser geolocation is unavailable on this device. Use manual stage updates below.');
      reportPermissionState('unavailable');
      return;
    }

    const sendCoords = async (pos: GeolocationPosition, force = false) => {
      const now = Date.now();
      if (!force && now - lastSentAtRef.current < 10000) {
        return; // Throttle watchPosition updates to at most once every 10s
      }
      lastSentAtRef.current = now;
      try {
        await api.post(`/v1/community/ngo/requests/${id}/location`, {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyMeters: Math.round(pos.coords.accuracy),
          permissionState: 'granted',
        });
        setSharingLocally(true);
        setGeoMessage('Live GPS sharing is active. The restaurant can now see your pickup location updates.');
        await loadCollection();
      } catch (err: any) {
        setError(err.message || 'Failed to send location update');
      }
    };

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        sendCoords(pos, true);
        if (watchIdRef.current !== null) {
          navigator.geolocation.clearWatch(watchIdRef.current);
        }
        watchIdRef.current = navigator.geolocation.watchPosition(
          (p) => sendCoords(p, false),
          (watchErr) => {
            if (watchErr.code === 1) {
              setSharingLocally(false);
              setGeoMessage('Location permission was revoked. Use manual stage updates below.');
              reportPermissionState('denied');
            }
          },
          {
            enableHighAccuracy: true,
            maximumAge: 15000,
            timeout: 15000,
          }
        );
      },
      (geoErr) => {
        setSharingLocally(false);
        const state = geoErr.code === 1 ? 'denied' : 'unavailable';
        reportPermissionState(state);
        setGeoMessage(
          geoErr.code === 1
            ? 'Location permission was denied. You can still update your pickup stage manually below.'
            : 'Unable to acquire GPS fix right now. Use manual stage updates below.'
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
    );
  };

  const stopLocationSharing = async () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setSharingLocally(false);
    try {
      await api.post(`/v1/community/ngo/requests/${id}/location/stop`, {});
      setGeoMessage('Location sharing stopped.');
      await loadCollection();
    } catch (err: any) {
      setError(err.message || 'Failed to stop sharing');
    }
  };

  const handleStageUpdate = async (stage: string) => {
    if (isUpdatingStage) return;
    setError(null);
    setIsUpdatingStage(true);
    try {
      await api.patch(`/v1/community/ngo/requests/${id}/stage`, { stage });
      setSuccess(`Updated stage to ${stage.replace(/_/g, ' ')}.`);
      await loadCollection();
    } catch (err: any) {
      setError(err.message || 'Failed to update stage');
    } finally {
      setIsUpdatingStage(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isConfirmingHandover) return;
    setError(null);
    setIsConfirmingHandover(true);
    try {
      const endpoint = isNgo
        ? `/v1/community/ngo/requests/${id}/confirm-receipt`
        : `/v1/community/requests/${id}/confirm-handover`;
      await api.post(endpoint, { collectedQuantity: Number(collectedQty) });
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setSharingLocally(false);
      setSuccess(isNgo ? 'Receipt confirmed! Collection status updated.' : 'Handover confirmed! Collection status updated.');
      await loadCollection();
    } catch (err: any) {
      setError(err.message || 'Failed to confirm handover');
    } finally {
      setIsConfirmingHandover(false);
    }
  };

  if (loading) return <div className="h-64 bg-white border border-gray-200 rounded-xl animate-pulse" />;
  if (!collection) {
    return (
      <div className="space-y-4">
        <Link
          to={isNgo ? '/ngo/pickups' : '/app/community'}
          className="inline-flex items-center gap-1 text-xs font-semibold text-forest-700 hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to {isNgo ? 'Pickups' : 'Community Connect'}
        </Link>
        <Alert variant="danger">
          {error || 'Collection transaction not found or access denied'}.
        </Alert>
        {sessionMismatch && (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="primary"
              onClick={async () => {
                const res = await api.post<{ user: any; organizations: any[] }>('/v1/auth/demo-login', {
                  persona: isNgo ? 'ngo_verified' : 'restaurant_owner',
                });
                login(res.user, res.organizations);
                navigate(isNgo ? `/ngo/collections/${id}` : `/app/community/collections/${id}`);
              }}
            >
              Restore {isNgo ? 'Hope Community Kitchen (NGO)' : 'Green Valley Bistro (Restaurant)'} Session
            </Button>
          </div>
        )}
        {fallbackPickups.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Active Sample Pickups Available Now</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {fallbackPickups.map((p) => (
                <Button
                  key={p.id}
                  size="sm"
                  variant="primary"
                  onClick={() => navigate(isNgo ? `/ngo/collections/${p.id}` : `/app/community/collections/${p.id}`)}
                >
                  Open {p.foodName} ({p.status.replace(/_/g, ' ')})
                </Button>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    );
  }

  const activeIdx = COLLECTION_STAGE_INDEX[collection.status] ?? 2;
  const stageTimestamps: Record<number, string | undefined> = {
    0: collection.listing?.publishedAt || collection.createdAt,
    1: collection.listing?.publishedAt || collection.createdAt,
  };
  for (const ev of collection.auditTrail || []) {
    const idx = COLLECTION_STAGE_INDEX[ev.status];
    if (typeof idx === 'number' && !stageTimestamps[idx]) {
      stageTimestamps[idx] = ev.at;
    }
  }

  const isCompletedCollection = ['collected', 'partially_collected', 'completed'].includes(collection.status);
  const canConfirmHandover =
    (isActiveStage || ['collected', 'partially_collected'].includes(collection.status)) &&
    ((isNgo && !collection.ngoReceiptConfirmed) || (!isNgo && !collection.restaurantHandoverConfirmed));
  const currentActiveOrderIdx = ACTIVE_STAGE_ORDER.indexOf(collection.status);

  const approvedQty = Number(collection.approvedQuantity || collection.requestedQuantity || 0);
  const actualCollected = Number(collection.collectedQuantity || 0);
  const remainingUncollected = Math.max(0, Number((approvedQty - actualCollected).toFixed(2)));
  const handoverStatusLabel =
    collection.restaurantHandoverConfirmed && collection.ngoReceiptConfirmed
      ? 'Both Restaurant & NGO Confirmed'
      : collection.restaurantHandoverConfirmed
      ? 'Restaurant Confirmed (Awaiting NGO)'
      : collection.ngoReceiptConfirmed
      ? 'NGO Confirmed (Awaiting Restaurant)'
      : 'Awaiting Handover Confirmation';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to={isNgo ? '/ngo/pickups' : '/app/community'}
            className="inline-flex items-center gap-1 text-xs font-semibold text-forest-700 hover:underline mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to {isNgo ? 'Pickups' : 'Community Connect'}
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">
            {collection.foodName}
          </h1>
          <p className="text-xs text-gray-500">
            {collection.restaurantName} &rarr; {collection.ngoName} &bull; Approved:{' '}
            <strong>{collection.approvedQuantity || collection.requestedQuantity} {collection.unit}</strong>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={['collected', 'completed'].includes(collection.status) ? 'success' : 'warning'}>
            Stage: {collection.status.replace(/_/g, ' ').toUpperCase()}
          </Badge>
          <Badge variant={collection.tracking?.isLocationSharingActive || collection.demoTracking?.enabled ? 'info' : 'neutral'}>
            {collection.tracking?.isLocationSharingActive
              ? collection.locationFreshness === 'stale'
                ? 'GPS: Stale (>10m)'
                : 'GPS: Sharing Active'
              : collection.demoTracking?.enabled
              ? 'DEMO GPS — SIMULATED LOCATION'
              : collection.tracking?.locationPermissionState === 'denied'
              ? 'GPS: Permission Denied'
              : collection.tracking?.locationPermissionState === 'unavailable'
              ? 'GPS: Unavailable'
              : collection.tracking?.stoppedAt
              ? 'GPS: Sharing Stopped'
              : 'GPS: Not Shared (Manual Stage)'}
          </Badge>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}
      {geoMessage && <Alert variant="info">{geoMessage}</Alert>}

      {/* TOP: Swiggy/Zomato-Style Live Status, ETA & Distance Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-white border border-gray-200 shadow-2xs">
          <span className="text-[10px] uppercase font-bold tracking-wider text-gray-500 block">Collection Status</span>
          <span className="text-sm font-bold text-charcoal-900 mt-1 block">
            {collection.status.replace(/_/g, ' ').toUpperCase()}
          </span>
          <span className="text-[11px] text-gray-500 block mt-0.5">{handoverStatusLabel}</span>
        </div>

        <div className="p-3.5 rounded-xl bg-white border border-gray-200 shadow-2xs">
          <span className="text-[10px] uppercase font-bold tracking-wider text-gray-500 block">Estimated Arrival</span>
          <span className="text-sm font-bold text-forest-800 mt-1 block">
            {collection.tracking?.isLocationSharingActive
              ? collection.routeInfo?.available && collection.routeInfo.estimatedMinutes != null
                ? `~${collection.routeInfo.estimatedMinutes} min (approx.)`
                : 'ETA unavailable'
              : collection.demoTracking?.enabled
              ? `~${collection.demoTracking.waypoints?.[0]?.estimatedMinutes ?? 7} min (simulated)`
              : 'Waiting for GPS'}
          </span>
          <span className="text-[11px] text-gray-500 block mt-0.5">
            {collection.tracking?.isLocationSharingActive
              ? 'Real GPS Mode'
              : collection.demoTracking?.enabled
              ? 'DEMO SIMULATION'
              : 'Manual Stage Mode'}
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-white border border-gray-200 shadow-2xs">
          <span className="text-[10px] uppercase font-bold tracking-wider text-gray-500 block">Distance Remaining</span>
          <span className="text-sm font-bold text-charcoal-900 mt-1 block">
            {collection.tracking?.isLocationSharingActive
              ? collection.routeInfo?.available && collection.routeInfo.distanceKm != null
                ? `${collection.routeInfo.distanceKm} km (road)`
                : typeof collection.tracking.distanceToRestaurantKm === 'number'
                ? `~${collection.tracking.distanceToRestaurantKm} km (straight-line)`
                : 'Calculating...'
              : collection.demoTracking?.enabled
              ? `${collection.demoTracking.waypoints?.[0]?.distanceRemainingKm ?? 1.92} km (simulated)`
              : 'Not shared'}
          </span>
          <span className="text-[11px] text-gray-500 block mt-0.5">
            {collection.listing?.pickupLocation?.area || collection.listing?.pickupLocation?.city || 'Pickup point'}
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-white border border-gray-200 shadow-2xs">
          <span className="text-[10px] uppercase font-bold tracking-wider text-gray-500 block">Last Updated</span>
          <span className="text-sm font-bold text-charcoal-900 mt-1 block">
            {collection.tracking?.latestLocation?.updatedAt
              ? formatDateTime(collection.tracking.latestLocation.updatedAt, tz)
              : formatDateTime(collection.updatedAt || collection.createdAt, tz)}
          </span>
          <span className="text-[11px] text-gray-500 block mt-0.5">
            {collection.restaurantName} &rarr; {collection.ngoName}
          </span>
        </div>
      </div>

      {/* CENTRE: Large Interactive Mapbox Geographical Map */}
      <CollectionMap
        restaurantName={collection.restaurantName}
        pickupLocation={collection.listing?.pickupLocation}
        ngoName={collection.ngoName}
        ngoDestination={collection.ngoDestination}
        locationFreshness={collection.locationFreshness}
        demoTracking={collection.demoTracking}
        routeInfo={collection.routeInfo}
        tracking={collection.tracking}
        currentStatus={collection.status}
        timeZone={tz}
        mapboxToken={collection.mapboxPublicToken}
      />

      {/* BOTTOM: 11-Stage Connected Collection Journey & Handover Summary */}
      <Card>
        <CardHeader><CardTitle>Live Collection Journey</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <CollectionTimeline
            currentStageIndex={activeIdx}
            stageTimestamps={stageTimestamps}
            statusLabel={collection.status.replace(/_/g, ' ').toUpperCase()}
            timeZone={tz}
          />

          {/* Handover & Partial Collection Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-3 border-t border-gray-100 text-xs">
            <div className="p-2.5 rounded-lg bg-gray-50 border border-gray-200">
              <span className="text-[10px] uppercase text-gray-500 font-semibold block">Requested</span>
              <span className="font-bold text-charcoal-900">{collection.requestedQuantity} {collection.unit}</span>
            </div>
            <div className="p-2.5 rounded-lg bg-forest-50/70 border border-forest-200">
              <span className="text-[10px] uppercase text-forest-800 font-semibold block">Approved</span>
              <span className="font-bold text-forest-900">{approvedQty} {collection.unit}</span>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200">
              <span className="text-[10px] uppercase text-emerald-800 font-semibold block">Collected</span>
              <span className="font-bold text-emerald-900">{actualCollected} {collection.unit}</span>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200">
              <span className="text-[10px] uppercase text-amber-800 font-semibold block">Remaining</span>
              <span className="font-bold text-amber-900">{remainingUncollected} {collection.unit}</span>
            </div>
            <div className="p-2.5 rounded-lg bg-white border border-gray-200 col-span-2 sm:col-span-1">
              <span className="text-[10px] uppercase text-gray-500 font-semibold block">Handover Status</span>
              <span className="font-semibold text-charcoal-900">{handoverStatusLabel}</span>
            </div>
          </div>
          {collection.listing && (
            <div className="text-[11px] text-gray-600 pt-1">
              Listing Totals: Original <strong>{collection.listing.quantityAvailable} {collection.unit}</strong> &bull; Remaining on Listing{' '}
              <strong>{collection.listing.quantityRemaining} {collection.unit}</strong>
            </div>
          )}
        </CardContent>
      </Card>

      {/* NGO Live Tracking & Stage Controls */}
      {isNgo && isActiveStage && (
        <Card className="border-emerald-200">
          <CardHeader><CardTitle>NGO Pickup &amp; Location Controls</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <p className="text-xs text-gray-600">
              Clicking <strong>Start Live Location Sharing</strong> requests browser GPS permission so the restaurant participating in this pickup can see your live location. Sharing stops automatically upon completion or cancellation.
            </p>
            {collection.pickupInstructions && (
              <div className="p-2.5 rounded-lg bg-forest-50 border border-forest-200 text-xs text-forest-900">
                <strong>Pickup Instructions:</strong> {collection.pickupInstructions}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {!collection.tracking?.isLocationSharingActive && !sharingLocally ? (
                <Button size="sm" onClick={startLocationSharing}>
                  <Radio className="w-4 h-4 mr-1.5" /> Start Live Location Sharing
                </Button>
              ) : (
                <>
                  <Button size="sm" variant="outline" onClick={startLocationSharing}>
                    <Radio className="w-4 h-4 mr-1.5" /> Refresh GPS Now
                  </Button>
                  <Button size="sm" variant="danger" onClick={stopLocationSharing}>
                    <Square className="w-3.5 h-3.5 mr-1.5" /> Stop Sharing
                  </Button>
                </>
              )}
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-100">
              <Button
                size="sm"
                variant="outline"
                disabled={isUpdatingStage || currentActiveOrderIdx >= ACTIVE_STAGE_ORDER.indexOf('ngo_preparing')}
                onClick={() => handleStageUpdate('ngo_preparing')}
              >
                Preparing for Pickup
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={isUpdatingStage || currentActiveOrderIdx >= ACTIVE_STAGE_ORDER.indexOf('en_route')}
                onClick={() => handleStageUpdate('en_route')}
              >
                <MapPin className="w-3.5 h-3.5 mr-1" /> En Route
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={isUpdatingStage || currentActiveOrderIdx >= ACTIVE_STAGE_ORDER.indexOf('arrived')}
                onClick={() => handleStageUpdate('arrived')}
              >
                Arrived at Restaurant
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={isUpdatingStage || currentActiveOrderIdx >= ACTIVE_STAGE_ORDER.indexOf('handover_in_progress')}
                onClick={() => handleStageUpdate('handover_in_progress')}
              >
                Handover in Progress
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Handover / Receipt Confirmation */}
      {canConfirmHandover && (
          <Card className="border-forest-200">
            <CardHeader>
              <CardTitle>{isNgo ? 'Confirm Food Receipt' : 'Confirm Food Handover'}</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleConfirm} className="flex flex-col sm:flex-row gap-3 items-end">
                <Input
                  label={`Actual Collected Quantity (${collection.unit}, max ${approvedQty})`}
                  type="number"
                  step="any"
                  min="0.01"
                  max={approvedQty || undefined}
                  required
                  value={collectedQty}
                  onChange={(e) => setCollectedQty(e.target.value)}
                />
                <Button type="submit" size="sm" isLoading={isConfirmingHandover} disabled={isConfirmingHandover}>
                  <CheckCircle2 className="w-4 h-4 mr-1.5" />
                  {isNgo ? 'Confirm Receipt' : 'Confirm Handover'}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

      {isCompletedCollection && (
        <Alert
          variant="success"
          title={
            collection.status === 'partially_collected'
              ? 'Partial Collection Completed'
              : 'Collection Handover Completed'
          }
        >
          {actualCollected} {collection.unit} recorded as collected. {handoverStatusLabel}.
        </Alert>
      )}

      {/* Audit Timeline */}
      <Card>
        <CardHeader><CardTitle>Activity Timeline</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-xs">
          {(collection.auditTrail || []).map((ev: any, idx: number) => (
            <div key={idx} className="p-2.5 rounded bg-gray-50 border border-gray-200 flex justify-between">
              <span><strong>{ev.status.replace(/_/g, ' ').toUpperCase()}</strong> &bull; {ev.note}</span>
              <span className="text-gray-400">{formatDateTime(ev.at, tz)}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
