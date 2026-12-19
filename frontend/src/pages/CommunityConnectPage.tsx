import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  HandHeart,
  Plus,
  MapPin,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  Radio,
  Navigation,
  SlidersHorizontal,
  CalendarClock,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Textarea } from '../components/ui/Textarea';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { Tabs } from '../components/ui/Tabs';
import { Modal } from '../components/ui/Modal';
import { StatCard } from '../components/ui/StatCard';
import { EmptyState } from '../components/ui/EmptyState';
import { PermissionGate } from '../components/ui/PermissionGate';
import { WorkflowStepper } from '../components/ui/WorkflowStepper';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { CollectionTimeline } from '../components/community/CollectionTimeline';
import { CollectionMap } from '../components/community/CollectionMap';

const TRACKER_STAGES = [
  'Food Published',
  'NGOs Notified',
  'Waiting for NGO Response',
  'NGO Requested Food',
  'Restaurant Approval',
  'Pickup Scheduled',
  'NGO Preparing for Pickup',
  'NGO En Route',
  'NGO Arrived',
  'Handover in Progress',
  'Collection Completed',
];

export default function CommunityConnectPage() {
  const { activeOrg } = useAuth();
  const tz = activeOrg?.timezone || 'Asia/Kolkata';

  const [tab, setTab] = useState('operations');
  const [overview, setOverview] = useState<any | null>(null);
  const [listings, setListings] = useState<any[]>([]);
  const [ngos, setNgos] = useState<any[]>([]);
  const [ngoNotice, setNgoNotice] = useState('');
  const [requests, setRequests] = useState<any[]>([]);
  const [impact, setImpact] = useState<any | null>(null);
  const [adminNgos, setAdminNgos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Publish Surplus Modal
  const [isPublishOpen, setIsPublishOpen] = useState(false);
  const [publishStep, setPublishStep] = useState(0);
  const [foodName, setFoodName] = useState('');
  const [foodCategory, setFoodCategory] = useState('Cooked Meals');
  const [description, setDescription] = useState('');
  const [quantityAvailable, setQuantityAvailable] = useState('');
  const [unit, setUnit] = useState('portions');
  const [estimatedServings, setEstimatedServings] = useState('');
  const [preparedAt, setPreparedAt] = useState(new Date().toISOString().slice(0, 16));
  const [availableUntil, setAvailableUntil] = useState(new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 16));
  const [address, setAddress] = useState(activeOrg?.location?.address || '');
  const [city, setCity] = useState(activeOrg?.location?.city || 'Bengaluru');
  const [area, setArea] = useState('');
  const [storageInfo, setStorageInfo] = useState('Hot-held in insulated containers');
  const [handlingInfo, setHandlingInfo] = useState('Bring food-grade insulated containers');
  const [collectionInstructions, setCollectionInstructions] = useState('Rear service gate');
  const [contactPerson, setContactPerson] = useState('');
  const [dietaryType, setDietaryType] = useState<'veg' | 'non_veg' | 'vegan' | 'mixed'>('veg');
  const [allergens, setAllergens] = useState('');
  const [packaging, setPackaging] = useState('');
  const [qualityNotes, setQualityNotes] = useState('');
  const [operatorReviewed, setOperatorReviewed] = useState(false);

  // Propose / Reject / Schedule Modals
  const [proposeReq, setProposeReq] = useState<any | null>(null);
  const [proposeQty, setProposeQty] = useState('');
  const [proposeTime, setProposeTime] = useState('');
  const [proposeInstructions, setProposeInstructions] = useState('');

  const [rejectReq, setRejectReq] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [scheduleReq, setScheduleReq] = useState<any | null>(null);
  const [scheduleTime, setScheduleTime] = useState('');
  const [scheduleInstructions, setScheduleInstructions] = useState('');
  const [demoMapPreview, setDemoMapPreview] = useState<any | null>(null);
  const [loadingMapPreview, setLoadingMapPreview] = useState(false);

  const openDemoMapPreview = async (listingId: string) => {
    setLoadingMapPreview(true);
    setError(null);
    try {
      const res = await api.get<{ data: any }>(`/v1/community/demo-map-preview/${listingId}`);
      setDemoMapPreview(res.data);
    } catch (err: any) {
      setError(err.message || 'Unable to load demo map preview');
    } finally {
      setLoadingMapPreview(false);
    }
  };

  const [ngoSearch, setNgoSearch] = useState('');
  const [listingStateFilter, setListingStateFilter] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, ls, ng, rq, imp] = await Promise.all([
        api.get<{ data: any }>('/v1/community/restaurant/overview'),
        api.get<{ data: any[] }>('/v1/community/listings'),
        api.get<{ data: any[]; locationNotice: string }>(
          `/v1/community/nearby-ngos${ngoSearch ? `?search=${encodeURIComponent(ngoSearch)}` : ''}`
        ),
        api.get<{ data: any[] }>('/v1/community/restaurant/requests'),
        api.get<{ data: any }>('/v1/community/restaurant/impact'),
      ]);
      setOverview(ov.data);
      setListings(ls.data || []);
      setNgos(ng.data || []);
      setNgoNotice(ng.locationNotice || '');
      setRequests(rq.data || []);
      setImpact(imp.data);

      if (activeOrg?.role === 'owner' || activeOrg?.role === 'admin') {
        const adm = await api.get<{ data: any[] }>('/v1/community/admin/ngos');
        setAdminNgos(adm.data || []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load Community Connect data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [ngoSearch]);

  const handleCreateListing = async (publishNow: boolean) => {
    setError(null);
    setSuccess(null);
    try {
      await api.post('/v1/community/listings', {
        foodName,
        foodCategory,
        description,
        quantityAvailable: Number(quantityAvailable),
        unit,
        estimatedServings: estimatedServings ? Number(estimatedServings) : undefined,
        preparedAt: new Date(preparedAt).toISOString(),
        availableUntil: new Date(availableUntil).toISOString(),
        pickupLocation: { address, city, area },
        storageInfo,
        handlingInfo,
        collectionInstructions,
        contactPerson,
        dietaryType,
        allergens,
        packaging,
        qualityNotes,
        operatorReviewed,
        publishNow,
      });
      setIsPublishOpen(false);
      setFoodName('');
      setQuantityAvailable('');
      setOperatorReviewed(false);
      setSuccess(
        publishNow
          ? 'Surplus listing published and matching verified NGOs notified.'
          : 'Surplus listing saved as draft.'
      );
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to save listing');
    }
  };

  const handleApproveDirect = async (id: string, qty: number) => {
    setError(null);
    setSuccess(null);
    try {
      await api.patch(`/v1/community/requests/${id}/respond`, {
        decision: 'approve',
        approvedQuantity: qty,
      });
      setSuccess('Request approved — Pickup Scheduling Required. NGO has been notified.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to approve request');
    }
  };

  const handleProposeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proposeReq) return;
    setError(null);
    try {
      await api.patch(`/v1/community/requests/${proposeReq.id}/respond`, {
        decision: 'approve',
        approvedQuantity: Number(proposeQty),
        scheduledPickupTime: proposeTime ? new Date(proposeTime).toISOString() : undefined,
        pickupInstructions: proposeInstructions,
      });
      setProposeReq(null);
      setSuccess('Updated quantity & pickup proposal approved and sent to NGO.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to submit proposal');
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectReq) return;
    setError(null);
    try {
      await api.patch(`/v1/community/requests/${rejectReq.id}/respond`, {
        decision: 'reject',
        rejectionReason: rejectReason || 'Unable to fulfill at this time',
      });
      setRejectReq(null);
      setRejectReason('');
      setSuccess('Request declined and NGO notified.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to reject request');
    }
  };

  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleReq) return;
    setError(null);
    try {
      await api.patch(`/v1/community/requests/${scheduleReq.id}/schedule`, {
        scheduledPickupTime: new Date(scheduleTime).toISOString(),
        pickupInstructions: scheduleInstructions,
      });
      setScheduleReq(null);
      setSuccess('Pickup scheduled and NGO notified.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to schedule pickup');
    }
  };

  const handleVerifyNgo = async (ngoOrgId: string, verificationStatus: 'verified' | 'rejected' | 'suspended') => {
    setError(null);
    try {
      await api.patch(`/v1/community/admin/ngos/${ngoOrgId}/verify`, {
        verificationStatus,
        verificationNotes: `Reviewed by ${activeOrg?.name}`,
      });
      setSuccess(`NGO status updated to ${verificationStatus}.`);
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to update NGO verification');
    }
  };

  const liveTrackerCards = overview?.liveTrackerCards || [];
  const historyCollections = requests.filter((r) => ['collected', 'partially_collected', 'completed'].includes(r.status));
  const filteredListings = listingStateFilter
    ? listings.filter((l) => l.operationalState === listingStateFilter)
    : listings;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 block">
            Pillar 2 &bull; Collection Operations Centre
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">Community Connect</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Follow every published surplus listing from notification through NGO acceptance, pickup, and handover.
          </p>
        </div>
        <PermissionGate permission="community:publish">
          <Button size="sm" onClick={() => setIsPublishOpen(true)}>
            <Plus className="w-4 h-4 mr-1.5" />
            Publish Surplus Food
          </Button>
        </PermissionGate>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      {/* 6 Prominent Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatCard label="Available Food" value={overview?.availableFoodCount ?? 0} tone="forest" />
        <StatCard label="Incoming Requests" value={overview?.incomingRequestsCount ?? 0} tone="amber" />
        <StatCard label="Awaiting Approval" value={overview?.awaitingApprovalCount ?? 0} tone="amber" />
        <StatCard label="Pickup Scheduled" value={overview?.pickupScheduledCount ?? 0} tone="sky" />
        <StatCard label="Being Collected" value={overview?.currentlyBeingCollectedCount ?? 0} tone="sky" />
        <StatCard label="Completed" value={overview?.completedCollectionsCount ?? 0} tone="forest" />
      </div>

      <Tabs
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'operations', label: 'Live Food Collection Tracker', count: liveTrackerCards.length },
          { id: 'listings', label: 'All Surplus Listings', count: listings.length },
          { id: 'history', label: 'Collection History', count: historyCollections.length },
          { id: 'ngos', label: 'Nearby NGOs', count: ngos.length },
          { id: 'impact', label: 'Impact & Verification' },
        ]}
      />

      {loading ? (
        <div className="h-48 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : tab === 'operations' ? (
        liveTrackerCards.length === 0 ? (
          <EmptyState
            icon={HandHeart}
            title="No published surplus food listings right now"
            description="Publish reviewed surplus food to notify nearby verified NGOs and track the collection journey here."
            actionLabel="Publish Surplus Food"
            onAction={() => setIsPublishOpen(true)}
          />
        ) : (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-charcoal-900">
                Live Food Collection Tracker ({liveTrackerCards.length})
              </h2>
              <span className="text-xs text-gray-500">
                Every active published listing remains visible until completed, expired, or cancelled.
              </span>
            </div>

            {liveTrackerCards.map((card: any) => {
              const activeReqs = card.requests || [];
              const stageIdx = card.trackerStageIndex ?? 2;
              const stageTs = card.stageTimestamps || {};

              return (
                <Card key={card.id} className="border-emerald-200 shadow-sm overflow-hidden">
                  <CardContent className="p-5 space-y-4">
                    {/* Top Row: Food Info + Status + Quantities */}
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="flex items-start gap-4">
                        {card.photoDocumentIds?.[0] && (
                          <img
                            src={`/api/v1/documents/${card.photoDocumentIds[0]}/download`}
                            alt={card.foodName}
                            className="w-16 h-16 rounded-lg object-cover border border-gray-200 shrink-0"
                          />
                        )}
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-lg font-bold text-charcoal-900">{card.foodName}</h3>
                            <Badge variant="neutral">{card.foodCategory}</Badge>
                            <Badge variant={stageIdx >= 4 ? 'success' : stageIdx === 3 ? 'warning' : 'neutral'}>
                              {card.trackerStatusLabel}
                            </Badge>
                          </div>
                          <p className="text-xs text-gray-600">
                            {card.restaurantName} &bull; {card.pickupLocation?.area ? `${card.pickupLocation.area}, ` : ''}
                            {card.pickupLocation?.city}
                          </p>
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-700 pt-0.5">
                            <span>
                              Available: <strong>{card.quantityAvailable} {card.unit}</strong>
                            </span>
                            <span>
                              Remaining: <strong>{card.quantityRemaining} {card.unit}</strong>
                            </span>
                            <span>
                              Verified NGOs Notified: <strong>{card.notifiedNgosCount}</strong>
                            </span>
                            <span>
                              NGO Requests Received: <strong>{card.requestsCount}</strong>
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-gray-500">
                            <span>Published: {formatDateTime(card.publishedAt, tz)}</span>
                            <span>Deadline: {formatDateTime(card.availableUntil, tz)}</span>
                            <span>Latest activity: {formatDateTime(card.latestActivityAt, tz)}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 11-Stage Connected Journey Timeline */}
                    <div className="pt-2 border-t border-gray-100">
                      <CollectionTimeline
                        currentStageIndex={stageIdx}
                        stageTimestamps={stageTs}
                        statusLabel={card.trackerStatusLabel}
                        timeZone={tz}
                      />
                    </div>

                    {/* Interactive NGO Request / Waiting Status Section */}
                    {activeReqs.length === 0 ? (
                      <div className="p-3.5 rounded-lg bg-gray-50 border border-dashed border-gray-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 text-gray-700">
                          <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>
                            <strong>Waiting for NGO response.</strong>{' '}
                            {card.notifiedNgosCount > 0
                              ? `${card.notifiedNgosCount} matching verified NGO(s) have been notified.`
                              : 'Visible to verified NGOs in your city/service area.'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {(activeOrg?.name?.includes('[Sample') || activeOrg?.slug?.includes('demo') || card.restaurantName?.includes('[Sample')) && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={loadingMapPreview}
                              onClick={() => openDemoMapPreview(card.id || card.listingId)}
                            >
                              <Navigation className="w-3.5 h-3.5 mr-1 text-forest-700" />
                              Live Map (Demo)
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={async () => {
                              await api.patch(`/v1/community/listings/${card.id}`, { action: 'cancel' });
                              setSuccess('Listing cancelled.');
                              await loadData();
                            }}
                          >
                            Cancel Listing
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {activeReqs.map((r: any) => (
                          <div
                            key={r.id}
                            className="p-3.5 rounded-lg bg-emerald-50/40 border border-emerald-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                          >
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-sm text-charcoal-900">{r.ngoName}</span>
                                <Badge variant="success">{r.ngoVerificationStatus}</Badge>
                                <Badge variant="warning">{r.status.replace(/_/g, ' ').toUpperCase()}</Badge>
                                {r.tracking?.isLocationSharingActive && (
                                  <Badge variant="success" className="flex items-center gap-1">
                                    <Radio className="w-3 h-3 animate-pulse" />
                                    Live GPS ({typeof r.tracking.distanceToRestaurantKm === 'number' ? `${r.tracking.distanceToRestaurantKm} km` : 'Active'})
                                  </Badge>
                                )}
                              </div>
                              <p className="text-gray-700">
                                Requested: <strong>{r.requestedQuantity} {r.unit}</strong>
                                {r.approvedQuantity ? ` • Approved: ${r.approvedQuantity} ${r.unit}` : ''}
                                {' '}• Pickup: {formatDateTime(r.scheduledPickupTime || r.preferredPickupTime, tz)}
                              </p>
                              {r.ngoNotes && <p className="text-gray-500">NGO Note: {r.ngoNotes}</p>}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {['requested', 'under_review'].includes(r.status) && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    onClick={() => handleApproveDirect(r.id, r.requestedQuantity)}
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Approve Request
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      setProposeReq(r);
                                      setProposeQty(String(r.requestedQuantity));
                                      setProposeTime(new Date(r.preferredPickupTime).toISOString().slice(0, 16));
                                      setProposeInstructions(card.collectionInstructions || '');
                                    }}
                                  >
                                    <SlidersHorizontal className="w-3.5 h-3.5 mr-1" /> Propose Qty / Time
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => {
                                      setRejectReq(r);
                                      setRejectReason('');
                                    }}
                                  >
                                    <XCircle className="w-3.5 h-3.5 mr-1 text-red-600" /> Reject
                                  </Button>
                                </>
                              )}

                              {r.status === 'approved' && (
                                <Button
                                  size="sm"
                                  variant="primary"
                                  onClick={() => {
                                    setScheduleReq(r);
                                    setScheduleTime(new Date(r.preferredPickupTime).toISOString().slice(0, 16));
                                    setScheduleInstructions(r.pickupInstructions || card.collectionInstructions || '');
                                  }}
                                >
                                  <CalendarClock className="w-3.5 h-3.5 mr-1" /> Schedule Pickup
                                </Button>
                              )}

                              <Link to={`/app/community/collections/${r.id}`}>
                                <Button size="sm" variant="outline">
                                  <Navigation className="w-3.5 h-3.5 mr-1" /> Track &amp; Handover
                                </Button>
                              </Link>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : tab === 'listings' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {['', 'Draft', 'Available', 'Requested', 'Reserved', 'Pickup Scheduled', 'Being Collected', 'Completed', 'Expired', 'Cancelled'].map((st) => (
              <button
                key={st || 'all'}
                type="button"
                onClick={() => setListingStateFilter(st)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                  listingStateFilter === st
                    ? 'bg-forest-700 text-white border-forest-700'
                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                }`}
              >
                {st || 'All Listings'}
              </button>
            ))}
          </div>
          {filteredListings.length === 0 ? (
            <EmptyState
              icon={HandHeart}
              title="No listings in this state"
              description="Publish reviewed surplus food or clear your status filter."
              actionLabel="Publish Surplus Food"
              onAction={() => setIsPublishOpen(true)}
            />
          ) : (
            <div className="space-y-3">
              {filteredListings.map((l) => (
                <Card key={l.id}>
                  <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-charcoal-900">{l.foodName}</span>
                        <Badge variant="neutral">{l.foodCategory}</Badge>
                        <Badge variant={l.operationalState === 'Available' || l.operationalState === 'Completed' ? 'success' : 'warning'}>
                          {l.operationalState}
                        </Badge>
                      </div>
                      <p className="text-xs text-gray-600 mt-1">
                        Remaining: <strong>{l.quantityRemaining}</strong> / {l.quantityAvailable} {l.unit} &bull; Deadline: {formatDateTime(l.availableUntil, tz)}
                      </p>
                    </div>
                    {l.status === 'draft' && (
                      <Button
                        size="sm"
                        onClick={async () => {
                          await api.patch(`/v1/community/listings/${l.id}`, { action: 'publish', operatorReviewed: true });
                          await loadData();
                        }}
                      >
                        Review &amp; Publish
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'history' ? (
        historyCollections.length === 0 ? (
          <EmptyState title="No completed collections yet" description="Completed and partially collected handovers move here automatically." />
        ) : (
          <div className="space-y-3">
            {historyCollections.map((r) => (
              <Card key={r.id}>
                <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-charcoal-900">{r.foodName}</span>
                      <Badge variant="success">{r.status.replace(/_/g, ' ').toUpperCase()}</Badge>
                    </div>
                    <p className="text-gray-600 mt-1">
                      NGO: {r.ngoName} &bull; Collected: <strong>{r.collectedQuantity ?? r.approvedQuantity} {r.unit}</strong> &bull; {formatDateTime(r.restaurantConfirmedAt || r.updatedAt, tz)}
                    </p>
                  </div>
                  <Link to={`/app/community/collections/${r.id}`}>
                    <Button size="sm" variant="ghost">View Details</Button>
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : tab === 'ngos' ? (
        <div className="space-y-4">
          {ngoNotice && <Alert variant="info">{ngoNotice}</Alert>}
          <Input placeholder="Search verified NGOs by name, city, or area..." value={ngoSearch} onChange={(e) => setNgoSearch(e.target.value)} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ngos.map((n) => (
              <Card key={n.id}>
                <CardContent className="p-4 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-charcoal-900">{n.name}</span>
                    <Badge variant="success">VERIFIED</Badge>
                  </div>
                  <div className="text-gray-600 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{n.city} ({(n.serviceAreas || []).join(', ')})</span>
                    {n.distanceKm !== null && <span className="ml-auto font-mono font-bold text-forest-700">{n.distanceKm} km away</span>}
                  </div>
                  <div className="text-gray-500">Capacity: {n.collectionCapacityKg} kg &bull; Hours: {n.operatingHours || 'Flexible'}</div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <StatCard label="Surplus Published (Units)" value={impact?.totalPublishedQuantity ?? 0} tone="sky" />
            <StatCard label="Approved / Reserved" value={impact?.totalApprovedQuantity ?? 0} tone="amber" />
            <StatCard label="Confirmed Collected" value={impact?.totalCollectedQuantity ?? 0} tone="forest" />
            <StatCard label="Confirmed Distributed" value={impact?.totalDistributedQuantity ?? 0} tone="forest" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              label="Completed Handovers"
              value={impact?.completedHandoversCount ?? 0}
              subtext={`${impact?.fullCollectionsCount ?? 0} full • ${impact?.partialCollectionsCount ?? 0} partial`}
              tone="forest"
            />
            <StatCard label="Participating NGOs" value={impact?.participatingNgosCount ?? 0} tone="sky" />
            <StatCard
              label="Collection Completion Rate"
              value={impact?.collectionCompletionRatePct !== null && impact?.collectionCompletionRatePct !== undefined ? `${impact.collectionCompletionRatePct}%` : '—'}
              subtext="Collected / Approved"
              tone="forest"
            />
          </div>
          {impact?.note && <Alert variant="info">{impact.note}</Alert>}

          {(activeOrg?.role === 'owner' || activeOrg?.role === 'admin') && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-forest-700" />
                  <span>NGO Verification Review Queue</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {adminNgos.map((n) => (
                  <div key={n.id} className="p-3 rounded-lg bg-gray-50 border border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-charcoal-900">{n.name}</span>
                      <span className="text-gray-500 ml-2">({n.location?.city || 'Unknown city'})</span>
                      <Badge variant={n.verificationStatus === 'verified' ? 'success' : 'warning'} className="ml-2">
                        {n.verificationStatus}
                      </Badge>
                    </div>
                    <div className="flex gap-2">
                      {n.verificationStatus !== 'verified' && (
                        <Button size="sm" onClick={() => handleVerifyNgo(n.id, 'verified')}>Approve &amp; Verify</Button>
                      )}
                      {n.verificationStatus !== 'rejected' && (
                        <Button size="sm" variant="ghost" onClick={() => handleVerifyNgo(n.id, 'rejected')}>Reject</Button>
                      )}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Guided 3-Step Publish Surplus Modal */}
      <Modal
        isOpen={isPublishOpen}
        onClose={() => {
          setIsPublishOpen(false);
          setPublishStep(0);
        }}
        title="Publish Eligible Surplus Food"
        size="lg"
      >
        <div className="space-y-4">
          <WorkflowStepper
            steps={[
              { id: 'food', label: 'Food & Quantity', description: 'Item, amount & unit' },
              { id: 'pickup', label: 'Timing & Pickup', description: 'Deadline & address' },
              { id: 'review', label: 'Safety Review & Publish', description: 'Preview & confirm' },
            ]}
            currentStepIndex={publishStep}
            onStepClick={setPublishStep}
          />

          {publishStep === 0 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Food Name *"
                  required
                  value={foodName}
                  onChange={(e) => setFoodName(e.target.value)}
                  placeholder="e.g. Vegetable Pulao & Dal"
                />
                <Select
                  label="Food Category *"
                  value={foodCategory}
                  onChange={(e) => setFoodCategory(e.target.value)}
                  options={[
                    { value: 'Cooked Meals', label: 'Cooked Meals' },
                    { value: 'Dry Rations', label: 'Dry Rations' },
                    { value: 'Produce', label: 'Produce' },
                    { value: 'Bakery', label: 'Bakery' },
                    { value: 'Dairy', label: 'Dairy' },
                  ]}
                />
                <Input
                  label="Quantity Available *"
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  value={quantityAvailable}
                  onChange={(e) => setQuantityAvailable(e.target.value)}
                />
                <Input
                  label="Unit *"
                  required
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="portions / kg / packets"
                />
              </div>
              <Textarea
                label="Description & Collection Instructions"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setIsPublishOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={!foodName.trim() || !quantityAvailable || Number(quantityAvailable) <= 0 || !unit.trim()}
                  onClick={() => setPublishStep(1)}
                >
                  Continue to Timing &amp; Pickup
                </Button>
              </div>
            </div>
          )}

          {publishStep === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Prepared At *"
                  type="datetime-local"
                  required
                  value={preparedAt}
                  onChange={(e) => setPreparedAt(e.target.value)}
                />
                <Input
                  label="Available Until *"
                  type="datetime-local"
                  required
                  value={availableUntil}
                  onChange={(e) => setAvailableUntil(e.target.value)}
                />
                <Input
                  label="Pickup Address *"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
                <Input label="City *" required value={city} onChange={(e) => setCity(e.target.value)} />
                <Input
                  label="Storage Info *"
                  required
                  value={storageInfo}
                  onChange={(e) => setStorageInfo(e.target.value)}
                />
                <Input
                  label="Contact Person *"
                  required
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                />
                <Select
                  label="Dietary Classification"
                  value={dietaryType}
                  onChange={(e) => setDietaryType(e.target.value as any)}
                  options={[
                    { value: 'veg', label: 'Vegetarian' },
                    { value: 'non_veg', label: 'Non-Vegetarian' },
                    { value: 'vegan', label: 'Vegan' },
                    { value: 'mixed', label: 'Mixed' },
                  ]}
                />
                <Input
                  label="Known Allergens"
                  placeholder="e.g. Dairy, Nuts, Gluten, None"
                  value={allergens}
                  onChange={(e) => setAllergens(e.target.value)}
                />
                <Input
                  label="Packaging Details"
                  placeholder="e.g. Sealed food-grade trays"
                  value={packaging}
                  onChange={(e) => setPackaging(e.target.value)}
                />
                <Input
                  label="Pickup Instructions"
                  value={collectionInstructions}
                  onChange={(e) => setCollectionInstructions(e.target.value)}
                />
              </div>
              <Input
                label="Quality &amp; Handling Notes"
                placeholder="Temperature, freshness & handling notes..."
                value={qualityNotes}
                onChange={(e) => setQualityNotes(e.target.value)}
              />
              <div className="flex justify-between gap-2">
                <Button type="button" variant="outline" onClick={() => setPublishStep(0)}>
                  Back
                </Button>
                <Button
                  type="button"
                  disabled={!address.trim() || !city.trim() || !storageInfo.trim() || !contactPerson.trim()}
                  onClick={() => setPublishStep(2)}
                >
                  Preview &amp; Safety Review
                </Button>
              </div>
            </div>
          )}

          {publishStep === 2 && (
            <div className="space-y-4">
              <Alert variant="warning">
                FreshLoop does not automatically declare food safe to eat. You are responsible for reviewing storage,
                temperature, and handling eligibility before publishing.
              </Alert>
              <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 text-xs space-y-1">
                <div>
                  Listing Preview: <strong>{foodName}</strong> ({foodCategory}) &mdash;{' '}
                  <strong>
                    {quantityAvailable} {unit}
                  </strong>
                </div>
                <div>
                  Pickup: {address}, {city} &bull; Contact: {contactPerson}
                </div>
                <div className="text-gray-600">Storage: {storageInfo}</div>
              </div>
              <label className="flex items-start gap-2 text-xs text-charcoal-800 bg-forest-50 p-3 rounded-lg border border-forest-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={operatorReviewed}
                  onChange={(e) => setOperatorReviewed(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I confirm our kitchen team has reviewed this listing’s preparation time, storage conditions, and local
                  food-safety eligibility requirements.
                </span>
              </label>
              <div className="flex justify-between gap-2">
                <Button type="button" variant="outline" onClick={() => setPublishStep(1)}>
                  Back
                </Button>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => handleCreateListing(false)}>
                    Save Draft
                  </Button>
                  <Button type="button" variant="primary" disabled={!operatorReviewed} onClick={() => handleCreateListing(true)}>
                    Confirm &amp; Publish
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Propose Quantity & Pickup Time Modal */}
      <Modal isOpen={Boolean(proposeReq)} onClose={() => setProposeReq(null)} title="Propose Quantity & Pickup Time" size="sm">
        <form onSubmit={handleProposeSubmit} className="space-y-4">
          <Input
            label={`Approved Quantity (${proposeReq?.unit || ''})`}
            type="number"
            step="any"
            required
            value={proposeQty}
            onChange={(e) => setProposeQty(e.target.value)}
          />
          <Input
            label="Proposed Pickup Time"
            type="datetime-local"
            required
            value={proposeTime}
            onChange={(e) => setProposeTime(e.target.value)}
          />
          <Input
            label="Pickup Instructions"
            value={proposeInstructions}
            onChange={(e) => setProposeInstructions(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setProposeReq(null)}>Cancel</Button>
            <Button type="submit">Approve with Proposal</Button>
          </div>
        </form>
      </Modal>

      {/* Reject Request Modal */}
      <Modal isOpen={Boolean(rejectReq)} onClose={() => setRejectReq(null)} title="Reject NGO Request" size="sm">
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          <Input
            label="Rejection Reason (Optional)"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g. Already allocated to another pickup"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setRejectReq(null)}>Cancel</Button>
            <Button type="submit" variant="danger">Confirm Reject</Button>
          </div>
        </form>
      </Modal>

      {/* Schedule Pickup Modal */}
      <Modal isOpen={Boolean(scheduleReq)} onClose={() => setScheduleReq(null)} title="Schedule Pickup" size="sm">
        <form onSubmit={handleScheduleSubmit} className="space-y-4">
          <Input
            label="Pickup Date & Time"
            type="datetime-local"
            required
            value={scheduleTime}
            onChange={(e) => setScheduleTime(e.target.value)}
          />
          <Input
            label="Pickup Instructions"
            value={scheduleInstructions}
            onChange={(e) => setScheduleInstructions(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setScheduleReq(null)}>Cancel</Button>
            <Button type="submit">Confirm Pickup Schedule</Button>
          </div>
        </form>
      </Modal>

      {/* Instant Demo Mapbox Preview Modal */}
      <Modal
        isOpen={Boolean(demoMapPreview)}
        onClose={() => setDemoMapPreview(null)}
        title={`Live Pickup Route Preview: ${demoMapPreview?.foodName || ''}`}
        size="xl"
      >
        {demoMapPreview && (
          <CollectionMap
            restaurantName={demoMapPreview.restaurantName}
            ngoName={demoMapPreview.ngoName}
            pickupLocation={demoMapPreview.pickupLocation}
            routeInfo={demoMapPreview.routeInfo}
            mapboxToken={demoMapPreview.mapboxPublicToken}
            demoTracking={demoMapPreview.demoTracking}
            currentStatus="en_route"
          />
        )}
      </Modal>
    </div>
  );
}
