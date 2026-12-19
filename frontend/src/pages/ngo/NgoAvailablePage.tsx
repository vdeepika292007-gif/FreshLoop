import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Clock, Utensils, Eye, Navigation } from 'lucide-react';
import { Card, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Badge } from '../../components/ui/Badge';
import { Alert } from '../../components/ui/Alert';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { WorkflowStepper } from '../../components/ui/WorkflowStepper';
import { CollectionMap } from '../../components/community/CollectionMap';
import { useAuth } from '../../features/auth/AuthContext';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';

export default function NgoAvailablePage() {
  const { activeOrg } = useAuth();
  const tz = activeOrg?.timezone || 'Asia/Kolkata';

  const [listings, setListings] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [minQty, setMinQty] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [selected, setSelected] = useState<any | null>(null);
  const [requestedQuantity, setRequestedQuantity] = useState('');
  const [preferredPickupTime, setPreferredPickupTime] = useState(new Date(Date.now() + 2 * 3600000).toISOString().slice(0, 16));
  const [ngoNotes, setNgoNotes] = useState('');
  const [confirmStep, setConfirmStep] = useState(false);
  const [submitting, setSubmitting] = useState(false);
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

  const loadData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (category) params.set('category', category);
      const res = await api.get<{ data: any[] }>(`/v1/community/ngo/available?${params.toString()}`);
      setListings(res.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load available listings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [search, category]);

  const handleSubmitRequest = async () => {
    if (!selected || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await api.post('/v1/community/ngo/requests', {
        listingId: selected.id,
        requestedQuantity: Number(requestedQuantity),
        preferredPickupTime: new Date(preferredPickupTime).toISOString(),
        ngoNotes,
      });
      setSelected(null);
      setConfirmStep(false);
      setNgoNotes('');
      setSuccess('Request Submitted! The restaurant has been notified and will review your request.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to submit request');
      setSelected(null);
      setConfirmStep(false);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Food Nearby"
        technicalSubtitle="Available Surplus"
        description="Published surplus food from verified restaurants and hotels in your service area."
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Input placeholder="Search food, restaurant, or area..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          options={[
            { value: '', label: 'All Categories' },
            { value: 'Cooked Meals', label: 'Cooked Meals' },
            { value: 'Dry Rations', label: 'Dry Rations' },
            { value: 'Produce', label: 'Produce' },
            { value: 'Bakery', label: 'Bakery' },
          ]}
        />
        <Input
          type="number"
          min="0"
          placeholder="Min quantity (optional)"
          value={minQty}
          onChange={(e) => setMinQty(e.target.value)}
        />
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      {loading ? (
        <div className="h-44 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : listings.length === 0 ? (
        <EmptyState icon={Utensils} title="No matching surplus listings available" description="Check back soon or broaden your category and area filters." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {listings
            .filter((l) => !minQty || Number(l.quantityRemaining) >= Number(minQty))
            .map((l) => (
            <Card key={l.id}>
              <CardContent className="p-5 space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-base font-bold text-charcoal-900">{l.foodName}</h3>
                      {l.dietaryType && (
                        <Badge variant={l.dietaryType === 'veg' || l.dietaryType === 'vegan' ? 'success' : 'warning'}>
                          {l.dietaryType.replace('_', '-').toUpperCase()}
                        </Badge>
                      )}
                    </div>
                    <p className="text-gray-600 font-medium">{l.restaurantName}</p>
                  </div>
                  <Badge variant="success">{l.quantityRemaining} {l.unit} left</Badge>
                </div>
                {l.description && <p className="text-gray-700">{l.description}</p>}
                <div className="flex flex-wrap gap-2 text-gray-600">
                  <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {l.pickupLocation?.area ? `${l.pickupLocation.area}, ` : ''}{l.pickupLocation?.city}</span>
                  {l.distanceKm !== null && <Badge variant="neutral">{l.distanceKm} km away</Badge>}
                </div>
                <div className="text-gray-500 flex flex-wrap items-center gap-3">
                  {l.preparedAt && <span>Prepared: {formatDateTime(l.preparedAt, tz)}</span>}
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    Collect by: {formatDateTime(l.availableUntil, tz)}
                  </span>
                </div>
                <div className="p-2.5 rounded bg-gray-50 border border-gray-200 text-gray-700 space-y-1">
                  <div><strong>Storage:</strong> {l.storageInfo}</div>
                  {l.allergens && <div><strong>Allergens:</strong> {l.allergens}</div>}
                  {l.packaging && <div><strong>Packaging:</strong> {l.packaging}</div>}
                  {l.collectionInstructions && <div><strong>Pickup Instructions:</strong> {l.collectionInstructions}</div>}
                  {l.qualityNotes && <div><strong>Quality Notes:</strong> {l.qualityNotes}</div>}
                </div>
                {l.activeRequest ? (
                  <div className="space-y-2 pt-1">
                    <div className="p-2.5 rounded-lg bg-forest-50 border border-forest-200 text-forest-900 flex items-center justify-between gap-2">
                      <span>
                        Active Request:{' '}
                        <strong className="capitalize">
                          {l.activeRequest.status.replace(/_/g, ' ')}
                        </strong>{' '}
                        &bull; {l.activeRequest.approvedQuantity ?? l.activeRequest.requestedQuantity} {l.unit}
                      </span>
                    </div>
                    <Link
                      to={`/ngo/collections/${l.activeRequest.id}`}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-forest-700 text-white hover:bg-forest-800 transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      View Request
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Button
                      size="sm"
                      className="w-full"
                      disabled={activeOrg?.verificationStatus !== 'verified'}
                      onClick={() => {
                        setSelected(l);
                        setRequestedQuantity(String(l.quantityRemaining));
                        setConfirmStep(false);
                      }}
                    >
                      {activeOrg?.verificationStatus === 'verified' ? 'Accept / Request This Food' : 'Verification Required to Request'}
                    </Button>
                    {(activeOrg?.name?.includes('[Sample') || activeOrg?.slug?.includes('demo') || l.restaurantName?.includes('[Sample')) && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full"
                        disabled={loadingMapPreview}
                        onClick={() => openDemoMapPreview(l._id || l.id)}
                      >
                        <Navigation className="w-3.5 h-3.5 mr-1.5 text-forest-700" />
                        Live Map (Demo)
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal isOpen={Boolean(selected)} onClose={() => setSelected(null)} title={`Request: ${selected?.foodName || ''}`}>
        <div className="space-y-4">
          <WorkflowStepper
            steps={[
              { id: 'details', label: 'Quantity & Pickup', description: 'Specify needed amount' },
              { id: 'review', label: 'Review & Submit', description: 'Confirm before sending' },
            ]}
            currentStepIndex={confirmStep ? 1 : 0}
            onStepClick={(idx) => setConfirmStep(idx === 1)}
          />
          {!confirmStep ? (
            <div className="space-y-4">
              <Input
                label={`Quantity to Request (Max ${selected?.quantityRemaining} ${selected?.unit}) *`}
                type="number"
                step="any"
                min="0.01"
                max={selected?.quantityRemaining}
                value={requestedQuantity}
                onChange={(e) => setRequestedQuantity(e.target.value)}
              />
              <Input
                label="Preferred Pickup Time *"
                type="datetime-local"
                value={preferredPickupTime}
                onChange={(e) => setPreferredPickupTime(e.target.value)}
              />
              <Input
                label="Collection Notes (Optional)"
                value={ngoNotes}
                onChange={(e) => setNgoNotes(e.target.value)}
                placeholder="e.g. Bringing insulated food containers"
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setSelected(null)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={
                    !requestedQuantity ||
                    Number(requestedQuantity) <= 0 ||
                    Number(requestedQuantity) > Number(selected?.quantityRemaining || 0)
                  }
                  onClick={() => setConfirmStep(true)}
                >
                  Review Request
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <Alert variant="info">
                Confirm requesting <strong>{requestedQuantity} {selected?.unit}</strong> of{' '}
                <strong>{selected?.foodName}</strong> from <strong>{selected?.restaurantName}</strong>. Submitting
                notifies the restaurant; food is reserved only once they approve.
              </Alert>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setConfirmStep(false)}>
                  Back
                </Button>
                <Button type="button" disabled={submitting} onClick={handleSubmitRequest}>
                  {submitting ? 'Submitting...' : 'Submit Request'}
                </Button>
              </div>
            </div>
          )}
        </div>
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
