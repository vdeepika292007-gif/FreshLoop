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
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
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
import { api } from '../lib/api';
import { formatCurrency } from '../lib/format';

function getCurrentIstMonth(): string {
  const ist = new Date(Date.now() + 5.5 * 3600000);
  return ist.toISOString().slice(0, 7);
}

export default function MonthlyPerformancePage() {
  const { activeOrg, hasPermission } = useAuth();
  const [month, setMonth] = useState<string>(getCurrentIstMonth);
  const [branchId, setBranchId] = useState<string>('');
  const [branches, setBranches] = useState<Array<{ id: string; name: string }>>([]);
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

  const loadReport = async () => {
    if (!activeOrg) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ month });
      if (branchId) params.set('branchId', branchId);
      const res = await api.get<{ data: any }>(`/v1/reports/monthly?${params.toString()}`);
      setReport(res.data);
    } catch (err: any) {
      setError(err.message || 'Failed to load monthly business performance');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBranches();
  }, [activeOrg?.id]);

  useEffect(() => {
    loadReport();
  }, [activeOrg?.id, month, branchId]);

  const handleDownloadPdf = async () => {
    setError(null);
    try {
      const params = new URLSearchParams({ month });
      if (branchId) params.set('branchId', branchId);
      const base = import.meta.env.VITE_API_URL || '/api';
      const resp = await fetch(`${base}/v1/reports/monthly/pdf?${params.toString()}`, {
        credentials: 'include',
      });
      if (!resp.ok) {
        throw new Error('Failed to generate PDF report');
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `freshloop-monthly-report-${month}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err.message || 'Unable to download PDF report');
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
      setSuccess('Operating expense recorded for this month.');
      await loadReport();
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
      await loadReport();
    } catch (err: any) {
      setError(err.message || 'Failed to delete expense');
    }
  };

  const renderDelta = (pct: number | null) => {
    if (pct === null) {
      return <span className="text-[11px] text-charcoal-400">No prior-month baseline</span>;
    }
    const positive = pct >= 0;
    return (
      <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${positive ? 'text-emerald-700' : 'text-amber-700'}`}>
        {positive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
        {positive ? '+' : ''}
        {pct}% vs {report?.previousMonth}
      </span>
    );
  };

  const chartData = report
    ? [
        {
          name: 'Revenue',
          Current: report.current.revenue.totalRecordedRevenue,
          Previous: report.comparison.previousTotals.revenue,
        },
        {
          name: 'Purchasing',
          Current: report.current.purchasing.totalPurchasingSpend,
          Previous: report.comparison.previousTotals.purchasingSpend,
        },
        {
          name: 'Op. Expenses',
          Current: report.current.operatingExpenses.totalOperatingExpenses,
          Previous: report.comparison.previousTotals.operatingExpenses,
        },
        {
          name: 'Waste Cost',
          Current: report.current.waste.totalWasteCost,
          Previous: report.comparison.previousTotals.wasteCost,
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monthly Business Performance & Financial Intelligence"
        technicalSubtitle="INR • Asia/Kolkata"
        description="Monthly revenue, purchasing, operating expenses, waste impact, food recovery, and explainable recommendations."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-lg px-2.5 py-1.5">
              <Calendar className="w-3.5 h-3.5 text-charcoal-500" />
              <input
                type="month"
                aria-label="Reporting Month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="text-xs font-semibold text-charcoal-800 focus:outline-none bg-transparent"
              />
            </div>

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
              <Button variant="primary" size="sm" onClick={handleDownloadPdf} disabled={loading || !report}>
                <FileDown className="w-4 h-4 mr-1.5" />
                Download PDF Report
              </Button>
            )}
          </div>
        }
      />

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      {loading ? (
        <div className="h-64 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : report ? (
        <>
          {/* Data Quality & Incomplete Period Notice */}
          <Card className="p-4 bg-amber-50/50 border-amber-200 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-amber-950 flex items-center gap-1.5">
                <Info className="w-4 h-4 text-amber-700" />
                Data Quality &amp; Accounting Transparency ({report.month} • {report.branchName})
              </span>
              <Badge variant={report.isIncompletePeriod ? 'warning' : 'success'}>
                {report.isIncompletePeriod ? 'Month In Progress' : 'Completed Period'}
              </Badge>
            </div>
            <p className="text-amber-900">{report.accountingNotes.noDoubleCountingPolicy}</p>
            {report.dataQuality.missingInformation.length > 0 && (
              <ul className="list-disc pl-5 text-amber-800 space-y-0.5">
                {report.dataQuality.missingInformation.map((m: string, idx: number) => (
                  <li key={idx}>{m}</li>
                ))}
              </ul>
            )}
          </Card>

          {/* Top Financial Overview Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase text-charcoal-500">Total Recorded Revenue</span>
                <Badge variant={report.dataQuality.hasRevenue ? 'success' : 'neutral'}>
                  {report.dataQuality.hasRevenue ? 'Verified' : 'Missing'}
                </Badge>
              </div>
              <div className="mt-2 text-2xl font-extrabold text-charcoal-900 font-mono">
                {formatCurrency(report.current.revenue.totalRecordedRevenue)}
              </div>
              <div className="mt-1">{renderDelta(report.comparison.revenueChangePct)}</div>
              <p className="text-[11px] text-charcoal-500 mt-1">
                Sales Records: {formatCurrency(report.current.revenue.salesRecordsRevenue)} &bull; Day Close:{' '}
                {formatCurrency(report.current.revenue.dayCloseFallbackRevenue)}
              </p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase text-charcoal-500">Food Purchasing Spend</span>
                <Badge variant={report.dataQuality.hasPurchases ? 'success' : 'neutral'}>
                  {report.dataQuality.hasPurchases ? 'Verified' : 'None'}
                </Badge>
              </div>
              <div className="mt-2 text-2xl font-extrabold text-charcoal-900 font-mono">
                {formatCurrency(report.current.purchasing.totalPurchasingSpend)}
              </div>
              <div className="mt-1">{renderDelta(report.comparison.purchasingChangePct)}</div>
              <p className="text-[11px] text-charcoal-500 mt-1">
                {report.current.purchasing.purchaseCount} confirmed invoice(s)
              </p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase text-charcoal-500">Operating Expenses</span>
                <Badge variant={report.dataQuality.hasOperatingExpenses ? 'success' : 'warning'}>
                  {report.dataQuality.hasOperatingExpenses ? 'Recorded' : 'Unavailable'}
                </Badge>
              </div>
              <div className="mt-2 text-2xl font-extrabold text-charcoal-900 font-mono">
                {formatCurrency(report.current.operatingExpenses.totalOperatingExpenses)}
              </div>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-[11px] text-charcoal-500">
                  {report.current.operatingExpenses.entryCount} entry/entries
                </span>
                {canManageExpenses && (
                  <button
                    type="button"
                    onClick={() => setExpenseOpen(true)}
                    className="text-[11px] font-semibold text-forest-700 hover:underline inline-flex items-center gap-0.5"
                  >
                    <Plus className="w-3 h-3" /> Add Expense
                  </button>
                )}
              </div>
            </Card>

            <Card className="p-4 border-forest-200 bg-forest-50/30">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase text-forest-800">
                  {report.accountingNotes.operatingResultLabel}
                </span>
                <Badge variant="info">Estimated</Badge>
              </div>
              <div className="mt-2 text-2xl font-extrabold text-forest-900 font-mono">
                {report.current.expensesSummary.estimatedOperatingResult === null
                  ? 'Unavailable'
                  : formatCurrency(report.current.expensesSummary.estimatedOperatingResult)}
              </div>
              <p className="text-[11px] text-charcoal-600 mt-1">
                Revenue minus total recorded expenses ({formatCurrency(report.current.expensesSummary.totalRecordedExpenses)})
              </p>
            </Card>
          </div>

          {/* Month-over-Month Chart & Supplier Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>
                  Month-over-Month Financial Comparison ({report.month} vs {report.previousMonth})
                </CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val: number) => formatCurrency(val)} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Current" name={report.month} fill="#15803d" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Previous" name={report.previousMonth} fill="#9ca3af" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Purchasing &amp; Supplier Spending</CardTitle>
                <Badge variant="neutral">{report.current.purchasing.supplierBreakdown.length} supplier(s)</Badge>
              </CardHeader>
              <CardContent>
                {report.current.purchasing.supplierBreakdown.length === 0 ? (
                  <p className="text-xs text-charcoal-500 py-8 text-center">
                    No confirmed supplier purchases recorded in {report.month}.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-gray-50 text-charcoal-500 uppercase border-b border-gray-200">
                        <tr>
                          <th className="py-2 px-3">Supplier</th>
                          <th className="py-2 px-3 text-right">Invoices</th>
                          <th className="py-2 px-3 text-right">Total Spend</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {report.current.purchasing.supplierBreakdown.map((s: any) => (
                          <tr key={s.supplierName}>
                            <td className="py-2.5 px-3 font-semibold text-charcoal-900">{s.supplierName}</td>
                            <td className="py-2.5 px-3 text-right text-charcoal-600">{s.invoiceCount}</td>
                            <td className="py-2.5 px-3 text-right font-mono font-semibold text-charcoal-900">
                              {formatCurrency(s.totalSpend)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Operating Expenses Breakdown */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Operating Expense Entries ({report.month})</CardTitle>
              {canManageExpenses && (
                <Button size="sm" variant="outline" onClick={() => setExpenseOpen(true)}>
                  <Plus className="w-3.5 h-3.5 mr-1" /> Record Operating Expense
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {report.current.operatingExpenses.entries.length === 0 ? (
                <p className="text-xs text-charcoal-500 py-4">
                  No operating expenses (rent, salaries, utilities, maintenance) recorded for {report.month}. Use{' '}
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

          {/* Waste, Inventory & Community Recovery */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Waste &amp; Active Inventory Analysis</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-red-50/60 border border-red-200">
                    <span className="text-[10px] uppercase font-semibold text-red-700 block">Waste Cost (Operational Loss)</span>
                    <span className="text-lg font-bold font-mono text-red-900">
                      {formatCurrency(report.current.waste.totalWasteCost)}
                    </span>
                    <div className="mt-0.5">{renderDelta(report.comparison.wasteCostChangePct)}</div>
                  </div>
                  <div className="p-3 rounded-lg bg-forest-50/60 border border-forest-200">
                    <span className="text-[10px] uppercase font-semibold text-forest-700 block">Active Inventory Value</span>
                    <span className="text-lg font-bold font-mono text-forest-900">
                      {formatCurrency(report.inventoryValuation.currentActiveInventoryValue)}
                    </span>
                    <span className="text-[11px] text-charcoal-600 block mt-0.5">
                      {report.inventoryValuation.activeBatchCount} active batch(es)
                    </span>
                  </div>
                </div>

                {report.current.waste.topIngredients.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-gray-100">
                    <span className="font-semibold text-charcoal-800 block">Top Wasted Ingredients</span>
                    {report.current.waste.topIngredients.map((w: any) => (
                      <div key={w.ingredientName} className="flex justify-between py-1 border-b border-gray-50">
                        <span>{w.ingredientName} ({w.totalQuantity} {w.unit})</span>
                        <span className="font-mono font-semibold text-red-700">{formatCurrency(w.totalCost)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <HandHeart className="w-4 h-4 text-forest-700" />
                  Sustainability &amp; Community Food Recovery
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-gray-50 border border-gray-200">
                    <span className="text-[10px] uppercase font-semibold text-charcoal-500 block">Surplus Published</span>
                    <span className="text-lg font-bold text-charcoal-900">
                      {report.current.recovery.surplusPublishedQuantity} units
                    </span>
                    <span className="text-[11px] text-charcoal-500 block">
                      {report.current.recovery.surplusListingsCount} listing(s)
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200">
                    <span className="text-[10px] uppercase font-semibold text-emerald-800 block">Verified Collected</span>
                    <span className="text-lg font-bold text-emerald-900">
                      {report.current.recovery.totalCollectedQuantity} units
                    </span>
                    <span className="text-[11px] text-emerald-700 block">
                      {report.current.recovery.collectionsCompletedCount} completed collection(s)
                    </span>
                  </div>
                </div>
                <p className="text-charcoal-500">
                  Only verified collected quantities (not uncollected listings) count toward recovered food impact.
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Explainable AI-Supported Recommendations */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-forest-700" />
                Explainable Monthly Business Recommendations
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
        </>
      ) : null}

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
