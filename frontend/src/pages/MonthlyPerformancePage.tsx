import React, { useState, useEffect } from 'react';
import {
  FileDown,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  Plus,
  Trash2,
  Building2,
  Calendar,
  Sparkles,
  HandHeart,
  Info,
  Package,
  AlertTriangle,
  Download,
  BarChart3,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { useAuth } from '../features/auth/AuthContext';
import { api, downloadAuthorizedFile } from '../lib/api';
import { formatCurrency } from '../lib/format';

type BiPreset = 'this_month' | 'last_month' | 'last_3_months' | 'last_6_months' | 'this_year' | 'custom';

const PRESET_OPTIONS: Array<{ id: BiPreset; label: string }> = [
  { id: 'this_month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'last_3_months', label: 'Last 3 Months' },
  { id: 'last_6_months', label: 'Last 6 Months' },
  { id: 'this_year', label: 'This Year' },
  { id: 'custom', label: 'Custom Range' },
];

const CHART_COLORS = ['#15803d', '#0284c7', '#d97706', '#dc2626', '#7c3aed', '#0d9488', '#64748b'];

function getCurrentIstMonth(): string {
  const ist = new Date(Date.now() + 5.5 * 3600000);
  return ist.toISOString().slice(0, 7);
}

function getCurrentIstDate(): string {
  const ist = new Date(Date.now() + 5.5 * 3600000);
  return ist.toISOString().slice(0, 10);
}

function ChartEmptyState({ message }: { message?: string }) {
  return (
    <div className="h-64 flex flex-col items-center justify-center text-center px-4 rounded-lg bg-emerald-50/30 border border-dashed border-emerald-200 text-xs text-charcoal-500">
      <BarChart3 className="w-6 h-6 text-emerald-600/70 mb-2" />
      <p className="font-medium text-charcoal-700">
        {message || 'No sufficient historical data available for this chart yet.'}
      </p>
    </div>
  );
}

export default function MonthlyPerformancePage() {
  const { activeOrg, hasPermission } = useAuth();
  const [preset, setPreset] = useState<BiPreset>('last_3_months');
  const [customStart, setCustomStart] = useState<string>(() => `${getCurrentIstMonth()}-01`);
  const [customEnd, setCustomEnd] = useState<string>(getCurrentIstDate);
  const [month, setMonth] = useState<string>(getCurrentIstMonth);
  const [branchId, setBranchId] = useState<string>('');
  const [branches, setBranches] = useState<Array<{ id: string; name: string }>>([]);

  const [biData, setBiData] = useState<any | null>(null);
  const [report, setReport] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Add operating expense modal
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [expCategory, setExpCategory] = useState('rent');
  const [expDescription, setExpDescription] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  const canManageExpenses =
    activeOrg?.role === 'owner' || activeOrg?.role === 'admin' || activeOrg?.role === 'manager';
  const canExport = hasPermission('reports:export');

  const loadBranches = async () => {
    if (!activeOrg) return;
    try {
      const res = await api.get<{ data: any[] }>('/v1/branches');
      setBranches((res.data || []).map((b) => ({ id: b.id || b._id, name: b.name })));
    } catch {
      setBranches([]);
    }
  };

  const buildBiParams = () => {
    const params = new URLSearchParams({ preset });
    if (preset === 'custom') {
      params.set('startDate', customStart);
      params.set('endDate', customEnd);
    }
    if (branchId) params.set('branchId', branchId);
    return params;
  };

  const loadAnalytics = async () => {
    if (!activeOrg) return;
    setLoading(true);
    setError(null);
    try {
      const biParams = buildBiParams();
      const monthlyParams = new URLSearchParams({ month });
      if (branchId) monthlyParams.set('branchId', branchId);

      const [biRes, monthlyRes] = await Promise.all([
        api.get<{ data: any }>(`/v1/reports/bi-dashboard?${biParams.toString()}`),
        api.get<{ data: any }>(`/v1/reports/monthly?${monthlyParams.toString()}`),
      ]);
      setBiData(biRes.data);
      setReport(monthlyRes.data);
    } catch (err: any) {
      setError(err.message || 'Failed to load business intelligence analytics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBranches();
  }, [activeOrg?.id]);

  useEffect(() => {
    if (preset === 'custom' && (!customStart || !customEnd)) return;
    loadAnalytics();
  }, [activeOrg?.id, preset, customStart, customEnd, month, branchId]);

  const handleDownloadPdf = async () => {
    setError(null);
    try {
      const params = buildBiParams();
      await downloadAuthorizedFile(
        `/v1/reports/monthly/pdf?${params.toString()}`,
        `freshloop-bi-report-${preset}.pdf`
      );
    } catch (err: any) {
      setError(err.message || 'Unable to download PDF report');
    }
  };

  const handleDownloadCsv = async (endpoint: string, filename: string) => {
    setError(null);
    try {
      await downloadAuthorizedFile(endpoint, filename);
    } catch (err: any) {
      setError(err.message || `Unable to download ${filename}`);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expDescription.trim() || !expAmount) return;
    setSavingExp(true);
    setError(null);
    try {
      await api.post('/v1/reports/monthly/expenses', {
        month,
        branchId: branchId || undefined,
        category: expCategory,
        description: expDescription.trim(),
        amount: Number(expAmount),
      });
      setExpenseOpen(false);
      setExpDescription('');
      setExpAmount('');
      setSuccess(`Operating expense recorded for ${month}.`);
      await loadAnalytics();
    } catch (err: any) {
      setError(err.message || 'Failed to record operating expense');
    } finally {
      setSavingExp(false);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    setError(null);
    try {
      await api.delete(`/v1/reports/monthly/expenses/${id}`);
      setSuccess('Operating expense removed.');
      await loadAnalytics();
    } catch (err: any) {
      setError(err.message || 'Failed to delete expense');
    }
  };

  const renderDelta = (pct: number | null, invertGood = false) => {
    if (pct === null || pct === undefined) {
      return <span className="text-[11px] text-charcoal-400">Insufficient prior-period baseline</span>;
    }
    const isUp = pct >= 0;
    const good = invertGood ? !isUp : isUp;
    return (
      <span
        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
          good ? 'text-emerald-700' : 'text-red-700'
        }`}
      >
        {isUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
        {isUp ? '+' : ''}
        {pct}% vs prior period
      </span>
    );
  };

  const hasFinancialTrend = Boolean(
    biData?.monthlyTrends?.some(
      (m: any) => m.revenue > 0 || m.totalExpenses > 0 || m.purchasingSpend > 0
    )
  );
  const hasWasteTrend = Boolean(
    biData?.wasteAnalytics?.monthlyTrend?.some((m: any) => m.wasteCost > 0 || m.wasteQuantity > 0)
  );
  const hasMovementsData = Boolean(
    biData?.inventoryAnalytics?.stockMovements?.some((m: any) => m.totalQuantity > 0)
  );
  const hasSurplusTrend = Boolean(
    biData?.sustainabilityAnalytics?.monthlyTrend?.some((m: any) => m.listedQty > 0 || m.collectedQty > 0)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Business Intelligence & Performance Analytics"
        technicalSubtitle="INR • Asia/Kolkata"
        description="Real-time financial performance, supplier spend, food wastage, inventory intelligence, and Community Connect sustainability analytics."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {branches.length > 0 && (
              <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-lg px-2.5 py-1.5">
                <Building2 className="w-3.5 h-3.5 text-charcoal-500" />
                <select
                  aria-label="Branch Filter"
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="text-xs font-semibold text-charcoal-800 focus:outline-none bg-transparent"
                >
                  <option value="">All Branches</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {canExport && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDownloadCsv('/v1/reports/export/valuation.csv', 'freshloop_inventory_valuation.csv')}
                >
                  <Download className="w-3.5 h-3.5 mr-1.5" />
                  Inventory CSV
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDownloadCsv('/v1/reports/export/movements.csv', 'freshloop_stock_movements.csv')}
                >
                  <Download className="w-3.5 h-3.5 mr-1.5" />
                  Movements CSV
                </Button>
                <Button variant="primary" size="sm" onClick={handleDownloadPdf} disabled={loading || !biData}>
                  <FileDown className="w-4 h-4 mr-1.5" />
                  Download BI PDF Report
                </Button>
              </>
            )}
          </div>
        }
      />

      {/* Date Filter Bar */}
      <Card className="p-3.5 bg-emerald-50/40 border-emerald-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESET_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPreset(opt.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  preset === opt.id
                    ? 'bg-forest-700 text-white shadow-xs'
                    : 'bg-white text-charcoal-700 border border-gray-200 hover:bg-emerald-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="font-semibold text-charcoal-700">From</label>
              <input
                type="date"
                aria-label="Custom Start Date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="bg-white border border-gray-300 rounded-lg px-2.5 py-1 text-xs font-medium text-charcoal-800"
              />
              <label className="font-semibold text-charcoal-700">To</label>
              <input
                type="date"
                aria-label="Custom End Date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="bg-white border border-gray-300 rounded-lg px-2.5 py-1 text-xs font-medium text-charcoal-800"
              />
            </div>
          )}

          {biData?.period && (
            <span className="text-[11px] font-medium text-charcoal-600">
              Showing: <strong>{biData.period.label}</strong> ({biData.period.startDateStr} to {biData.period.endDateStr})
            </span>
          )}
        </div>
      </Card>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-28 bg-white border border-gray-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : biData ? (
        <>
          {/* Data Quality Banner */}
          <Card className="p-4 bg-white border-emerald-200 text-xs space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-charcoal-900 flex items-center gap-1.5">
                <Info className="w-4 h-4 text-forest-700" />
                Data Transparency &amp; Accounting Policy ({biData.organizationName} • {biData.branchName})
              </span>
              <Badge variant={biData.period.isIncompletePeriod ? 'warning' : 'success'}>
                {biData.period.isIncompletePeriod ? 'Period In Progress' : 'Completed Period'}
              </Badge>
            </div>
            <p className="text-charcoal-600">
              Total Expenses = Confirmed Food Purchases + Logged Operating Expenses. Food waste cost is reported as an operational loss memo and is not double-counted as an accounting expense.
            </p>
            {biData.dataQuality?.missingInformation?.length > 0 && (
              <ul className="list-disc pl-5 text-amber-800 space-y-0.5">
                {biData.dataQuality.missingInformation.map((m: string, idx: number) => (
                  <li key={idx}>{m}</li>
                ))}
              </ul>
            )}
          </Card>

          {/* 6 Top KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <Card className="p-4 bg-white border-gray-200">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold uppercase text-charcoal-500">Total Revenue</span>
                <Badge variant={biData.dataQuality.hasRevenue ? 'success' : 'neutral'}>
                  {biData.dataQuality.hasRevenue ? 'Verified' : 'None'}
                </Badge>
              </div>
              <div className="mt-2 text-xl font-extrabold text-charcoal-900 font-mono">
                {formatCurrency(biData.kpis.totalRevenue.value)}
              </div>
              <div className="mt-1">{renderDelta(biData.kpis.totalRevenue.changePct)}</div>
            </Card>

            <Card className="p-4 bg-white border-gray-200">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold uppercase text-charcoal-500">Total Expenses</span>
                <Badge variant="neutral">Recorded</Badge>
              </div>
              <div className="mt-2 text-xl font-extrabold text-charcoal-900 font-mono">
                {formatCurrency(biData.kpis.totalExpenses.value)}
              </div>
              <div className="mt-1">{renderDelta(biData.kpis.totalExpenses.changePct, true)}</div>
            </Card>

            <Card className="p-4 bg-emerald-50/40 border-emerald-200">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold uppercase text-forest-800">Est. Net Profit/Loss</span>
                <Badge variant="info">Estimated</Badge>
              </div>
              <div
                className={`mt-2 text-xl font-extrabold font-mono ${
                  biData.kpis.estimatedNetProfit.value === null
                    ? 'text-charcoal-500'
                    : biData.kpis.estimatedNetProfit.value >= 0
                    ? 'text-emerald-800'
                    : 'text-red-700'
                }`}
              >
                {biData.kpis.estimatedNetProfit.value === null
                  ? 'Unavailable'
                  : formatCurrency(biData.kpis.estimatedNetProfit.value)}
              </div>
              <div className="mt-1">{renderDelta(biData.kpis.estimatedNetProfit.changePct)}</div>
            </Card>

            <Card className="p-4 bg-white border-gray-200">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold uppercase text-charcoal-500">Purchasing Spend</span>
                <Badge variant={biData.dataQuality.hasPurchases ? 'success' : 'neutral'}>
                  {biData.kpis.totalPurchasingSpend.purchaseCount} inv.
                </Badge>
              </div>
              <div className="mt-2 text-xl font-extrabold text-charcoal-900 font-mono">
                {formatCurrency(biData.kpis.totalPurchasingSpend.value)}
              </div>
              <div className="mt-1">{renderDelta(biData.kpis.totalPurchasingSpend.changePct, true)}</div>
            </Card>

            <Card className="p-4 bg-white border-gray-200">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold uppercase text-charcoal-500">Food Waste Cost</span>
                <Badge variant="warning">Estimated</Badge>
              </div>
              <div className="mt-2 text-xl font-extrabold text-red-700 font-mono">
                {formatCurrency(biData.kpis.totalWasteCost.value)}
              </div>
              <div className="mt-1">{renderDelta(biData.kpis.totalWasteCost.changePct, true)}</div>
            </Card>

            <Card className="p-4 bg-white border-gray-200">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold uppercase text-charcoal-500">Inventory Value</span>
                <Badge variant="success">Live</Badge>
              </div>
              <div className="mt-2 text-xl font-extrabold text-forest-800 font-mono">
                {formatCurrency(biData.kpis.currentInventoryValue.value)}
              </div>
              <p className="mt-1 text-[11px] text-charcoal-500">
                {biData.kpis.currentInventoryValue.activeBatchCount} batches &bull;{' '}
                {biData.kpis.currentInventoryValue.lowStockCount} low-stock
              </p>
            </Card>
          </div>

          {/* SECTION 1: FINANCIAL PERFORMANCE */}
          <div className="space-y-4">
            <h2 className="text-base font-bold text-charcoal-900 flex items-center gap-2">
              <span className="w-1.5 h-5 rounded-full bg-forest-700" />
              Financial Performance Analytics
            </h2>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* A. Monthly Revenue vs Expenses */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>Monthly Revenue vs Expenses</CardTitle>
                  <Badge variant="neutral">INR</Badge>
                </CardHeader>
                <CardContent>
                  {!hasFinancialTrend ? (
                    <ChartEmptyState />
                  ) : (
                    <div className="h-72">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={biData.monthlyTrends}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                          <XAxis dataKey="monthLabel" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
                          <Tooltip formatter={(val: number) => formatCurrency(val)} />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <Bar dataKey="revenue" name="Total Revenue" fill="#15803d" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="totalExpenses" name="Total Expenses" fill="#d97706" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* B. Profit & Loss Trend */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>Profit &amp; Loss Trend (Estimated)</CardTitle>
                  <Badge variant="info">Estimated P&amp;L</Badge>
                </CardHeader>
                <CardContent>
                  {!hasFinancialTrend ? (
                    <ChartEmptyState />
                  ) : (
                    <div className="h-72">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={biData.monthlyTrends}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                          <XAxis dataKey="monthLabel" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
                          <Tooltip formatter={(val: number) => formatCurrency(val)} />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#15803d" strokeWidth={2.5} dot={{ r: 4 }} />
                          <Line type="monotone" dataKey="totalExpenses" name="Expenses" stroke="#dc2626" strokeWidth={2} dot={{ r: 3 }} />
                          <Line type="monotone" dataKey="estimatedProfitLoss" name="Est. Profit / Loss" stroke="#0284c7" strokeWidth={2.5} strokeDasharray="5 3" dot={{ r: 4 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* C. Purchasing Spend Analysis by Supplier */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Purchasing Spend Distribution by Supplier</CardTitle>
                <Badge variant="neutral">{biData.purchasingBySupplier.length} supplier(s)</Badge>
              </CardHeader>
              <CardContent>
                {biData.purchasingBySupplier.length === 0 ? (
                  <ChartEmptyState message="No confirmed supplier purchases recorded for this period." />
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-center">
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={biData.purchasingBySupplier}
                            dataKey="totalSpend"
                            nameKey="supplierName"
                            cx="50%"
                            cy="50%"
                            innerRadius={55}
                            outerRadius={90}
                            paddingAngle={2}
                          >
                            {biData.purchasingBySupplier.map((_: any, idx: number) => (
                              <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(val: number) => formatCurrency(val)} />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-gray-50 text-charcoal-500 uppercase border-b border-gray-200">
                          <tr>
                            <th className="py-2 px-3">Supplier</th>
                            <th className="py-2 px-3 text-right">Invoices</th>
                            <th className="py-2 px-3 text-right">Share</th>
                            <th className="py-2 px-3 text-right">Spend</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {biData.purchasingBySupplier.map((s: any) => (
                            <tr key={s.supplierName}>
                              <td className="py-2 px-3 font-semibold text-charcoal-900">{s.supplierName}</td>
                              <td className="py-2 px-3 text-right text-charcoal-600">{s.invoiceCount}</td>
                              <td className="py-2 px-3 text-right text-charcoal-600">{s.sharePct}%</td>
                              <td className="py-2 px-3 text-right font-mono font-semibold text-charcoal-900">
                                {formatCurrency(s.totalSpend)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* SECTION 2: FOOD WASTAGE ANALYTICS */}
          <div className="space-y-4">
            <h2 className="text-base font-bold text-charcoal-900 flex items-center gap-2">
              <span className="w-1.5 h-5 rounded-full bg-red-600" />
              Food Wastage Analytics
            </h2>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* A. Waste Distribution Donut */}
              <Card>
                <CardHeader>
                  <CardTitle>Waste by Category</CardTitle>
                </CardHeader>
                <CardContent>
                  {biData.wasteAnalytics.byCategory.length === 0 ? (
                    <ChartEmptyState message="No waste events recorded in this period." />
                  ) : (
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={biData.wasteAnalytics.byCategory}
                            dataKey="totalQuantity"
                            nameKey="reason"
                            cx="50%"
                            cy="50%"
                            innerRadius={48}
                            outerRadius={82}
                            paddingAngle={2}
                          >
                            {biData.wasteAnalytics.byCategory.map((_: any, idx: number) => (
                              <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(val: number) => `${val} units`} />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* B. Top Wasted Ingredients */}
              <Card>
                <CardHeader>
                  <CardTitle>Top Wasted Ingredients</CardTitle>
                </CardHeader>
                <CardContent>
                  {biData.wasteAnalytics.topWastedIngredients.length === 0 ? (
                    <ChartEmptyState message="No wasted ingredients recorded in this period." />
                  ) : (
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={biData.wasteAnalytics.topWastedIngredients}
                          layout="vertical"
                          margin={{ left: 10, right: 16 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                          <XAxis type="number" tick={{ fontSize: 11 }} />
                          <YAxis type="category" dataKey="ingredientName" width={95} tick={{ fontSize: 10 }} />
                          <Tooltip
                            formatter={(val: number, _name: string, props: any) =>
                              `${val} ${props?.payload?.unit || ''} (${formatCurrency(props?.payload?.totalCost || 0)})`
                            }
                          />
                          <Bar dataKey="totalQuantity" name="Waste Qty" fill="#dc2626" radius={[0, 4, 4, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* C. Monthly Waste Trend */}
              <Card>
                <CardHeader>
                  <CardTitle>Monthly Waste Trend (Cost)</CardTitle>
                </CardHeader>
                <CardContent>
                  {!hasWasteTrend ? (
                    <ChartEmptyState message="No sufficient historical waste trend data yet." />
                  ) : (
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={biData.wasteAnalytics.monthlyTrend}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                          <XAxis dataKey="monthLabel" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip formatter={(val: number) => formatCurrency(val)} />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <Line type="monotone" dataKey="wasteCost" name="Waste Cost (INR)" stroke="#dc2626" strokeWidth={2.5} dot={{ r: 4 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>

          {/* SECTION 3: INVENTORY INTELLIGENCE */}
          <div className="space-y-4">
            <h2 className="text-base font-bold text-charcoal-900 flex items-center gap-2">
              <span className="w-1.5 h-5 rounded-full bg-sky-600" />
              Inventory Intelligence &amp; Stock Movements
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <Card className="p-4 bg-emerald-50/30 border-emerald-200">
                <span className="text-[11px] font-semibold uppercase text-charcoal-500">Live Inventory Value</span>
                <div className="mt-1 text-xl font-extrabold font-mono text-forest-800">
                  {formatCurrency(biData.inventoryAnalytics.currentInventoryValue)}
                </div>
              </Card>
              <Card className="p-4">
                <span className="text-[11px] font-semibold uppercase text-charcoal-500">Active Batches</span>
                <div className="mt-1 text-xl font-extrabold text-charcoal-900">
                  {biData.inventoryAnalytics.activeBatchCount}
                </div>
              </Card>
              <Card className="p-4">
                <span className="text-[11px] font-semibold uppercase text-charcoal-500">Low-Stock Alerts</span>
                <div className="mt-1 text-xl font-extrabold text-amber-700 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  {biData.inventoryAnalytics.lowStockCount}
                </div>
              </Card>
              <Card className="p-4">
                <span className="text-[11px] font-semibold uppercase text-charcoal-500">Expiring Within 7 Days</span>
                <div className="mt-1 text-xl font-extrabold text-red-700 flex items-center gap-1.5">
                  <Package className="w-4 h-4" />
                  {biData.inventoryAnalytics.expiringSoonCount}
                </div>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Stock Movement Summary (Transaction Deltas)</CardTitle>
                </CardHeader>
                <CardContent>
                  {!hasMovementsData ? (
                    <ChartEmptyState message="No stock movements recorded in this period." />
                  ) : (
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={biData.inventoryAnalytics.stockMovements}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                          <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip formatter={(val: number) => `${val} units`} />
                          <Bar dataKey="totalQuantity" name="Movement Qty" fill="#0284c7" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                  <p className="mt-2 text-[11px] text-charcoal-500">
                    {biData.inventoryAnalytics.historicalInventoryNote}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Top Ingredients by Usage</CardTitle>
                </CardHeader>
                <CardContent>
                  {biData.inventoryAnalytics.topUsedIngredients.length === 0 ? (
                    <ChartEmptyState message="No ingredient usage movements recorded in this period." />
                  ) : (
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={biData.inventoryAnalytics.topUsedIngredients}
                          layout="vertical"
                          margin={{ left: 10, right: 16 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                          <XAxis type="number" tick={{ fontSize: 11 }} />
                          <YAxis type="category" dataKey="ingredientName" width={95} tick={{ fontSize: 10 }} />
                          <Tooltip
                            formatter={(val: number, _name: string, props: any) =>
                              `${val} ${props?.payload?.unit || ''}`
                            }
                          />
                          <Bar dataKey="totalUsedQuantity" name="Used Qty" fill="#15803d" radius={[0, 4, 4, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>

          {/* SECTION 4: SUSTAINABILITY & COMMUNITY CONNECT */}
          <div className="space-y-4">
            <h2 className="text-base font-bold text-charcoal-900 flex items-center gap-2">
              <HandHeart className="w-4 h-4 text-forest-700" />
              Sustainability &amp; Surplus Food Redistribution
            </h2>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card className="p-5 space-y-3">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-gray-50 border border-gray-200">
                    <span className="text-[10px] uppercase font-semibold text-charcoal-500 block">Surplus Listed</span>
                    <span className="text-lg font-bold text-charcoal-900">
                      {biData.sustainabilityAnalytics.surplusListedQty} units
                    </span>
                    <span className="text-[11px] text-charcoal-500 block">
                      {biData.sustainabilityAnalytics.surplusListingsCount} listing(s)
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                    <span className="text-[10px] uppercase font-semibold text-emerald-800 block">Verified Collected</span>
                    <span className="text-lg font-bold text-emerald-900">
                      {biData.sustainabilityAnalytics.surplusCollectedQty} units
                    </span>
                    <span className="text-[11px] text-emerald-700 block">
                      {biData.sustainabilityAnalytics.collectionsCompletedCount} collection(s)
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200">
                    <span className="text-[10px] uppercase font-semibold text-amber-800 block">Surplus Remaining</span>
                    <span className="text-lg font-bold text-amber-900">
                      {biData.sustainabilityAnalytics.surplusRemainingQty} units
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-sky-50 border border-sky-200">
                    <span className="text-[10px] uppercase font-semibold text-sky-800 block">Recovery Rate</span>
                    <span className="text-lg font-bold text-sky-900">
                      {biData.sustainabilityAnalytics.collectionRatePct !== null
                        ? `${biData.sustainabilityAnalytics.collectionRatePct}%`
                        : 'N/A'}
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-charcoal-500">
                  {biData.sustainabilityAnalytics.methodologyNote}
                </p>
              </Card>

              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle>Monthly Surplus Listed vs Verified Collected</CardTitle>
                </CardHeader>
                <CardContent>
                  {!hasSurplusTrend ? (
                    <ChartEmptyState message="No Community Connect surplus listings or collections recorded in this period." />
                  ) : (
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={biData.sustainabilityAnalytics.monthlyTrend}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                          <XAxis dataKey="monthLabel" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <Bar dataKey="listedQty" name="Surplus Listed" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="collectedQty" name="Verified Collected" fill="#15803d" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      ) : null}

      {/* Operating Expense Entries (Month-scoped management) */}
      {report && (
        <Card>
          <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <CardTitle>Operating Expense Entries ({month})</CardTitle>
              <div className="flex items-center gap-1.5 bg-gray-50 border border-gray-200 rounded-lg px-2 py-1">
                <Calendar className="w-3.5 h-3.5 text-charcoal-500" />
                <input
                  type="month"
                  aria-label="Expense Month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="text-xs font-semibold text-charcoal-800 focus:outline-none bg-transparent"
                />
              </div>
            </div>
            {canManageExpenses && (
              <Button size="sm" variant="outline" onClick={() => setExpenseOpen(true)}>
                <Plus className="w-3.5 h-3.5 mr-1" /> Record Operating Expense
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {report.current.operatingExpenses.entries.length === 0 ? (
              <p className="text-xs text-charcoal-500 py-4">
                No operating expenses (rent, salaries, utilities, maintenance) recorded for {month}. Use{' '}
                <strong>Record Operating Expense</strong> to include fixed overheads without mixing them with food purchases.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-gray-50 text-charcoal-500 uppercase border-b border-gray-200">
                    <tr>
                      <th className="py-2 px-3">Category</th>
                      <th className="py-2 px-3">Description</th>
                      <th className="py-2 px-3 text-right">Amount</th>
                      {canManageExpenses && <th className="py-2 px-3 text-right">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {report.current.operatingExpenses.entries.map((ex: any) => (
                      <tr key={ex.id}>
                        <td className="py-2 px-3 capitalize font-semibold">{ex.category}</td>
                        <td className="py-2 px-3 text-charcoal-700">{ex.description}</td>
                        <td className="py-2 px-3 text-right font-mono font-semibold">
                          {formatCurrency(ex.amount)}
                        </td>
                        {canManageExpenses && (
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteExpense(ex.id)}
                              className="text-red-600 hover:text-red-700 p-1"
                              title="Delete expense entry"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Explainable Business Recommendations */}
      {report?.insights?.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-forest-700" />
              Explainable Business Recommendations ({report.month})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {report.insights.map((ins: any) => (
              <div
                key={ins.id}
                className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                  ins.severity === 'warning'
                    ? 'bg-amber-50/60 border-amber-200'
                    : ins.severity === 'positive'
                    ? 'bg-emerald-50/60 border-emerald-200'
                    : 'bg-gray-50 border-gray-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-charcoal-900 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5" />
                    {ins.title}
                  </span>
                  <Badge variant="neutral">Period: {ins.dataPeriod}</Badge>
                </div>
                <p className="text-charcoal-700">{ins.explanation}</p>
                <p className="font-semibold text-forest-800">Suggested Action: {ins.recommendation}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Add Operating Expense Modal */}
      <Modal isOpen={expenseOpen} onClose={() => setExpenseOpen(false)} title={`Add Operating Expense (${month})`}>
        <form onSubmit={handleAddExpense} className="space-y-4">
          <Select
            label="Category"
            value={expCategory}
            onChange={(e) => setExpCategory(e.target.value)}
            options={[
              { value: 'rent', label: 'Rent & Lease' },
              { value: 'salaries', label: 'Staff Salaries & Wages' },
              { value: 'utilities', label: 'Electricity, Gas & Water Utilities' },
              { value: 'maintenance', label: 'Equipment & Kitchen Maintenance' },
              { value: 'marketing', label: 'Marketing & Promotions' },
              { value: 'other', label: 'Other Operating Overhead' },
            ]}
          />
          <Input
            label="Description *"
            required
            value={expDescription}
            onChange={(e) => setExpDescription(e.target.value)}
            placeholder="e.g. Monthly kitchen rent"
          />
          <Input
            label="Amount (INR) *"
            type="number"
            step="0.01"
            min="0"
            required
            value={expAmount}
            onChange={(e) => setExpAmount(e.target.value)}
            placeholder="e.g. 45000"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setExpenseOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingExp}>
              {savingExp ? 'Saving...' : 'Save Expense'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
