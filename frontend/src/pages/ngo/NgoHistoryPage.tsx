import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { History } from 'lucide-react';
import { Card, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Tabs } from '../../components/ui/Tabs';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { useAuth } from '../../features/auth/AuthContext';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import NgoDistributionsPage from './NgoDistributionsPage';

export default function NgoHistoryPage() {
  const { activeOrg } = useAuth();
  const tz = activeOrg?.timezone || 'Asia/Kolkata';
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'distributions' ? 'distributions' : 'collections';

  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get<{ data: any[] }>('/v1/community/ngo/requests')
      .then((res) =>
        setItems((res.data || []).filter((r) => ['collected', 'partially_collected', 'completed'].includes(r.status)))
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="History & Distribution"
        description="Review completed food collections and record community distribution activity."
      />

      <Tabs
        activeTab={activeTab}
        onChange={(next) => setSearchParams(next === 'distributions' ? { tab: 'distributions' } : {})}
        tabs={[
          { id: 'collections', label: 'Collections', count: items.length },
          { id: 'distributions', label: 'Distribution Records' },
        ]}
      />

      {activeTab === 'distributions' ? (
        <NgoDistributionsPage />
      ) : loading ? (
        <div className="h-36 bg-white border border-gray-200 rounded-2xl animate-pulse" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={History}
          title="No completed collections yet"
          description="Confirmed food pickups will appear here."
        />
      ) : (
        <div className="space-y-3">
          {items.map((r) => (
            <Card key={r.id}>
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-sm text-charcoal-900">{r.foodName}</span>
                  <span className="text-gray-500 ml-2">from {r.restaurantName}</span>
                  <p className="text-gray-600 mt-1">
                    Requested: {r.requestedQuantity} {r.unit} &bull; Collected:{' '}
                    <strong>
                      {r.collectedQuantity ?? r.approvedQuantity} {r.unit}
                    </strong>{' '}
                    &bull; {formatDateTime(r.ngoConfirmedAt || r.restaurantConfirmedAt || r.updatedAt, tz)}
                  </p>
                </div>
                <Badge variant="success">{r.status.replace(/_/g, ' ').toUpperCase()}</Badge>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
