import React, { useState, useEffect } from 'react';
import { MapPin, Clock, Utensils } from 'lucide-react';
import { Card, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Badge } from '../../components/ui/Badge';
import { Alert } from '../../components/ui/Alert';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAuth } from '../../features/auth/AuthContext';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';

export default function NgoAvailablePage() {
  const { activeOrg } = useAuth();
  const tz = activeOrg?.timezone || 'Asia/Kolkata';

  const [listings, setListings] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [selected, setSelected] = useState<any | null>(null);
  const [requestedQuantity, setRequestedQuantity] = useState('');
  const [preferredPickupTime, setPreferredPickupTime] = useState(new Date(Date.now() + 2 * 3600000).toISOString().slice(0, 16));
  const [ngoNotes, setNgoNotes] = useState('');
  const [confirmStep, setConfirmStep] = useState(false);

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
    if (!selected) return;
    setError(null);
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
      setConfirmStep(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">Available Food Near You</h1>
        <p className="text-xs text-gray-500 mt-0.5">
          Published surplus food from participating restaurants and hotels.
        </p>
      </div>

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
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      {loading ? (
        <div className="h-44 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : listings.length === 0 ? (
        <EmptyState icon={Utensils} title="No matching surplus listings available" description="Check back soon or broaden your category and area filters." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {listings.map((l) => (
            <Card key={l.id}>
              <CardContent className="p-5 space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-charcoal-900">{l.foodName}</h3>
                    <p className="text-gray-600 font-medium">{l.restaurantName}</p>
                  </div>
                  <Badge variant="success">{l.quantityRemaining} {l.unit} left</Badge>
                </div>
                <div className="flex flex-wrap gap-2 text-gray-600">
                  <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {l.pickupLocation?.area ? `${l.pickupLocation.area}, ` : ''}{l.pickupLocation?.city}</span>
                  {l.distanceKm !== null && <Badge variant="neutral">{l.distanceKm} km away</Badge>}
                </div>
                <div className="text-gray-500 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Collect by: {formatDateTime(l.availableUntil, tz)}</span>
                </div>
                <div className="p-2.5 rounded bg-gray-50 border border-gray-200 text-gray-700">
                  <strong>Storage:</strong> {l.storageInfo}
                </div>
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
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal isOpen={Boolean(selected)} onClose={() => setSelected(null)} title={`Request: ${selected?.foodName || ''}`}>
        {!confirmStep ? (
          <div className="space-y-4">
            <Input
              label={`Quantity to Request (Max ${selected?.quantityRemaining} ${selected?.unit})`}
              type="number"
              step="any"
              max={selected?.quantityRemaining}
              value={requestedQuantity}
              onChange={(e) => setRequestedQuantity(e.target.value)}
            />
            <Input
              label="Preferred Pickup Time"
              type="datetime-local"
              value={preferredPickupTime}
              onChange={(e) => setPreferredPickupTime(e.target.value)}
            />
            <Input label="Collection Notes (Optional)" value={ngoNotes} onChange={(e) => setNgoNotes(e.target.value)} placeholder="e.g. Bringing insulated food containers" />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setSelected(null)}>Cancel</Button>
              <Button type="button" onClick={() => setConfirmStep(true)}>Review Request</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <Alert variant="info">
              Confirm requesting <strong>{requestedQuantity} {selected?.unit}</strong> of <strong>{selected?.foodName}</strong> from <strong>{selected?.restaurantName}</strong>.
            </Alert>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setConfirmStep(false)}>Back</Button>
              <Button type="button" onClick={handleSubmitRequest}>Submit Request</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
