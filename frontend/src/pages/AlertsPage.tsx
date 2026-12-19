import React, { useState, useEffect } from 'react';
import { 
  AlertTriangle, 
  ShieldCheck, 
  Calendar, 
  Clock, 
  Boxes, 
  CheckCircle2, 
  ArrowRight,
  Filter,
  Info
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';
import { DateAlert } from '../lib/types';

export default function AlertsPage() {
  const { activeOrg } = useAuth();
  const [alerts, setAlerts] = useState<DateAlert[]>([]);
  const [lowStockAlerts, setLowStockAlerts] = useState<any[]>([]);
  const [unusualAlerts, setUnusualAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [urgencyFilter, setUrgencyFilter] = useState<'all' | 'overdue' | 'due_today' | 'upcoming'>('all');
  const [leadDays, setLeadDays] = useState(3);

  const fetchAlerts = async () => {
    if (!activeOrg) return;
    setLoading(true);
    try {
      const res = await api.get<any>('/v1/alerts');
      setAlerts(res.data || []);
      setLowStockAlerts(res.lowStockAlerts || []);
      setUnusualAlerts(res.unusualConsumptionAlerts || []);
      setLeadDays(res.meta?.reminderLeadDays || 3);
    } catch (err: any) {
      setError(err.message || 'Failed to load date review queue');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAlerts();
  }, [activeOrg?.id]);

  const filteredAlerts = alerts.filter((a) => {
    if (urgencyFilter === 'all') return true;
    return a.urgency === urgencyFilter;
  });

  const overdueCount = alerts.filter((a) => a.urgency === 'overdue').length;
  const dueTodayCount = alerts.filter((a) => a.urgency === 'due_today').length;
  const upcomingCount = alerts.filter((a) => a.urgency === 'upcoming').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">
            Stock Alerts &amp; Date Review Queue
          </h1>
          <p className="text-xs text-charcoal-500 mt-0.5">
            Warnings about low stock, recorded dates, and unusual consumption.{' '}
            <Link to="/app/stock-movements" className="text-forest-700 font-semibold underline hover:text-forest-800">
              View Stock Movements
            </Link>{' '}
            for the historical record of quantity changes.
          </p>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      {/* Mandatory Food Safety Safequard Box */}
      <Card className="bg-amber-50/60 border-amber-200">
        <div className="flex gap-3 text-amber-900 text-xs">
          <ShieldCheck className="w-5 h-5 text-amber-700 flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="font-semibold text-sm text-amber-950">Food Safety & Operational Policy</h4>
            <p className="leading-relaxed">
              Dates displayed here are <strong>strictly operator-recorded packaging labels</strong>. Reminders prompt kitchen staff to physically inspect stock and apply your organization's approved food handling, prep, or disposal policies. FreshLoop <strong>never</strong> certifies safety or modifies dates.
            </p>
          </div>
        </div>
      </Card>

      {/* Low-Stock Alerts Section */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between w-full">
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Low-Stock & Par Level Alerts ({lowStockAlerts.length})
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="py-6 text-center text-xs text-charcoal-400">Checking par stock levels...</div>
          ) : lowStockAlerts.length === 0 ? (
            <div className="py-6 text-center text-xs text-charcoal-500">
              All ingredients with configured minimum stock levels are above their reorder thresholds.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {lowStockAlerts.map((item: any) => (
                <div
                  key={item.ingredientId}
                  className={`p-3.5 rounded-lg border flex items-start justify-between gap-3 ${
                    item.status === 'out_of_stock'
                      ? 'bg-red-50/70 border-red-200'
                      : 'bg-amber-50/60 border-amber-200'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-charcoal-900">{item.ingredientName}</span>
                      <Badge variant={item.status === 'out_of_stock' ? 'danger' : 'warning'}>
                        {item.status === 'out_of_stock' ? 'Out of Stock' : 'Low Stock'}
                      </Badge>
                    </div>
                    <p className="text-xs text-charcoal-600">{item.explanation}</p>
                    {item.supplier && (
                      <p className="text-[11px] text-charcoal-500">Supplier: {item.supplier}</p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-bold font-mono text-charcoal-900">
                      {item.currentOnHand} / {item.minStockLevel} {item.unit}
                    </div>
                    <div className="text-[11px] text-charcoal-500">Short by {item.deficit} {item.unit}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Unusual Consumption Alerts Section */}
      {unusualAlerts.length > 0 && (
        <Card className="border-purple-200 bg-purple-50/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-purple-900">
              <AlertTriangle className="w-4 h-4 text-purple-600" />
              Unusual Consumption Spikes ({unusualAlerts.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {unusualAlerts.map((u: any) => (
                <div key={u.ingredientId} className="p-3.5 rounded-lg border border-purple-200 bg-white flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-charcoal-900">{u.ingredientName}</span>
                      <Badge variant="warning">{u.spikeMultiplier}x Baseline</Badge>
                    </div>
                    <p className="text-xs text-charcoal-600 mt-1">{u.explanation}</p>
                  </div>
                  <div className="text-right shrink-0 font-mono text-xs font-bold text-purple-800">
                    {u.recent7dQty} {u.unit} (7d)
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Urgency Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          onClick={() => setUrgencyFilter('overdue')}
          className={`p-4 rounded-xl border text-left transition-all ${
            urgencyFilter === 'overdue'
              ? 'border-red-400 bg-red-50/70 shadow-sm ring-2 ring-red-400'
              : 'border-gray-200 bg-white hover:border-gray-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-red-800 uppercase">Past Recorded Date</span>
            <span className="w-2.5 h-2.5 rounded-full bg-red-500"></span>
          </div>
          <div className="mt-2 text-2xl font-bold text-red-900">{overdueCount}</div>
          <p className="mt-1 text-[11px] text-red-700">Immediate operator review required</p>
        </button>

        <button
          onClick={() => setUrgencyFilter('due_today')}
          className={`p-4 rounded-xl border text-left transition-all ${
            urgencyFilter === 'due_today'
              ? 'border-amber-400 bg-amber-50/70 shadow-sm ring-2 ring-amber-400'
              : 'border-gray-200 bg-white hover:border-gray-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-800 uppercase">Due Today</span>
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-900">{dueTodayCount}</div>
          <p className="mt-1 text-[11px] text-amber-700">Prioritize usage or processing</p>
        </button>

        <button
          onClick={() => setUrgencyFilter('upcoming')}
          className={`p-4 rounded-xl border text-left transition-all ${
            urgencyFilter === 'upcoming'
              ? 'border-forest-400 bg-forest-50/70 shadow-sm ring-2 ring-forest-400'
              : 'border-gray-200 bg-white hover:border-gray-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-forest-800 uppercase">Upcoming ({leadDays}d Window)</span>
            <span className="w-2.5 h-2.5 rounded-full bg-forest-500"></span>
          </div>
          <div className="mt-2 text-2xl font-bold text-forest-900">{upcomingCount}</div>
          <p className="mt-1 text-[11px] text-forest-700">Approaching review threshold</p>
        </button>
      </div>

      {/* Review Queue Table */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between w-full">
            <CardTitle>Active Review Queue ({filteredAlerts.length})</CardTitle>
            {urgencyFilter !== 'all' && (
              <Button variant="ghost" size="sm" onClick={() => setUrgencyFilter('all')}>
                Show All ({alerts.length})
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="py-12 text-center text-xs text-charcoal-400">
              Checking active batches against reminder policies...
            </div>
          ) : filteredAlerts.length === 0 ? (
            <div className="py-12 text-center">
              <div className="w-10 h-10 rounded-full bg-forest-50 text-forest-600 flex items-center justify-center mx-auto mb-2">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-semibold text-charcoal-800">Review queue clear</h4>
              <p className="text-xs text-charcoal-500 mt-1 max-w-sm mx-auto">
                No active inventory batches have recorded dates due within your organization's {leadDays}-day window.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAlerts.map((alert) => (
                <div
                  key={alert.batchId}
                  className={`p-4 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all ${
                    alert.urgency === 'overdue'
                      ? 'border-red-200 bg-red-50/40'
                      : alert.urgency === 'due_today'
                      ? 'border-amber-200 bg-amber-50/40'
                      : 'border-forest-200 bg-forest-50/30'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          alert.urgency === 'overdue'
                            ? 'danger'
                            : alert.urgency === 'due_today'
                            ? 'warning'
                            : 'default'
                        }
                        size="sm"
                      >
                        {alert.urgency.replace('_', ' ').toUpperCase()}
                      </Badge>
                      <h4 className="font-bold text-sm text-charcoal-900">
                        {alert.ingredientName}
                      </h4>
                      <span className="text-xs font-mono font-semibold text-forest-700 bg-white px-2 py-0.5 rounded border border-gray-200">
                        {alert.batchNumber}
                      </span>
                    </div>

                    <p className="text-xs text-charcoal-600">
                      {alert.explanation}
                    </p>

                    <div className="flex items-center gap-4 text-xs text-charcoal-500 pt-1">
                      <span><strong>Location:</strong> {alert.location}</span>
                      <span><strong>Remaining:</strong> {alert.currentQuantity} {alert.unit}</span>
                      <span><strong>Label:</strong> {alert.dateLabelType} ({new Date(alert.operatorRecordedDate).toLocaleDateString()})</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end md:self-center">
                    <Link
                      to={`/app/batches?batchId=${encodeURIComponent(alert.batchId || '')}&search=${encodeURIComponent(alert.batchNumber || '')}`}
                    >
                      <Button variant="outline" size="sm">
                        Inspect Batch
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
