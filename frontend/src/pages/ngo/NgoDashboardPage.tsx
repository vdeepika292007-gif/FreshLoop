import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Utensils, Bell, ClipboardList, Truck, CheckCircle2, Navigation, Radio } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { StatCard } from '../../components/ui/StatCard';
import { Alert } from '../../components/ui/Alert';
import { useAuth } from '../../features/auth/AuthContext';
import { api } from '../../lib/api';

export default function NgoDashboardPage() {
  const { activeOrg } = useAuth();
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<{ data: any }>('/v1/community/ngo/overview')
      .then((res) => setData(res.data))
      .catch((err) => setError(err.message || 'Failed to load NGO dashboard'))
      .finally(() => setLoading(false));
  }, []);

  const activeCollections = data?.activeCollections || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 block">
            FreshLoop Community Portal
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">{activeOrg?.name}</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Discover eligible surplus food nearby, coordinate pickups, and record community distribution.
          </p>
        </div>
        <Link to="/ngo/available">
          <Button size="sm">
            <Utensils className="w-4 h-4 mr-1.5" />
            Browse Available Food
          </Button>
        </Link>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      {loading ? (
        <div className="h-36 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            <StatCard label="Available Near You" value={data?.availableListingsCount ?? 0} icon={Utensils} tone="forest" linkTo="/ngo/available" linkLabel="Browse" />
            <StatCard label="New Notifications" value={data?.unreadNotificationsCount ?? 0} icon={Bell} tone="amber" linkTo="/ngo/notifications" linkLabel="View" />
            <StatCard label="Pending / Approved" value={`${data?.pendingRequestsCount ?? 0} / ${data?.approvedRequestsCount ?? 0}`} icon={ClipboardList} tone="sky" linkTo="/ngo/requests" linkLabel="Requests" />
            <StatCard
              label="Active / Completed"
              value={`${data?.activeCollectionsCount ?? 0} / ${data?.completedCollectionsCount ?? 0}`}
              subtext={`${data?.upcomingPickupsCount ?? 0} upcoming pickups`}
              icon={CheckCircle2}
              tone="forest"
              linkTo="/ngo/pickups"
              linkLabel="Pickups"
            />
          </div>

          {activeCollections.length > 0 && (
            <Card className="border-emerald-200">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-emerald-700" />
                  <span>Active Collections ({activeCollections.length})</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {activeCollections.map((c: any) => (
                  <div key={c.id} className="p-3.5 rounded-lg bg-emerald-50/50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-charcoal-900">{c.foodName}</span>
                        <Badge variant="warning">{c.status.replace(/_/g, ' ').toUpperCase()}</Badge>
                        {c.tracking?.isLocationSharingActive && (
                          <Badge variant="success" className="flex items-center gap-1">
                            <Radio className="w-3 h-3 animate-pulse" /> Location Shared
                          </Badge>
                        )}
                      </div>
                      <p className="text-gray-600 mt-1">
                        {c.restaurantName} &bull; Approved: <strong>{c.approvedQuantity || c.requestedQuantity} {c.unit}</strong>
                      </p>
                    </div>
                    <Link to={`/ngo/collections/${c.id}`}>
                      <Button size="sm" variant="primary">
                        <Navigation className="w-3.5 h-3.5 mr-1.5" />
                        Live Tracking &amp; Pickup
                      </Button>
                    </Link>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader><CardTitle>Recent Activity</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {!data?.recentRequests?.length ? (
                <p className="text-gray-500 py-4 text-center">No requests yet. Browse available food to get started.</p>
              ) : (
                data.recentRequests.map((r: any) => (
                  <div key={r.id} className="p-3 rounded-lg bg-gray-50 border border-gray-200 flex justify-between items-center">
                    <div>
                      <span className="font-bold">{r.foodName}</span> from {r.restaurantName} ({r.requestedQuantity} {r.unit})
                    </div>
                    <Badge variant={['collected', 'completed'].includes(r.status) ? 'success' : r.status === 'rejected' ? 'danger' : 'warning'}>
                      {r.status.replace(/_/g, ' ').toUpperCase()}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
