import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { formatCurrency } from '../lib/format';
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
  Sparkles,
  HandHeart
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
import { formatDate } from '../lib/format';
import { PermissionGate } from '../components/ui/PermissionGate';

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

  if (activeOrg?.role === 'staff') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">
              Kitchen Shift Home — {activeOrg?.name}
            </h1>
            <p className="text-xs text-charcoal-500 mt-0.5">
              Quick daily kitchen actions for {formatDate(new Date(), activeOrg?.timezone || 'Asia/Kolkata')}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/app/waste">
              <Button variant="primary" size="sm">
                <Trash2 className="w-4 h-4 mr-1.5" />
                Quick Log Waste
              </Button>
            </Link>
            <Link to="/app/batches">
              <Button variant="outline" size="sm">
                <Boxes className="w-4 h-4 mr-1.5" />
                Check Stock Batches
              </Button>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="p-5 border-forest-200 bg-forest-50/40">
            <div className="text-xs font-semibold uppercase text-forest-800">Active Stock Lots</div>
            <div className="mt-2 text-3xl font-extrabold text-charcoal-900 font-mono">
              {data?.activeBatchesCount ?? 0}
            </div>
            <p className="mt-1 text-xs text-charcoal-600">
              {data?.lowStockCount ?? 0} ingredients below minimum level
            </p>
            <Link to="/app/batches" className="mt-3 inline-flex items-center text-xs font-semibold text-forest-700 hover:underline">
              View Batches &rarr;
            </Link>
          </Card>

          <Card className="p-5 border-amber-200 bg-amber-50/40">
            <div className="text-xs font-semibold uppercase text-amber-800">Recorded-Date Alerts</div>
            <div className="mt-2 text-3xl font-extrabold text-amber-800 font-mono">
              {data?.reviewQueueCount ?? 0}
            </div>
            <p className="mt-1 text-xs text-charcoal-600">
              Items approaching their recorded review/expiry date
            </p>
            <Link to="/app/alerts" className="mt-3 inline-flex items-center text-xs font-semibold text-amber-800 hover:underline">
              Review Queue &rarr;
            </Link>
          </Card>

          <Card className="p-5 border-red-200 bg-red-50/30">
            <div className="text-xs font-semibold uppercase text-red-800">Log Kitchen Waste</div>
            <p className="mt-2 text-xs text-charcoal-600">
              Record spoilage, prep trim, or overproduction quickly so the team can spot patterns.
            </p>
            <Link to="/app/waste" className="mt-4 inline-flex items-center text-xs font-semibold text-red-700 hover:underline">
              Record Waste Event &rarr;
            </Link>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-forest-700 block">
            FreshLoop &bull; Food Operations Intelligence &amp; Community Platform
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900 mt-0.5">
            {activeOrg?.name}
          </h1>
          <p className="text-xs text-charcoal-500 mt-0.5">
            Manage kitchen stock intelligently and coordinate live surplus food redistribution with verified NGOs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PermissionGate permission="inventory:manage">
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
          </PermissionGate>
          <PermissionGate permission="waste:log">
            <Link to="/app/waste">
              <Button variant="outline" size="sm">
                <Trash2 className="w-4 h-4 mr-1.5" />
                Log Waste
              </Button>
            </Link>
          </PermissionGate>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {seedSuccess && <Alert variant="success">{seedSuccess}</Alert>}

      {/* Gemini AI Signal Bar */}
      {data?.aiStatus?.geminiConfigured ? (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-600" />
            </span>
            <span className="font-semibold">Gemini AI Configured</span>
            <span className="text-emerald-700 hidden sm:inline">
              &bull; Bill Snap invoice structuring active ({data?.aiStatus?.flaskReachable ? 'AI service online' : 'key loaded in backend'})
            </span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wider">
            Active
          </span>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 px-4 py-2 rounded-lg bg-gray-50 border border-gray-200 text-gray-600 text-xs">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-gray-400" />
            <span className="font-medium">Deterministic Analytics Mode</span>
            <span className="text-gray-500 hidden sm:inline">&bull; External Gemini key not configured</span>
          </div>
        </div>
      )}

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

      {/* Two Main Product Pillars (Elevate pastel-card style) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Pillar 1: Smart Stock & Inventory */}
        <Card className="border-lime-200 bg-[#ECFCCB]/55 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#14532D] text-[#D9F99D] flex items-center justify-center shadow-xs">
                  <Boxes className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#14532D]">Pillar 1</span>
                  <h2 className="font-display text-xl font-bold text-charcoal-900">Smart Stock &amp; Inventory</h2>
                </div>
              </div>
              <span className="text-xs font-mono font-bold text-[#14532D] bg-white px-3 py-1 rounded-full border border-lime-300/80">
                {formatCurrency(data?.totalInventoryValue ?? 0, data?.currency || 'INR')}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 mt-5 text-xs">
              <div className="p-3.5 rounded-2xl bg-white border border-lime-200/70">
                <span className="text-gray-500 block">Ingredients</span>
                <span className="text-xl font-extrabold font-mono text-charcoal-900">{data?.totalIngredientsCount ?? 0}</span>
              </div>
              <div className="p-3.5 rounded-2xl bg-white border border-lime-200/70">
                <span className="text-gray-500 block">Low-Stock / Date</span>
                <span className="text-xl font-extrabold font-mono text-amber-700">
                  {(data?.lowStockCount ?? 0) + (data?.reviewQueueCount ?? 0)}
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-white border border-lime-200/70">
                <span className="text-gray-500 block">Purchases (30d)</span>
                <span className="text-xl font-extrabold font-mono text-charcoal-900">{data?.recentPurchasesCount ?? 0}</span>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-lime-200/70 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-gray-700">
              {data?.activeBatchesCount ?? 0} active batches &bull; {data?.recentMovements?.length ?? 0} recent movements
            </span>
            <Link to="/app/batches">
              <Button size="sm" variant="primary">
                Open Stock Workspace <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </Link>
          </div>
        </Card>

        {/* Pillar 2: Community Connect */}
        <Card className="border-amber-200 bg-[#FFF4E5]/85 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#231113] text-[#F6EB4A] flex items-center justify-center shadow-xs">
                  <HandHeart className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-900">Pillar 2</span>
                  <h2 className="font-display text-xl font-bold text-charcoal-900">Community Connect</h2>
                </div>
              </div>
              <span className="text-xs font-mono font-bold text-amber-900 bg-white px-3 py-1 rounded-full border border-amber-200">
                {data?.communitySummary?.verifiedNgoCount ?? 0} Verified NGOs
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 mt-5 text-xs">
              <div className="p-3.5 rounded-2xl bg-white border border-amber-200/70">
                <span className="text-gray-500 block">Surplus Listed</span>
                <span className="text-xl font-extrabold font-mono text-charcoal-900">
                  {data?.communitySummary?.availableListingsCount ?? 0}
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-white border border-amber-200/70">
                <span className="text-gray-500 block">Requests / Pickups</span>
                <span className="text-xl font-extrabold font-mono text-amber-700">
                  {(data?.communitySummary?.incomingRequestsCount ?? 0) + (data?.communitySummary?.awaitingPickupCount ?? 0) + (data?.communitySummary?.activePickupsCount ?? 0)}
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-white border border-amber-200/70">
                <span className="text-gray-500 block">Food Recovered</span>
                <span className="text-xl font-extrabold font-mono text-emerald-700">
                  {data?.communitySummary?.totalFoodRecovered ?? 0}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-amber-200/70 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-gray-700">
              {data?.communitySummary?.activePickupsCount ?? 0} live pickups &bull; {data?.communitySummary?.completedCollectionsCount ?? 0} completed
            </span>
            <Link to="/app/community">
              <Button size="sm" variant="primary">
                Open Community Connect <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </Link>
          </div>
        </Card>
      </div>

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
            {formatCurrency(data?.totalInventoryValue ?? 0, data?.currency || 'INR')}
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
            {formatCurrency(data?.totalWasteCost30d ?? 0, data?.currency || 'INR')}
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
