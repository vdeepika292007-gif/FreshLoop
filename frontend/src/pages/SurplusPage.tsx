import React, { useState, useEffect } from 'react';
import { HeartHandshake, Plus, ArrowRight, Utensils } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { Tabs } from '../components/ui/Tabs';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { PermissionGate } from '../components/ui/PermissionGate';
import { api } from '../lib/api';

const NEXT_STATUS: Record<string, string | null> = {
  listed: 'under_review',
  under_review: 'offered',
  offered: 'collected',
  collected: 'closed',
  closed: null,
};

export default function SurplusPage() {
  const [tab, setTab] = useState('items');
  const [items, setItems] = useState<any[]>([]);
  const [partners, setPartners] = useState<any[]>([]);
  const [leftovers, setLeftovers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // List Surplus Item modal state
  const [isItemOpen, setIsItemOpen] = useState(false);
  const [itemName, setItemName] = useState('');
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('kg');
  const [preparedAt, setPreparedAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [availableUntil, setAvailableUntil] = useState(() => new Date(Date.now() + 4 * 3600000).toISOString().slice(0, 16));
  const [storageInfo, setStorageInfo] = useState('');
  const [dietaryType, setDietaryType] = useState<'veg' | 'non_veg' | 'vegan' | 'mixed'>('veg');
  const [allergens, setAllergens] = useState('');
  const [packaging, setPackaging] = useState('');
  const [pickupInstructions, setPickupInstructions] = useState('');
  const [qualityNotes, setQualityNotes] = useState('');
  const [disposition, setDisposition] = useState('community_redistribution');
  const [partnerId, setPartnerId] = useState('');
  const [submittingItem, setSubmittingItem] = useState(false);

  // Log Leftover modal state
  const [isLeftoverOpen, setIsLeftoverOpen] = useState(false);
  const [leftoverName, setLeftoverName] = useState('');
  const [leftoverQty, setLeftoverQty] = useState('');
  const [leftoverUnit, setLeftoverUnit] = useState('portions');
  const [leftoverPreparedAt, setLeftoverPreparedAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [leftoverStorage, setLeftoverStorage] = useState('');
  const [leftoverNotes, setLeftoverNotes] = useState('');
  const [submittingLeftover, setSubmittingLeftover] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [iRes, pRes, lRes] = await Promise.all([
        api.get<{ data: any[] }>('/v1/surplus/items'),
        api.get<{ data: any[] }>('/v1/surplus/partners'),
        api.get<{ data: any[] }>('/v1/surplus/leftovers'),
      ]);
      setItems(iRes.data || []);
      setPartners(pRes.data || []);
      setLeftovers(lRes.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load surplus data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingItem) return;
    setError(null);
    setSuccess(null);
    setSubmittingItem(true);
    try {
      await api.post('/v1/surplus/items', {
        itemName: itemName.trim(),
        description: description.trim(),
        quantity: Number(quantity),
        unit: unit.trim(),
        preparedAt: preparedAt ? new Date(preparedAt).toISOString() : undefined,
        availableUntil: availableUntil ? new Date(availableUntil).toISOString() : undefined,
        storageInfo: storageInfo.trim(),
        dietaryType,
        allergens: allergens.trim(),
        packaging: packaging.trim(),
        pickupInstructions: pickupInstructions.trim(),
        qualityNotes: qualityNotes.trim(),
        disposition,
        partnerId: partnerId || undefined,
      });
      setIsItemOpen(false);
      setItemName('');
      setDescription('');
      setQuantity('');
      setStorageInfo('');
      setAllergens('');
      setPackaging('');
      setPickupInstructions('');
      setQualityNotes('');
      setSuccess('Surplus item listed.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to list surplus item');
    } finally {
      setSubmittingItem(false);
    }
  };

  const handleCreateLeftover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingLeftover) return;
    setError(null);
    setSuccess(null);
    setSubmittingLeftover(true);
    try {
      await api.post('/v1/surplus/leftovers', {
        itemName: leftoverName.trim(),
        quantity: Number(leftoverQty),
        unit: leftoverUnit.trim(),
        preparedAt: leftoverPreparedAt ? new Date(leftoverPreparedAt).toISOString() : undefined,
        storageInfo: leftoverStorage.trim(),
        notes: leftoverNotes.trim(),
      });
      setIsLeftoverOpen(false);
      setLeftoverName('');
      setLeftoverQty('');
      setLeftoverStorage('');
      setLeftoverNotes('');
      setSuccess('Leftover food record saved for review.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to log leftover');
    } finally {
      setSubmittingLeftover(false);
    }
  };

  const handleUpdateLeftoverStatus = async (id: string, reviewStatus: 'approved_for_reuse' | 'routed_to_surplus' | 'discarded') => {
    setError(null);
    setSuccess(null);
    try {
      await api.patch(`/v1/surplus/leftovers/${id}`, { reviewStatus });
      setSuccess(`Updated leftover status to ${reviewStatus.replace(/_/g, ' ')}.`);
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to update leftover status');
    }
  };

  const handleTransition = async (id: string, nextStatus: string) => {
    setError(null);
    try {
      await api.patch(`/v1/surplus/items/${id}/transition`, { status: nextStatus });
      setSuccess(`Updated surplus status to ${nextStatus.replace('_', ' ')}.`);
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to update status');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">Surplus &amp; Recovery Router</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Route edible surplus food through discounted sale, community redistribution, organic recovery, or review leftovers.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <PermissionGate permission="waste:log">
            <Button size="sm" variant="outline" onClick={() => setIsLeftoverOpen(true)}>
              <Utensils className="w-4 h-4 mr-1.5" />
              Log Leftover
            </Button>
          </PermissionGate>
          <PermissionGate permission="surplus:manage">
            <Button size="sm" onClick={() => setIsItemOpen(true)}>
              <Plus className="w-4 h-4 mr-1.5" />
              List Surplus Item
            </Button>
          </PermissionGate>
        </div>
      </div>

      <Alert variant="info">
        Surplus food safety, storage verification, and partner handover decisions remain strictly under qualified human operator responsibility.
      </Alert>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <Tabs
        tabs={[
          { id: 'items', label: `Surplus Items (${items.length})` },
          { id: 'leftovers', label: `Leftovers Log (${leftovers.length})` },
          { id: 'partners', label: `Recovery Partners (${partners.length})` },
        ]}
        activeTab={tab}
        onChange={setTab}
      />

      {loading ? (
        <div className="h-40 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : tab === 'items' ? (
        items.length === 0 ? (
          <EmptyState
            icon={HeartHandshake}
            title="No surplus items listed"
            description="Log surplus kitchen batches to route them to recovery partners or internal pathways."
            actionLabel="List Surplus Item"
            onAction={() => setIsItemOpen(true)}
          />
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const next = NEXT_STATUS[item.status];
              return (
                <Card key={item.id}>
                  <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-charcoal-900">{item.itemName}</span>
                        <Badge variant={item.status === 'closed' ? 'success' : 'info'}>
                          {item.status.replace('_', ' ').toUpperCase()}
                        </Badge>
                        {item.dietaryType && (
                          <Badge variant={item.dietaryType === 'veg' || item.dietaryType === 'vegan' ? 'success' : 'warning'}>
                            {item.dietaryType.replace('_', '-').toUpperCase()}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-gray-600">
                        {item.quantity} {item.unit} &bull; Pathway: {item.disposition.replace(/_/g, ' ')}
                        {item.partnerName ? ` • Partner: ${item.partnerName}` : ''}
                      </p>
                      {(item.description || item.storageInfo || item.allergens || item.packaging) && (
                        <p className="text-[11px] text-gray-500">
                          {item.description ? `${item.description} • ` : ''}
                          {item.storageInfo ? `Storage: ${item.storageInfo} • ` : ''}
                          {item.packaging ? `Packaging: ${item.packaging} • ` : ''}
                          {item.allergens ? `Allergens: ${item.allergens}` : ''}
                        </p>
                      )}
                    </div>
                    {next && (
                      <PermissionGate permission="surplus:manage">
                        <Button size="sm" variant="outline" onClick={() => handleTransition(item.id, next)}>
                          Move to {next.replace('_', ' ')} <ArrowRight className="w-3.5 h-3.5 ml-1" />
                        </Button>
                      </PermissionGate>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : tab === 'leftovers' ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Recorded Leftovers ({leftovers.length})</CardTitle>
            <PermissionGate permission="waste:log">
              <Button size="sm" variant="outline" onClick={() => setIsLeftoverOpen(true)}>
                <Plus className="w-3.5 h-3.5 mr-1" /> Log Leftover
              </Button>
            </PermissionGate>
          </CardHeader>
          <CardContent>
            {leftovers.length === 0 ? (
              <p className="text-xs text-gray-500 py-4 text-center">No leftovers logged yet.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {leftovers.map((l) => (
                  <div key={l.id} className="p-3 rounded-lg bg-gray-50 border border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-charcoal-900">{l.itemName}</span> ({l.quantity} {l.unit})
                      {l.storageInfo && <span className="text-gray-500 ml-2">&bull; {l.storageInfo}</span>}
                      {l.notes && <p className="text-[11px] text-gray-500 mt-0.5">{l.notes}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          l.reviewStatus === 'routed_to_surplus' || l.reviewStatus === 'approved_for_reuse'
                            ? 'success'
                            : l.reviewStatus === 'discarded'
                            ? 'danger'
                            : 'warning'
                        }
                      >
                        {l.reviewStatus.replace(/_/g, ' ')}
                      </Badge>
                      {l.reviewStatus === 'pending_review' && (
                        <PermissionGate permission="surplus:manage">
                          <div className="flex gap-1">
                            <Button size="sm" variant="outline" onClick={() => handleUpdateLeftoverStatus(l.id, 'approved_for_reuse')}>
                              Reuse
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => handleUpdateLeftoverStatus(l.id, 'routed_to_surplus')}>
                              Route to Surplus
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => handleUpdateLeftoverStatus(l.id, 'discarded')}>
                              Discard
                            </Button>
                          </div>
                        </PermissionGate>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader><CardTitle>Community &amp; Recovery Partners ({partners.length})</CardTitle></CardHeader>
          <CardContent>
            {partners.length === 0 ? (
              <p className="text-xs text-gray-500 py-4 text-center">No partners added yet.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {partners.map((p) => (
                  <div key={p.id} className="p-3 rounded-lg bg-gray-50 border border-gray-200 flex justify-between items-center">
                    <div>
                      <span className="font-bold text-charcoal-900">{p.name}</span>
                      <span className="text-gray-500 ml-2">({p.type}{p.area ? ` • ${p.area}` : ''})</span>
                    </div>
                    <Badge variant={p.isSample ? 'warning' : 'neutral'}>
                      {p.isSample ? 'SAMPLE PARTNER' : p.verificationStatus}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* List Surplus Item Modal */}
      <Modal isOpen={isItemOpen} onClose={() => setIsItemOpen(false)} title="List Surplus Item">
        <form onSubmit={handleCreateItem} className="space-y-3">
          <Input label="Item Name *" required value={itemName} onChange={(e) => setItemName(e.target.value)} />
          <Input label="Description" placeholder="Ingredients, dish details..." value={description} onChange={(e) => setDescription(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Quantity *" type="number" step="any" min="0.01" required value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            <Input label="Unit *" required value={unit} onChange={(e) => setUnit(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Prepared At" type="datetime-local" value={preparedAt} onChange={(e) => setPreparedAt(e.target.value)} />
            <Input label="Consumption / Collection Deadline" type="datetime-local" value={availableUntil} onChange={(e) => setAvailableUntil(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Dietary Type"
              value={dietaryType}
              onChange={(e) => setDietaryType(e.target.value as any)}
              options={[
                { value: 'veg', label: 'Vegetarian' },
                { value: 'non_veg', label: 'Non-Vegetarian' },
                { value: 'vegan', label: 'Vegan' },
                { value: 'mixed', label: 'Mixed' },
              ]}
            />
            <Input label="Storage Requirements" placeholder="e.g. Chilled < 5°C" value={storageInfo} onChange={(e) => setStorageInfo(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Known Allergens" placeholder="e.g. Dairy, Nuts, None" value={allergens} onChange={(e) => setAllergens(e.target.value)} />
            <Input label="Packaging Details" placeholder="e.g. Sealed GN pans" value={packaging} onChange={(e) => setPackaging(e.target.value)} />
          </div>
          <Input label="Pickup Instructions" placeholder="Gate, kitchen entrance, contact..." value={pickupInstructions} onChange={(e) => setPickupInstructions(e.target.value)} />
          <Input label="Quality Notes" placeholder="Operator quality & temperature notes..." value={qualityNotes} onChange={(e) => setQualityNotes(e.target.value)} />
          <Select
            label="Pathway"
            value={disposition}
            onChange={(e) => setDisposition(e.target.value)}
            options={[
              { value: 'community_redistribution', label: 'Community Redistribution' },
              { value: 'discounted_sale', label: 'Discounted Sale' },
              { value: 'organic_recovery', label: 'Organic Recovery' },
              { value: 'prevent_future_overproduction', label: 'Prevent Future Overproduction' },
              { value: 'disposal', label: 'Recorded Disposal' },
            ]}
          />
          {partners.length > 0 && (
            <Select
              label="Partner (Optional)"
              value={partnerId}
              onChange={(e) => setPartnerId(e.target.value)}
              options={[
                { value: '', label: 'None / Internal' },
                ...partners.map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setIsItemOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={submittingItem} disabled={submittingItem}>List Surplus</Button>
          </div>
        </form>
      </Modal>

      {/* Log Leftover Modal */}
      <Modal isOpen={isLeftoverOpen} onClose={() => setIsLeftoverOpen(false)} title="Record Leftover Food">
        <form onSubmit={handleCreateLeftover} className="space-y-3">
          <Input label="Food Item *" required placeholder="e.g. Steamed Basmati Rice" value={leftoverName} onChange={(e) => setLeftoverName(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Quantity *" type="number" step="any" min="0.01" required value={leftoverQty} onChange={(e) => setLeftoverQty(e.target.value)} />
            <Input label="Unit *" required value={leftoverUnit} onChange={(e) => setLeftoverUnit(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Prepared Date/Time" type="datetime-local" value={leftoverPreparedAt} onChange={(e) => setLeftoverPreparedAt(e.target.value)} />
            <Input label="Storage Details" placeholder="e.g. Walk-in chiller 4°C" value={leftoverStorage} onChange={(e) => setLeftoverStorage(e.target.value)} />
          </div>
          <Input label="Notes" placeholder="Shift details, quality check notes..." value={leftoverNotes} onChange={(e) => setLeftoverNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setIsLeftoverOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={submittingLeftover} disabled={submittingLeftover}>Save Leftover</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
