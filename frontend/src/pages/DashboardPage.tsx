import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Boxes,
  AlertTriangle,
  Trash2,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  HandHeart,
  ClipboardList,
  Moon,
  Plus,
  ChevronDown,
  ChevronUp,
  Building2,
  Calendar,
  ListChecks,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { EmptyState } from '../components/ui/EmptyState';
import { PermissionGate } from '../components/ui/PermissionGate';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';
import { formatCurrency, formatDate } from '../lib/format';

function getGreeting(name?: string): string {
  const hour = new Date().getHours();
  const prefix = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return name ? `${prefix}, ${name}` : prefix;
}

const CATEGORY_PERMISSION: Record<string, string> = {
  stock: 'inventory:view',
  purchasing: 'receiving:view',
  community: 'community:view',
  safety: 'safety:view',
  operations: 'day_close:view',
};

export default function DashboardPage() {
  const { user, activeOrg, hasPermission } = useAuth();
  const tz = activeOrg?.timezone || 'Asia/Kolkata';

  const [selectedBranchId, setSelectedBranchId] = useState<string>('all');
  const [data, setData] = useState<any | null>(null);
  const [moves, setMoves] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [seedSuccess, setSeedSuccess] = useState<string | null>(null);
  const [showAllAttention, setShowAllAttention] = useState(false);
  const [showMoreInsights, setShowMoreInsights] = useState(false);
  const [dismissedSetup, setDismissedSetup] = useState(false);

  const canViewFinancials = hasPermission('reports:view') || hasPermission('purchasing:view');
  const canViewMoves = hasPermission('moves:view');
  const canActMoves = hasPermission('moves:act');

  const fetchDashboard = async (branchIdParam: string) => {
    if (!activeOrg) return;
    setLoading(true);
    setError(null);
    // Clear previous branch data immediately so stale branch numbers never linger
    setData(null);
    try {
      const qs = branchIdParam && branchIdParam !== 'all' ? `?branchId=${encodeURIComponent(branchIdParam)}` : '';
      const [metricsRes, movesRes] = await Promise.all([
        api.get<any>(`/v1/dashboard/metrics${qs}`),
        canViewMoves ? api.get<{ data: any[] }>('/v1/intelligence/moves').catch(() => ({ data: [] })) : Promise.resolve({ data: [] }),
      ]);
      setData(metricsRes.data);
      setMoves(movesRes.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load dashboard metrics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setSelectedBranchId('all');
    setDismissedSetup(false);
  }, [activeOrg?.id]);

  useEffect(() => {
    fetchDashboard(selectedBranchId);
  }, [activeOrg?.id, selectedBranchId]);

  const handleLoadDemoData = async () => {
    if (!activeOrg?.id) return;
    setSeeding(true);
    setSeedSuccess(null);
    setError(null);
    try {
      const res = await api.post<any>(`/v1/organizations/${activeOrg.id}/seed-demo`, {});
      const stats = res.data;
      setSeedSuccess(
        `Sample kitchen demo data loaded (${stats?.ingredientsCount ?? 20} ingredients, ${stats?.batchesCount ?? 26} batches).`
      );
      window.dispatchEvent(new Event('freshloop:data-updated'));
      await fetchDashboard(selectedBranchId);
    } catch (err: any) {
      setError(err.message || 'Failed to seed sample kitchen data');
    } finally {
      setSeeding(false);
    }
  };

  const handleMoveStatus = async (moveId: string, status: 'done' | 'dismissed') => {
    try {
      await api.patch(`/v1/intelligence/moves/${moveId}/status`, { status });
      setMoves((prev) => prev.filter((m) => m.id !== moveId && m._id !== moveId));
    } catch (err: any) {
      setError(err.message || 'Failed to update priority');
    }
  };

  const visibleAttention = useMemo(() => {
    const raw: any[] = data?.needsAttention || [];
    return raw.filter((item) => {
      const perm = CATEGORY_PERMISSION[item.category];
      return !perm || hasPermission(perm);
    });
  }, [data?.needsAttention, hasPermission]);

  const displayedAttention = showAllAttention ? visibleAttention : visibleAttention.slice(0, 5);

  const quickActions = useMemo(
    () =>
      [
        { label: 'Add Stock', to: '/app/purchases', icon: Plus, permission: 'purchasing:create' },
        { label: 'Count Stock', to: '/app/spot-counts', icon: ClipboardList, permission: 'spot_count:manage' },
        { label: 'Record Waste', to: '/app/waste', icon: Trash2, permission: 'waste:log' },
        { label: 'Close the Day', to: '/app/day-close', icon: Moon, permission: 'day_close:draft' },
        { label: 'Share Surplus', to: '/app/community', icon: HandHeart, permission: 'community:publish' },
        { label: 'View Requests', to: '/app/community', icon: Boxes, permission: 'community:view' },
      ].filter((a) => hasPermission(a.permission)),
    [hasPermission]
  );

  if (loading) {
    return (
      <div className="space-y-6" aria-label="Loading dashboard">
        <div className="h-10 w-72 bg-gray-200 rounded-xl animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-64 bg-white border border-gray-200 rounded-2xl animate-pulse" />
          <div className="h-64 bg-white border border-gray-200 rounded-2xl animate-pulse" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-gray-200 rounded-2xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const isBrandNewOrg =
    data?.activeBatchesCount === 0 &&
    data?.totalIngredientsCount === 0 &&
    (data?.recentMovements?.length ?? 0) === 0;

  const dayStatusBadge =
    data?.dayCloseTodayStatus === 'submitted'
      ? { label: 'Day Closed', variant: 'success' as const }
      : data?.dayCloseTodayStatus === 'draft'
      ? { label: 'Day Close Draft', variant: 'warning' as const }
      : { label: 'Day Close Pending', variant: 'neutral' as const };

  const setupChecklist = data?.setupChecklist;
  const showSetupChecklist =
    setupChecklist && !setupChecklist.isComplete && !dismissedSetup;

  return (
    <div className="space-y-6">
      {/* A. Header: Greeting, Date, Branch Selector, Day Status */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            {data?.isDemo && <Badge variant="warning">Sample Demo Data</Badge>}
            <Badge variant={dayStatusBadge.variant}>{dayStatusBadge.label}</Badge>
            {data?.aiStatus?.geminiConfigured && (
              <Badge variant="success">Gemini AI Connected</Badge>
            )}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-charcoal-900">
            {getGreeting(user?.name)}
          </h1>
          <p className="text-xs text-gray-500 mt-1 flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              {formatDate(new Date(), tz)}
            </span>
            <span>&bull;</span>
            <span>{activeOrg?.name}</span>
            <span>&bull;</span>
            <span className="font-medium text-charcoal-700">Scope: {data?.scopeLabel || 'All Branches'}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data?.branches && data.branches.length > 0 && (
            <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-full px-3 py-1.5">
              <Building2 className="w-3.5 h-3.5 text-forest-700" />
              <select
                aria-label="Select Branch"
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="text-xs font-semibold text-charcoal-800 bg-transparent focus:outline-none"
              >
                <option value="all">All Branches (Org-Wide)</option>
                {data.branches.map((b: any) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {isBrandNewOrg && (
            <PermissionGate permission="settings:manage">
              <Button size="sm" variant="secondary" onClick={handleLoadDemoData} isLoading={seeding}>
                <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                Load Sample Kitchen Data
              </Button>
            </PermissionGate>
          )}
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {seedSuccess && <Alert variant="success">{seedSuccess}</Alert>}

      {/* First-Time Setup Checklist for new or incomplete orgs */}
      {showSetupChecklist && (
        <Card className="border-emerald-200 bg-[#F0FDF4]/70">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div className="flex items-center gap-2">
              <ListChecks className="w-5 h-5 text-forest-700" />
              <div>
                <CardTitle>Getting Started Checklist</CardTitle>
                <p className="text-xs text-gray-600">
                  {setupChecklist.completedCount} of {setupChecklist.totalCount} steps completed from real workspace records.
                </p>
              </div>
            </div>
            {!isBrandNewOrg && (
              <button
                type="button"
                onClick={() => setDismissedSetup(true)}
                aria-label="Dismiss setup checklist"
                className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {setupChecklist.steps.map((step: any) => (
                <div
                  key={step.id}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl bg-white border border-emerald-100 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${
                        step.completed ? 'text-emerald-600' : 'text-gray-300'
                      }`}
                    />
                    <span className={step.completed ? 'line-through text-gray-400' : 'font-medium text-charcoal-800'}>
                      {step.label}
                    </span>
                  </div>
                  {!step.completed && (
                    <Link
                      to={step.to}
                      className="text-[11px] font-semibold text-forest-700 hover:underline shrink-0"
                    >
                      {step.actionLabel} &rarr;
                    </Link>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* D. Quick Actions Bar (up to 6 role-filtered actions) */}
      {quickActions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Link key={action.label} to={action.to}>
                <Button size="sm" variant="outline" className="bg-white">
                  <Icon className="w-3.5 h-3.5 mr-1.5 text-forest-700" />
                  {action.label}
                </Button>
              </Link>
            );
          })}
        </div>
      )}

      {/* B & C: Needs Attention + Today's 3 Priorities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* B. Needs Attention */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Needs Attention</CardTitle>
              <p className="text-xs text-gray-500 mt-0.5">
                Urgent stock, delivery, safety, and recovery items from your records.
              </p>
            </div>
            {visibleAttention.length > 5 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowAllAttention((prev) => !prev)}
              >
                {showAllAttention ? 'Show Top 5' : `View All (${visibleAttention.length})`}
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {visibleAttention.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="Nothing urgent right now"
                description="No low-stock items, expiring batches, pending NGO requests, or open safety alerts."
              />
            ) : (
              <div className="space-y-2.5">
                {displayedAttention.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl border border-gray-100 bg-gray-50/70"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Badge variant={item.severity === 'high' ? 'danger' : 'warning'}>
                          {item.severity === 'high' ? 'Urgent' : 'Attention'}
                        </Badge>
                        <span className="text-xs font-bold text-charcoal-900">{item.title}</span>
                      </div>
                      <p className="text-[11px] text-gray-600">{item.description}</p>
                    </div>
                    <Link to={item.to} className="shrink-0">
                      <Button size="sm" variant="outline">
                        {item.actionLabel} <ArrowRight className="w-3 h-3 ml-1" />
                      </Button>
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* C. Today's 3 Priorities */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Today’s 3 Priorities</CardTitle>
              <p className="text-xs text-gray-500 mt-0.5">
                Evidence-backed next moves derived from your operational history.
              </p>
            </div>
            {canViewMoves && (
              <Link to="/app/intelligence" className="text-xs font-semibold text-forest-700 hover:underline">
                Where Money Leaks &rarr;
              </Link>
            )}
          </CardHeader>
          <CardContent>
            {!canViewMoves ? (
              <EmptyState
                icon={ShieldCheck}
                title="Role-focused workspace"
                description="Use the quick actions above for your daily tasks."
              />
            ) : moves.length === 0 ? (
              <EmptyState
                icon={Sparkles}
                title="No urgent priorities generated today"
                description="When price spikes, high waste, or expiring batches are detected, up to 3 clear priorities appear here."
              />
            ) : (
              <div className="space-y-2.5">
                {moves.slice(0, 3).map((move: any) => {
                  const id = move.id || move._id;
                  const title = move.actionTitle || move.title;
                  const whyItMatters = move.evidence?.[0]?.label || move.evidenceSummary;
                  const targetLink = move.link || move.actionLink || '/app/intelligence';
                  return (
                    <div
                      key={id}
                      className="p-3.5 rounded-xl border border-emerald-100 bg-[#ECFCCB]/35 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-charcoal-900">{title}</span>
                        <Badge variant={move.priority === 'high' ? 'danger' : 'info'}>
                          {String(move.priority || 'medium').toUpperCase()}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-gray-700">{move.reason}</p>
                      {whyItMatters && (
                        <p className="text-[11px] text-gray-500">Evidence: {whyItMatters}</p>
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <Link
                          to={targetLink}
                          className="text-xs font-semibold text-forest-700 hover:underline inline-flex items-center gap-1"
                        >
                          Take Action <ArrowRight className="w-3 h-3" />
                        </Link>
                        {canActMoves && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleMoveStatus(id, 'done')}
                              className="text-[11px] font-semibold text-emerald-700 hover:underline"
                            >
                              Mark Done
                            </button>
                            <span className="text-gray-300">|</span>
                            <button
                              type="button"
                              onClick={() => handleMoveStatus(id, 'dismissed')}
                              className="text-[11px] text-gray-500 hover:underline"
                            >
                              Dismiss
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* E. Performance Overview (4 Meaningful KPIs) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. Weekly Waste Cost */}
        <Card>
          <span className="text-xs font-semibold uppercase text-gray-500">Weekly Waste Cost (7d)</span>
          <div className="mt-2 text-2xl font-extrabold font-mono text-charcoal-900">
            {canViewFinancials
              ? data?.kpis?.weeklyWasteCost?.eventsCount > 0
                ? formatCurrency(data.kpis.weeklyWasteCost.value, data?.currency || 'INR')
                : 'No records (7d)'
              : `${data?.kpis?.weeklyWasteCost?.eventsCount ?? 0} waste logs`}
          </div>
          <p className="mt-1 text-[11px] text-gray-500">
            {canViewFinancials && data?.kpis?.weeklyWasteCost?.hasComparison
              ? `Prior 7d: ${formatCurrency(data.kpis.weeklyWasteCost.previousValue, data?.currency || 'INR')}`
              : data?.kpis?.weeklyWasteCost?.definition}
          </p>
        </Card>

        {/* 2. Food Portions Recovered */}
        <Card>
          <span className="text-xs font-semibold uppercase text-gray-500">Food Portions Recovered</span>
          <div className="mt-2 text-2xl font-extrabold font-mono text-emerald-700">
            {data?.kpis?.portionsRecovered?.value ?? 0}
          </div>
          <p className="mt-1 text-[11px] text-gray-500">
            {data?.kpis?.portionsRecovered?.completedCount ?? 0} completed NGO handover(s).
          </p>
        </Card>

        {/* 3. Stock Alerts */}
        <Card>
          <span className="text-xs font-semibold uppercase text-gray-500">Stock Alerts</span>
          <div className="mt-2 text-2xl font-extrabold font-mono text-amber-700">
            {data?.kpis?.stockAlerts?.value ?? 0}
          </div>
          <p className="mt-1 text-[11px] text-gray-500">
            {data?.kpis?.stockAlerts?.lowStockCount ?? 0} low stock &bull;{' '}
            {data?.kpis?.stockAlerts?.expiringCount ?? 0} nearing date
          </p>
        </Card>

        {/* 4. Days Closed This Month */}
        <Card>
          <span className="text-xs font-semibold uppercase text-gray-500">Days Closed This Month</span>
          <div className="mt-2 text-2xl font-extrabold font-mono text-charcoal-900">
            {data?.kpis?.daysClosedThisMonth?.value ?? 0}
          </div>
          <p className="mt-1 text-[11px] text-gray-500">
            Today: <span className="font-semibold capitalize">{data?.dayCloseTodayStatus || 'pending'}</span>
          </p>
        </Card>
      </div>

      {/* F. More Insights (Collapsible Secondary Analytics & Pillar Summaries) */}
      <Card>
        <button
          type="button"
          onClick={() => setShowMoreInsights((prev) => !prev)}
          aria-expanded={showMoreInsights}
          className="w-full flex items-center justify-between text-left"
        >
          <div>
            <h2 className="text-base font-bold text-charcoal-900">More Insights & Pillar Summaries</h2>
            <p className="text-xs text-gray-500">
              View Smart Stock valuation, Community Connect pipeline, 30-day waste breakdown, and recent activity.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-forest-700">
            {showMoreInsights ? 'Hide' : 'Show'}
            {showMoreInsights ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        {showMoreInsights && (
          <div className="mt-6 pt-6 border-t border-gray-100 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="p-5 rounded-2xl bg-[#ECFCCB]/55 border border-lime-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold text-charcoal-900">Smart Stock & Inventory</h3>
                  <Link to="/app/batches" className="text-xs font-semibold text-forest-700 hover:underline">
                    Open Workspace &rarr;
                  </Link>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-3 rounded-xl bg-white">
                    <span className="text-gray-500 block">Ingredients</span>
                    <strong className="text-base font-mono">{data?.totalIngredientsCount ?? 0}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-white">
                    <span className="text-gray-500 block">Active Batches</span>
                    <strong className="text-base font-mono">{data?.activeBatchesCount ?? 0}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-white">
                    <span className="text-gray-500 block">Stock Value</span>
                    <strong className="text-base font-mono">
                      {canViewFinancials ? formatCurrency(data?.totalInventoryValue ?? 0, data?.currency || 'INR') : 'Restricted'}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-[#FFF4E5]/85 border border-amber-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold text-charcoal-900">Community Connect</h3>
                  <Link to="/app/community" className="text-xs font-semibold text-amber-900 hover:underline">
                    Open Tracker &rarr;
                  </Link>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-3 rounded-xl bg-white">
                    <span className="text-gray-500 block">Surplus Listed</span>
                    <strong className="text-base font-mono">{data?.communitySummary?.availableListingsCount ?? 0}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-white">
                    <span className="text-gray-500 block">Active Pickups</span>
                    <strong className="text-base font-mono">{data?.communitySummary?.activePickupsCount ?? 0}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-white">
                    <span className="text-gray-500 block">Verified NGOs</span>
                    <strong className="text-base font-mono">{data?.communitySummary?.verifiedNgoCount ?? 0}</strong>
                  </div>
                </div>
              </div>
            </div>

            {data?.wasteByReason && data.wasteByReason.length > 0 && (
              <div>
                <h3 className="text-sm font-bold text-charcoal-900 mb-3">30-Day Waste by Reason</h3>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.wasteByReason}>
                      <XAxis dataKey="reason" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="totalQuantity" fill="#15803D" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
