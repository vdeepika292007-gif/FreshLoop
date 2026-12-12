import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Truck, CheckCircle2, Navigation } from 'lucide-react';
import { Card, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { Alert } from '../../components/ui/Alert';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAuth } from '../../features/auth/AuthContext';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';

export default function NgoPickupsPage() {
  const { activeOrg } = useAuth();
  const tz = activeOrg?.timezone || 'Asia/Kolkata';
  const [pickups, setPickups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [confirmItem, setConfirmItem] = useState<any | null>(null);
  const [collectedQty, setCollectedQty] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.get<{ data: any[] }>('/v1/community/ngo/requests');
      setPickups(
        (res.data || []).filter(
          (r) =>
            ['approved', 'pickup_scheduled', 'ngo_preparing', 'en_route', 'arrived', 'handover_in_progress', 'partially_collected'].includes(
              r.status
            ) && !r.ngoReceiptConfirmed
        )
      );
    } catch (err: any) {
      setError(err.message || 'Failed to load scheduled pickups');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleConfirmReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmItem) return;
    setError(null);
    try {
      await api.post(`/v1/community/ngo/requests/${confirmItem.id}/confirm-receipt`, {
        collectedQuantity: Number(collectedQty),
      });
      setConfirmItem(null);
      setSuccess('Receipt confirmed! Collection recorded in your history.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to confirm receipt');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">Scheduled Pickups</h1>
        <p className="text-xs text-gray-500 mt-0.5">Confirm food receipt and actual collected quantity upon pickup.</p>
      </div>
      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}
      {loading ? (
        <div className="h-36 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : pickups.length === 0 ? (
        <EmptyState icon={Truck} title="No upcoming pickups" description="Approved food requests will appear here with pickup instructions." />
      ) : (
        <div className="space-y-3">
          {pickups.map((p) => (
            <Card key={p.id}>
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-charcoal-900">{p.foodName}</span>
                    <Badge variant="warning">{p.status.replace(/_/g, ' ').toUpperCase()}</Badge>
                  </div>
                  <p className="text-gray-600 mt-1">
                    {p.restaurantName} &bull; Approved: <strong>{p.approvedQuantity || p.requestedQuantity} {p.unit}</strong> &bull; Pickup: {formatDateTime(p.scheduledPickupTime || p.preferredPickupTime, tz)}
                  </p>
                  {p.pickupInstructions && <p className="text-gray-500 mt-1">Instructions: {p.pickupInstructions}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link to={`/ngo/collections/${p.id}`}>
                    <Button size="sm" variant="outline">
                      <Navigation className="w-3.5 h-3.5 mr-1" /> Live Tracking
                    </Button>
                  </Link>
                  <Button
                    size="sm"
                    onClick={() => {
                      setConfirmItem(p);
                      setCollectedQty(String(p.approvedQuantity || p.requestedQuantity));
                    }}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Confirm Receipt
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal isOpen={Boolean(confirmItem)} onClose={() => setConfirmItem(null)} title="Confirm Food Receipt" size="sm">
        <form onSubmit={handleConfirmReceipt} className="space-y-4">
          <p className="text-xs text-gray-600">
            Record actual quantity collected from <strong>{confirmItem?.restaurantName}</strong>.
          </p>
          <Input
            label={`Collected Quantity (${confirmItem?.unit || ''})`}
            type="number"
            step="any"
            required
            value={collectedQty}
            onChange={(e) => setCollectedQty(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setConfirmItem(null)}>Cancel</Button>
            <Button type="submit">Confirm Receipt</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
