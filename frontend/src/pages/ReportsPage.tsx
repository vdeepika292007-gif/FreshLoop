import React, { useState, useEffect } from 'react';
import { BarChart3, Download, Calendar, Filter, FileText, ArrowRight, Printer, AlertTriangle, Building2, Plug } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { useAuth } from '../features/auth/AuthContext';
import { api, downloadAuthorizedFile } from '../lib/api';
import { formatCurrency } from '../lib/format';

export default function ReportsPage() {
  const { activeOrg } = useAuth();
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<'7' | '30' | '90'>('30');

  const fetchReports = async () => {
    if (!activeOrg) return;
    setLoading(true);
    setError(null);
    try {
      const days = parseInt(period, 10);
      const startDate = new Date(Date.now() - days * 86400000).toISOString();
      const res = await api.get<any>(`/v1/reports/summary?startDate=${startDate}`);
      setData(res.data);
    } catch (err: any) {
      setError(err.message || 'Failed to load report analytics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, [activeOrg?.id, period]);

  const handleDownloadCsv = async (endpoint: string, filename: string) => {
    setError(null);
    try {
      await downloadAuthorizedFile(endpoint, filename);
    } catch (err: any) {
      setError(err.message || `Failed to download ${filename}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">
            Reports & Exports
          </h1>
          <p className="text-xs text-charcoal-500 mt-0.5">
            Operational summaries, waste concentration analytics, and CSV data exports.
          </p>
        </div>

        {/* Period Selector & Print PDF */}
        <div className="flex flex-wrap items-center gap-2">
          {(['7', '30', '90'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`text-xs px-3 py-1.5 rounded-full font-medium transition-colors ${
                period === p
                  ? 'bg-forest-700 text-white shadow-xs'
                  : 'bg-gray-100 text-charcoal-600 hover:bg-gray-200'
              }`}
            >
              Last {p} Days
            </button>
          ))}
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="ml-1 print:hidden"
            title="Print or Save Report as PDF"
          >
            <Printer className="w-3.5 h-3.5 mr-1.5" />
            Export PDF / Print
          </Button>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      {/* Financial & Operational Valuation Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card className="p-5 border-forest-200 bg-forest-50/30">
          <div className="text-xs font-semibold uppercase text-charcoal-500">Current Active Inventory Value</div>
          <div className="mt-2 text-3xl font-extrabold text-forest-800 font-mono">
            {formatCurrency(data?.financialSummary?.totalInventoryValue ?? 0, data?.financialSummary?.currency || 'INR')}
          </div>
          <p className="mt-1 text-xs text-charcoal-500">Calculated from active batch balances & recorded unit costs</p>
        </Card>

        <Card className="p-5 border-red-200 bg-red-50/30">
          <div className="text-xs font-semibold uppercase text-charcoal-500">Total Logged Waste Cost (Last {period} Days)</div>
          <div className="mt-2 text-3xl font-extrabold text-red-700 font-mono">
            {formatCurrency(data?.financialSummary?.totalWasteCost ?? 0, data?.financialSummary?.currency || 'INR')}
          </div>
          <p className="mt-1 text-xs text-charcoal-500">Sum of estimated discard costs across recorded waste events</p>
        </Card>
      </div>

      {/* CSV Downloads Section */}
      <Card>
        <CardHeader>
          <CardTitle>Authorized Data Exports</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex flex-col justify-between">
              <div>
                <h4 className="font-bold text-sm text-charcoal-800">Current Inventory Ledger</h4>
                <p className="text-xs text-charcoal-500 mt-1">
                  All active lots, physical locations, stock quantities, and operator-recorded dates.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="mt-4 self-start bg-white"
                onClick={() => handleDownloadCsv('/v1/reports/export/inventory.csv', 'freshloop_inventory.csv')}
              >
                <Download className="w-3.5 h-3.5 mr-1.5" />
                Download Inventory CSV
              </Button>
            </div>

            <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex flex-col justify-between">
              <div>
                <h4 className="font-bold text-sm text-charcoal-800">Stock Movements History</h4>
                <p className="text-xs text-charcoal-500 mt-1">
                  Full chronological audit history of receives, usages, and adjustments.
                </p>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="bg-white"
                  onClick={() => handleDownloadCsv('/v1/reports/export/movements.csv', 'freshloop_stock_movements.csv')}
                >
                  <Download className="w-3.5 h-3.5 mr-1.5" />
                  Download CSV
                </Button>
                <a href="/app/stock-movements">
                  <Button variant="outline" size="sm" className="bg-white">
                    <FileText className="w-3.5 h-3.5 mr-1.5" />
                    View Ledger
                  </Button>
                </a>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex flex-col justify-between">
              <div>
                <h4 className="font-bold text-sm text-charcoal-800">Food Waste Records</h4>
                <p className="text-xs text-charcoal-500 mt-1">
                  Individual waste incidents classified by category reason and operator notes.
                </p>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="bg-white"
                  onClick={() => handleDownloadCsv('/v1/reports/export/waste.csv', 'freshloop_waste_log.csv')}
                >
                  <Download className="w-3.5 h-3.5 mr-1.5" />
                  Download CSV
                </Button>
                <a href="/app/waste">
                  <Button variant="outline" size="sm" className="bg-white">
                    <FileText className="w-3.5 h-3.5 mr-1.5" />
                    View Log
                  </Button>
                </a>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex flex-col justify-between">
              <div>
                <h4 className="font-bold text-sm text-charcoal-800">Purchasing &amp; Supplier Spend</h4>
                <p className="text-xs text-charcoal-500 mt-1">
                  Recorded supplier invoices, totals, and purchase order statuses.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="mt-4 self-start bg-white"
                onClick={() => handleDownloadCsv('/v1/reports/export/purchases.csv', 'freshloop_purchases.csv')}
              >
                <Download className="w-3.5 h-3.5 mr-1.5" />
                Download Purchases CSV
              </Button>
            </div>

            <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex flex-col justify-between">
              <div>
                <h4 className="font-bold text-sm text-charcoal-800">Inventory Valuation Summary</h4>
                <p className="text-xs text-charcoal-500 mt-1">
                  Ingredient-level active stock quantities and estimated valuation.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="mt-4 self-start bg-white"
                onClick={() => handleDownloadCsv('/v1/reports/export/valuation.csv', 'freshloop_inventory_valuation.csv')}
              >
                <Download className="w-3.5 h-3.5 mr-1.5" />
                Download Valuation CSV
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Top Wasted Ingredients Table */}
      <Card>
        <CardHeader>
          <CardTitle>Highest Waste Food Items (Last {period} Days)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-charcoal-700">
              <thead className="text-xs text-charcoal-500 uppercase bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="py-3 px-4">Ingredient</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Total Quantity Discarded</th>
                  <th className="py-3 px-4">Logged Incidents</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-xs text-charcoal-400">
                      Computing period waste analytics...
                    </td>
                  </tr>
                ) : !data?.topWastedIngredients || data.topWastedIngredients.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-xs text-charcoal-400">
                      No waste events recorded in this time period.
                    </td>
                  </tr>
                ) : (
                  data.topWastedIngredients.map((ing: any) => (
                    <tr key={ing.ingredientId} className="hover:bg-gray-50/50">
                      <td className="py-3 px-4 font-semibold text-charcoal-900">
                        {ing.name}
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant="neutral" size="sm">
                          {ing.category}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-xs text-red-700">
                        -{ing.totalQuantity} {ing.unit}
                      </td>
                      <td className="py-3 px-4 text-xs text-charcoal-600">
                        {ing.count} incident(s)
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Inventory Category Breakdown */}
      <Card>
        <CardHeader>
          <CardTitle>Active Inventory Distribution by Category</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="py-6 text-center text-xs text-charcoal-400">Loading categories...</div>
          ) : !data?.inventoryByCategory || data.inventoryByCategory.length === 0 ? (
            <div className="py-6 text-center text-xs text-charcoal-400">No active inventory lots.</div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {data.inventoryByCategory.map((c: any) => (
                <div key={c.category} className="p-3.5 rounded-lg border border-gray-100 bg-gray-50">
                  <span className="text-xs font-semibold text-charcoal-600 block">{c.category}</span>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-lg font-bold text-forest-800">{c.batchCount}</span>
                    <span className="text-[11px] text-charcoal-500">active batches</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Repeated Waste & Usage Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Repeated Waste Detection (2+ Incidents)
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!data?.repeatedWasteIngredients || data.repeatedWasteIngredients.length === 0 ? (
              <div className="py-6 text-center text-xs text-charcoal-400">
                No repeated waste patterns (2+ incidents) detected in this period.
              </div>
            ) : (
              <div className="space-y-2.5">
                {data.repeatedWasteIngredients.map((item: any) => (
                  <div key={item.ingredientId} className="flex items-center justify-between p-3 rounded-lg bg-amber-50/50 border border-amber-200 text-xs">
                    <div>
                      <span className="font-bold text-charcoal-900">{item.name}</span>
                      <span className="block text-amber-800">{item.incidents} separate discard events</span>
                    </div>
                    <div className="text-right font-mono font-bold text-red-700">
                      -{item.totalQuantity} {item.unit}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-forest-700" />
              Top Ingredient Usage Trends
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!data?.usageTrends || data.usageTrends.length === 0 ? (
              <div className="py-6 text-center text-xs text-charcoal-400">
                No usage movements recorded in this period.
              </div>
            ) : (
              <div className="space-y-2">
                {data.usageTrends.slice(0, 6).map((u: any) => (
                  <div key={u.ingredientId} className="flex items-center justify-between p-2.5 rounded-lg bg-gray-50 border border-gray-100 text-xs">
                    <span className="font-semibold text-charcoal-900">{u.name}</span>
                    <span className="font-mono font-bold text-forest-800">
                      {u.totalUsed} {u.unit} <span className="text-charcoal-400 font-normal">({u.usageCount} uses)</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Supplier Purchase Analysis & Branch Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Purchase & Delivery Analysis by Supplier</CardTitle>
          </CardHeader>
          <CardContent>
            {!data?.purchaseAnalysis || data.purchaseAnalysis.length === 0 ? (
              <div className="py-6 text-center text-xs text-charcoal-400">No supplier deliveries in this period.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-charcoal-700">
                  <thead className="uppercase text-[11px] text-charcoal-500 bg-gray-50 border-b border-gray-100">
                    <tr>
                      <th className="py-2 px-3">Supplier</th>
                      <th className="py-2 px-3">Deliveries</th>
                      <th className="py-2 px-3">Purchase Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {data.purchaseAnalysis.map((p: any) => (
                      <tr key={p.supplier}>
                        <td className="py-2.5 px-3 font-semibold text-charcoal-900">{p.supplier}</td>
                        <td className="py-2.5 px-3 font-mono">{p.deliveriesCount}</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-forest-800">
                          {formatCurrency(p.totalPurchaseCost, data?.financialSummary?.currency || 'INR')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-forest-700" />
              Branch Inventory Comparison
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!data?.branchComparison || data.branchComparison.length === 0 ? (
              <div className="py-6 text-center text-xs text-charcoal-400">No branch inventory data available.</div>
            ) : (
              <div className="space-y-2.5">
                {data.branchComparison.map((b: any) => (
                  <div key={b.code + b.name} className="flex items-center justify-between p-3 rounded-lg bg-gray-50 border border-gray-100 text-xs">
                    <div>
                      <span className="font-bold text-charcoal-900">{b.name}</span>
                      <span className="ml-2 text-[10px] font-mono bg-gray-200 px-1.5 py-0.5 rounded">{b.code}</span>
                    </div>
                    <div className="text-right font-mono">
                      <span className="font-bold text-forest-800 block">
                        {formatCurrency(b.inventoryValue, data?.financialSummary?.currency || 'INR')}
                      </span>
                      <span className="text-[11px] text-charcoal-500">{b.batchCount} active lots</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Future POS Integration Foundation Notice */}
      <Card className="border-gray-200 bg-gray-50/50">
        <CardContent className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-charcoal-600">
          <div className="flex items-start gap-2.5">
            <Plug className="w-4 h-4 text-forest-700 mt-0.5 shrink-0" />
            <div>
              <span className="font-bold text-charcoal-900 block">Future POS Integration Architecture (MVP Ready)</span>
              <span>
                Manual kitchen stock recording is the primary workflow. POS adapters (Square, Toast, Clover) and recipe-to-ingredient mappings are structurally supported in the backend without conflating POS sales with actual kitchen consumption.
              </span>
            </div>
          </div>
          <Badge variant="neutral" size="sm">Not Connected in MVP</Badge>
        </CardContent>
      </Card>
    </div>
  );
}
