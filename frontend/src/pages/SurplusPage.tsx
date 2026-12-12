import React, { useState, useEffect } from 'react';
import { HeartHandshake, Plus, ArrowRight } from 'lucide-react';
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

  const [isItemOpen, setIsItemOpen] = useState(false);
  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('kg');
  const [disposition, setDisposition] = useState('community_redistribution');
  const [partnerId, setPartnerId] = useState('');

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
    setError(null);
    try {
      await api.post('/v1/surplus/items', {
        itemName,
        quantity: Number(quantity),
        unit,
        disposition,
        partnerId: partnerId || undefined,
      });
      setIsItemOpen(false);
      setItemName('');
      setQuantity('');
      setSuccess('Surplus item listed.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to list surplus item');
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
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">Surplus & Recovery Router</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Route surplus food through discounted sale, community redistribution, organic recovery, or recorded disposal.
          </p>
        </div>
        <PermissionGate permission="surplus:manage">
          <Button size="sm" onClick={() => setIsItemOpen(true)}>
            <Plus className="w-4 h-4 mr-1.5" />
            List Surplus Item
          </Button>
        </PermissionGate>
      </div>

      <Alert variant="info">
        Operator Responsibility: The restaurant remains responsible for reviewing food handling eligibility and applicable local food safety requirements before redistribution or reuse.
      </Alert>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <Tabs
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'items', label: 'Surplus Router', count: items.length },
          { id: 'leftovers', label: 'Leftovers Log', count: leftovers.length },
          { id: 'partners', label: 'Community Partners', count: partners.length },
        ]}
      />

      {loading ? (
        <div className="h-40 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : tab === 'items' ? (
        items.length === 0 ? (
          <EmptyState
            icon={HeartHandshake}
            title="No surplus items listed"
            description="Log surplus prepared food or excess stock to coordinate recovery and handover."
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
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-charcoal-900">{item.itemName}</span>
                        <Badge variant="neutral">{item.quantity} {item.unit}</Badge>
                        <Badge variant={item.status === 'collected' || item.status === 'closed' ? 'success' : 'warning'}>
                          {item.status.replace('_', ' ').toUpperCase()}
                        </Badge>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">
                        Pathway: {item.disposition.replace(/_/g, ' ')} {item.partnerName ? `• Partner: ${item.partnerName}` : ''}
                      </p>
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
          <CardHeader><CardTitle>Recorded Leftovers ({leftovers.length})</CardTitle></CardHeader>
          <CardContent>
            {leftovers.length === 0 ? (
              <p className="text-xs text-gray-500 py-4 text-center">No leftovers logged yet.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {leftovers.map((l) => (
                  <div key={l.id} className="p-3 rounded-lg bg-gray-50 border border-gray-200 flex justify-between">
                    <div>
                      <span className="font-bold">{l.itemName}</span> ({l.quantity} {l.unit})
                      {l.storageInfo && <span className="text-gray-500 ml-2">&bull; {l.storageInfo}</span>}
                    </div>
                    <Badge variant="warning">{l.reviewStatus.replace(/_/g, ' ')}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader><CardTitle>Community & Recovery Partners ({partners.length})</CardTitle></CardHeader>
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

      <Modal isOpen={isItemOpen} onClose={() => setIsItemOpen(false)} title="List Surplus Item">
        <form onSubmit={handleCreateItem} className="space-y-4">
          <Input label="Item Name" required value={itemName} onChange={(e) => setItemName(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Quantity" type="number" step="any" required value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            <Input label="Unit" required value={unit} onChange={(e) => setUnit(e.target.value)} />
          </div>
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
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setIsItemOpen(false)}>Cancel</Button>
            <Button type="submit">List Surplus</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
