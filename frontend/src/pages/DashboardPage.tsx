import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
  Boxes, 
  Apple, 
  AlertTriangle, 
  Trash2, 
  ArrowLeftRight, 
  TrendingUp, 
  Clock, 
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Sparkles
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  PieChart, 
  Pie, 
  Cell 
} from 'recharts';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';

const COLORS = ['#2d6a4f', '#d97706', '#ef4444', '#3b82f6', '#8b5cf6', '#ec4899', '#64748b'];

export default function DashboardPage() {
  const { activeOrg } = useAuth();
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [seedSuccess, setSeedSuccess] = useState<string | null>(null);

  const fetchMetrics = async () => {
    if (!activeOrg) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<any>('/v1/dashboard/metrics');
      setData(res.data);
    } catch (err: any) {
      setError(err.message || 'Failed to load dashboard metrics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics();
  }, [activeOrg?.id]);

  const handleLoadDemoData = async () => {
    if (!activeOrg?.id) return;
    setSeeding(true);
    setSeedSuccess(null);
    setError(null);
    try {
      const res = await api.post<any>(`/v1/organizations/${activeOrg.id}/seed-demo`, {});
      const stats = res.data;
      setSeedSuccess(
        `Sample kitchen demo data loaded! (${stats?.ingredientsCount ?? 20} ingredients, ${stats?.batchesCount ?? 26} batches, ${stats?.movementsCount ?? 82} stock movements, ${stats?.wasteCount ?? 16} waste records)`
      );
      window.dispatchEvent(new Event('freshloop:data-updated'));
      await fetchMetrics();
    } catch (err: any) {
      setError(err.message || 'Failed to seed sample kitchen data');
    } finally {
      setSeeding(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-48 bg-gray-200 rounded animate-pulse"></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-gray-200 rounded-xl p-5 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-64 bg-white border border-gray-200 rounded-xl animate-pulse" />
          <div className="h-64 bg-white border border-gray-200 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  const isBrandNewOrg = 
    data?.activeBatchesCount === 0 && 
    data?.totalIngredientsCount === 0 && 
    (data?.recentMovements?.length ?? 0) === 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">
            {activeOrg?.name} Dashboard
          </h1>
          <p className="text-xs text-charcoal-500 mt-0.5">
            Operational food inventory status, recorded-date queue, and waste intelligence.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleLoadDemoData}
            disabled={seeding}
            className="border-emerald-300 text-emerald-800 hover:bg-emerald-50"
            title="Load realistic kitchen ingredients, batches, stock movements, and waste logs"
          >
            <Sparkles className="w-4 h-4 mr-1.5 text-amber-500" />
            {seeding ? 'Loading Demo Data...' : 'Load Sample Kitchen Data'}
          </Button>
          <Link to="/app/batches">
            <Button variant="primary" size="sm">
              <Boxes className="w-4 h-4 mr-1.5" />
              Receive Stock
            </Button>
          </Link>
          <Link to="/app/waste">
            <Button variant="outline" size="sm">
              <Trash2 className="w-4 h-4 mr-1.5" />
              Log Waste
            </Button>
          </Link>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {seedSuccess && <Alert variant="success">{seedSuccess}</Alert>}

      {/* Brand New Organization Onboarding Callout */}
      {isBrandNewOrg && (
        <Card className="bg-forest-50/80 border-forest-200 p-6">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-forest-900">
                Welcome to FreshLoop! Let's set up your kitchen workspace.
              </h3>
              <p className="text-xs text-forest-800 max-w-xl">
                Get started by exploring sample restaurant data or adding your own ingredients and stock batch deliveries.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={handleLoadDemoData}
                disabled={seeding}
              >
                <Sparkles className="w-4 h-4 mr-1.5" />
                {seeding ? 'Loading Demo Data...' : 'Explore With Sample Kitchen Data'}
              </Button>
              <Link to="/app/ingredients">
                <Button variant="outline" size="sm">
                  <Apple className="w-4 h-4 mr-1.5" />
                  Add Ingredients
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      )}

      {/* 4 Primary Metric Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Active Batches */}
        <Card className="hover:border-forest-300 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-charcoal-500">Active Batches</span>
            <div className="p-2 rounded-lg bg-forest-50 text-forest-700">
              <Boxes className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-extrabold text-charcoal-900 font-mono">
            {data?.activeBatchesCount ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-charcoal-500 flex items-center justify-between">
            <span>Physical inventory lots</span>
            <Link to="/app/batches" className="text-forest-600 font-medium hover:underline">
              View &rarr;
            </Link>
          </div>
        </Card>

        {/* Ingredients & Low Stock Count */}
        <Card className="hover:border-forest-300 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-charcoal-500">Inventory Value</span>
            <div className="p-2 rounded-lg bg-sage-50 text-forest-700">
              <Apple className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-extrabold text-charcoal-900 font-mono">
            {new Intl.NumberFormat('en-US', { style: 'currency', currency: data?.currency || 'USD' }).format(data?.totalInventoryValue ?? 0)}
          </div>
          <div className="mt-1 text-[11px] text-charcoal-500 flex items-center justify-between">
            <span>{data?.totalIngredientsCount ?? 0} tracked ingredients</span>
            <Link to="/app/ingredients" className="text-forest-600 font-medium hover:underline">
              Catalogue &rarr;
            </Link>
          </div>
        </Card>

        {/* Review Queue & Low Stock Reminders */}
        <Card className="hover:border-amber-300 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-charcoal-500">Alerts & Queue</span>
            <div className={`p-2 rounded-lg ${(data?.reviewQueueCount ?? 0) + (data?.lowStockCount ?? 0) > 0 ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-charcoal-600'}`}>
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className={`mt-3 text-3xl font-extrabold font-mono ${(data?.reviewQueueCount ?? 0) + (data?.lowStockCount ?? 0) > 0 ? 'text-amber-700' : 'text-charcoal-900'}`}>
            {(data?.reviewQueueCount ?? 0) + (data?.lowStockCount ?? 0)}
          </div>
          <div className="mt-1 text-[11px] text-charcoal-500 flex items-center justify-between">
            <span>{data?.lowStockCount ?? 0} low stock &bull; {data?.reviewQueueCount ?? 0} date alerts</span>
            <Link to="/app/alerts" className="text-amber-700 font-semibold hover:underline">
              Inspect &rarr;
            </Link>
          </div>
        </Card>

        {/* Waste Recorded in 30 Days */}
        <Card className="hover:border-red-300 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-charcoal-500">Waste Cost (30d)</span>
            <div className="p-2 rounded-lg bg-red-50 text-red-700">
              <Trash2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-extrabold text-red-700 font-mono truncate">
            {new Intl.NumberFormat('en-US', { style: 'currency', currency: data?.currency || 'USD' }).format(data?.totalWasteCost30d ?? 0)}
          </div>
          <div className="mt-1 text-[11px] text-charcoal-500 flex items-center justify-between">
            <span>
              {data?.wasteByUnit && data.wasteByUnit.length > 0
                ? data.wasteByUnit.map((u: any) => `${u.quantity} ${u.unit}`).join(', ')
                : '0 units'}
            </span>
            <Link to="/app/waste" className="text-red-600 font-medium hover:underline">
              Waste log &rarr;
            </Link>
          </div>
        </Card>
      </div>

      {/* Visual Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Waste by Reason Bar Chart */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Waste Discarded by Reason (Last 30 Days)</CardTitle>
              <p className="text-xs text-charcoal-500 mt-0.5">
                Quantities logged by category from kitchen operations
              </p>
            </div>
          </CardHeader>
          <CardContent>
            {data?.wasteByReason && data.wasteByReason.length > 0 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.wasteByReason} margin={{ top: 10, right: 10, left: -20, bottom: 25 }}>
                    <XAxis 
                      dataKey="reason" 
                      tick={{ fontSize: 11 }} 
                      angle={-20} 
                      textAnchor="end" 
                      interval={0} 
                    />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip 
                      formatter={(val: any) => [`${val} units`, 'Quantity Discarded']}
                      labelStyle={{ fontWeight: 'bold' }}
                    />
                    <Bar dataKey="totalQuantity" fill="#d97706" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-64 flex flex-col items-center justify-center text-xs text-charcoal-400">
                <Trash2 className="w-8 h-8 text-gray-300 mb-2" />
                No waste events recorded in the last 30 days.
              </div>
            )}
          </CardContent>
        </Card>

        {/* Stock Movements Volume Distribution */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Stock Movement Volume (Last 30 Days)</CardTitle>
              <p className="text-xs text-charcoal-500 mt-0.5">
                Total operations recorded across the movement ledger
              </p>
            </div>
          </CardHeader>
          <CardContent>
            {data?.movementsByType && Object.values(data.movementsByType).some((v: any) => v > 0) ? (
              <div className="h-64 w-full flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[
                        { name: 'Receiving', value: data.movementsByType.receive || 0 },
                        { name: 'Usage', value: data.movementsByType.use || 0 },
                        { name: 'Adjustments', value: data.movementsByType.adjust || 0 },
                        { name: 'Waste Deductions', value: data.movementsByType.waste || 0 },
                      ].filter((d) => d.value > 0)}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      innerRadius={45}
                      paddingAngle={3}
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    >
                      {[0, 1, 2, 3].map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-64 flex flex-col items-center justify-center text-xs text-charcoal-400">
                <ArrowLeftRight className="w-8 h-8 text-gray-300 mb-2" />
                No stock movements logged in the last 30 days.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Live Activity Feeds */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Stock Movements Feed */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between w-full">
              <CardTitle>Recent Stock Movements</CardTitle>
              <Link to="/app/stock-movements" className="text-xs font-semibold text-forest-700 hover:underline">
                View Full Ledger &rarr;
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {data?.recentMovements && data.recentMovements.length > 0 ? (
              <div className="space-y-3">
                {data.recentMovements.map((m: any) => (
                  <div key={m.id} className="flex items-center justify-between text-xs py-2 border-b border-gray-100 last:border-0">
                    <div className="flex items-center gap-2.5">
                      <Badge
                        variant={
                          m.type === 'receive'
                            ? 'success'
                            : m.type === 'use'
                            ? 'info'
                            : m.type === 'waste'
                            ? 'danger'
                            : 'warning'
                        }
                        size="sm"
                      >
                        {m.type.toUpperCase()}
                      </Badge>
                      <div>
                        <span className="font-semibold text-charcoal-800 block">
                          {m.ingredientName} {m.batchNumber && <span className="font-mono text-[10px] text-charcoal-500">({m.batchNumber})</span>}
                        </span>
                        <span className="text-[11px] text-charcoal-500">{m.reason}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="font-mono font-bold text-charcoal-900 block">
                        {m.type === 'receive' ? '+' : '-'}{m.quantity} {m.unit}
                      </span>
                      <span className="text-[10px] text-charcoal-400">
                        {new Date(m.occurredAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-charcoal-400 py-6 text-center">
                No recent stock movements recorded.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Recent Waste Events Feed */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between w-full">
              <CardTitle>Recent Waste Incidents</CardTitle>
              <Link to="/app/waste" className="text-xs font-semibold text-red-700 hover:underline">
                View Waste Log &rarr;
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {data?.recentWasteEvents && data.recentWasteEvents.length > 0 ? (
              <div className="space-y-3">
                {data.recentWasteEvents.map((w: any) => (
                  <div key={w.id} className="flex items-center justify-between text-xs py-2 border-b border-gray-100 last:border-0">
                    <div className="flex items-center gap-2.5">
                      <Badge variant="danger" size="sm">
                        {w.reason}
                      </Badge>
                      <div>
                        <span className="font-semibold text-charcoal-800 block">
                          {w.ingredientName} {w.batchNumber && <span className="font-mono text-[10px] text-charcoal-500">({w.batchNumber})</span>}
                        </span>
                        <span className="text-[11px] text-charcoal-500">
                          {new Date(w.recordedAt).toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="font-mono font-bold text-red-700">
                        -{w.quantity} {w.unit}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-charcoal-400 py-6 text-center">
                No recent waste incidents recorded.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
