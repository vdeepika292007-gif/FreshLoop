import React, { useState, useEffect } from 'react';
import { ClipboardList, XCircle } from 'lucide-react';
import { Card, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Alert } from '../../components/ui/Alert';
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">My Food Requests</h1>
        <p className="text-xs text-gray-500 mt-0.5">Track approval status and manage active requests.</p>
      </div>
      {error && <Alert variant="danger">{error}</Alert>}
      {loading ? (
        <div className="h-36 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : requests.length === 0 ? (
        <EmptyState icon={ClipboardList} title="No food requests yet" description="Browse available surplus food to submit your first request." />
      ) : (
        <div className="space-y-3">
          {requests.map((r) => (
            <Card key={r.id}>
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-charcoal-900">{r.foodName}</span>
                    <Badge variant={r.status === 'collected' ? 'success' : r.status === 'rejected' || r.status === 'cancelled' ? 'danger' : 'warning'}>
                      {r.status.replace(/_/g, ' ').toUpperCase()}
                    </Badge>
                  </div>
                  <p className="text-gray-600 mt-1">
                    {r.restaurantName} &bull; Requested: <strong>{r.requestedQuantity} {r.unit}</strong>
                    {r.approvedQuantity ? ` • Approved: ${r.approvedQuantity} ${r.unit}` : ''}
                    {' '}• Pickup: {formatDateTime(r.scheduledPickupTime || r.preferredPickupTime, tz)}
                  </p>
                  {r.rejectionReason && <p className="text-red-600 mt-1">Reason: {r.rejectionReason}</p>}
                </div>
                {['requested', 'under_review', 'approved', 'pickup_scheduled'].includes(r.status) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await api.patch(`/v1/community/ngo/requests/${r.id}/cancel`, {});
                      await loadData();
                    }}
                  >
                    <XCircle className="w-3.5 h-3.5 mr-1 text-red-600" /> Cancel
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
