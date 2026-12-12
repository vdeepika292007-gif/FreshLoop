import React, { useState, useEffect } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { Card, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAuth } from '../../features/auth/AuthContext';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';

export default function NgoNotificationsPage() {
  const { activeOrg } = useAuth();
  const tz = activeOrg?.timezone || 'Asia/Kolkata';
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.get<{ data: any[] }>('/v1/community/notifications');
      setItems(res.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">Notifications</h1>
          <p className="text-xs text-gray-500 mt-0.5">Updates on matching surplus food, approvals, and scheduled pickups.</p>
        </div>
        {items.some((i) => !i.isRead) && (
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              await api.post('/v1/community/notifications/read-all', {});
              await loadData();
            }}
          >
            <CheckCheck className="w-4 h-4 mr-1.5" /> Mark All Read
          </Button>
        )}
      </div>

      {loading ? (
        <div className="h-36 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : items.length === 0 ? (
        <EmptyState icon={Bell} title="No notifications yet" description="You will be notified when nearby verified restaurants publish matching surplus food." />
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => (
            <Card key={n.id} className={n.isRead ? 'opacity-75' : 'border-emerald-300 bg-emerald-50/30'}>
              <CardContent className="p-4 flex items-center justify-between gap-4 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-charcoal-900">{n.title}</span>
                    {!n.isRead && <Badge variant="success">NEW</Badge>}
                  </div>
                  <p className="text-gray-600 mt-1">{n.message}</p>
                  <p className="text-[11px] text-gray-400 mt-1">{formatDateTime(n.createdAt, tz)}</p>
                </div>
                {!n.isRead && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await api.patch(`/v1/community/notifications/${n.id}/read`, {});
                      await loadData();
                    }}
                  >
                    Mark Read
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
