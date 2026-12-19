import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, XCircle, Eye } from 'lucide-react';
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

export default function NgoRequestsPage() {
  const { activeOrg } = useAuth();
  const tz = activeOrg?.timezone || 'Asia/Kolkata';
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [cancelTarget, setCancelTarget] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.get<{ data: any[] }>('/v1/community/ngo/requests');
      setRequests(res.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load requests');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget || cancelling) return;
    setCancelling(true);
    setError(null);
    setSuccess(null);
    try {
      await api.patch(`/v1/community/ngo/requests/${cancelTarget.id}/cancel`, {
        reason: cancelReason.trim(),
      });
      setSuccess(`Cancelled request for "${cancelTarget.foodName}".`);
      setCancelTarget(null);
      setCancelReason('');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to cancel request');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">My Food Requests</h1>
        <p className="text-xs text-gray-500 mt-0.5">Track approval status, view live pickup details, and manage active requests.</p>
      </div>
      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}
      {loading ? (
        <div className="h-36 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : requests.length === 0 ? (
        <EmptyState icon={ClipboardList} title="No food requests yet" description="Browse available surplus food to submit your first request." />
      ) : (
        <div className="space-y-3">
          {requests.map((r) => {
            const canCancel = ['requested', 'under_review', 'approved', 'pickup_scheduled'].includes(r.status);
            return (
              <Card key={r.id}>
                <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-charcoal-900">{r.foodName}</span>
                      <Badge
                        variant={
                          ['collected', 'completed'].includes(r.status)
                            ? 'success'
                            : r.status === 'partially_collected'
                            ? 'info'
                            : r.status === 'rejected' || r.status === 'cancelled'
                            ? 'danger'
                            : 'warning'
                        }
                      >
                        {r.status.replace(/_/g, ' ').toUpperCase()}
                      </Badge>
                    </div>
                    <p className="text-gray-600 mt-1">
                      {r.restaurantName} &bull; Requested: <strong>{r.requestedQuantity} {r.unit}</strong>
                      {r.approvedQuantity ? ` • Approved: ${r.approvedQuantity} ${r.unit}` : ''}
                      {typeof r.collectedQuantity === 'number' && r.collectedQuantity > 0
                        ? ` • Collected: ${r.collectedQuantity} ${r.unit}`
                        : ''}
                      {' '}• Pickup: {formatDateTime(r.scheduledPickupTime || r.preferredPickupTime, tz)}
                    </p>
                    {r.rejectionReason && <p className="text-red-600 mt-1">Reason: {r.rejectionReason}</p>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Link to={`/ngo/collections/${r.id}`}>
                      <Button size="sm" variant="outline">
                        <Eye className="w-3.5 h-3.5 mr-1" /> View Details
                      </Button>
                    </Link>
                    {canCancel && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setCancelTarget(r);
                          setCancelReason('');
                        }}
                      >
                        <XCircle className="w-3.5 h-3.5 mr-1 text-red-600" /> Cancel
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel Pickup Request"
      >
        <form onSubmit={handleConfirmCancel} className="space-y-4">
          <p className="text-xs text-gray-600">
            Are you sure you want to cancel your request for <strong>{cancelTarget?.foodName}</strong>?
            {cancelTarget?.approvedQuantity
              ? ` Any approved quantity (${cancelTarget.approvedQuantity} ${cancelTarget.unit}) will be returned to available surplus.`
              : ''}
          </p>
          <Input
            label="Cancellation Reason (Optional)"
            placeholder="e.g. Vehicle unavailable, schedule conflict..."
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setCancelTarget(null)}>
              Keep Request
            </Button>
            <Button type="submit" variant="danger" isLoading={cancelling} disabled={cancelling}>
              Confirm Cancellation
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
