import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, Download, ArrowUpRight, ArrowDownLeft, PackagePlus, UtensilsCrossed, Trash2, SlidersHorizontal, Info } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';
import { StockMovement } from '../lib/types';
import { formatMovementSignedQuantity, getMovementSign } from '../lib/format';

export default function StockMovementsPage() {
  const { activeOrg } = useAuth();
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const fetchMovements = async () => {
    if (!activeOrg) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (typeFilter !== 'all') params.append('type', typeFilter);
      params.append('page', page.toString());
      params.append('limit', '25');

      const res = await api.get<any>(`/v1/stock-movements?${params.toString()}`);
      setMovements(res.data || []);
      setTotalPages(res.pagination?.totalPages || 1);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMovements();
  }, [activeOrg?.id, typeFilter, page]);

  const handleExportCSV = () => {
    if (movements.length === 0) return;
    const headers = ['Movement ID,Type,Ingredient,Batch Lot,Quantity,Unit,Reason,Recorded By,Date'];
    const rows = movements.map((m) =>
      `"${m.id}","${m.type}","${m.ingredientName || ''}","${m.batchNumber || ''}",${m.quantity},"${m.unit}","${m.reason.replace(/"/g, '""')}","${m.actorName || ''}","${m.occurredAt}"`
    );
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `freshloop-stock-movements-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">
            Stock Movement Ledger
          </h1>
          <p className="text-xs text-charcoal-500 mt-0.5">
            Immutable audit record of all receiving, usages, adjustments, and waste deductions.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={handleExportCSV}>
          <Download className="w-4 h-4 mr-1.5" />
          Export Movements CSV
        </Button>
      </div>

      {/* Plain-English Explanation & Movement Types */}
      <Card className="p-4 bg-forest-50/40 border-forest-200 space-y-3">
        <div className="flex items-start gap-2.5 text-xs text-charcoal-800">
          <Info className="w-4 h-4 text-forest-700 flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-medium text-charcoal-900">
              Stock Movements is the history of every change made to your inventory. It shows when stock is received, used, wasted, adjusted or transferred.
            </p>
            <p className="text-charcoal-600">
              <strong>Stock Movements</strong> is your historical record of quantity changes.{' '}
              <Link to="/app/alerts" className="text-forest-700 font-semibold underline hover:text-forest-800">
                Stock Alerts
              </Link>{' '}
              shows warnings about low stock, recorded dates, and other operational issues.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-xs">
          <div className="p-2.5 rounded-lg bg-white border border-gray-200 flex items-start gap-2" title="New stock arrives">
            <PackagePlus className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-charcoal-900 block">Receive</span>
              <span className="text-charcoal-500">New stock arrives.</span>
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-white border border-gray-200 flex items-start gap-2" title="Stock is consumed">
            <UtensilsCrossed className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-charcoal-900 block">Use</span>
              <span className="text-charcoal-500">Stock is consumed.</span>
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-white border border-gray-200 flex items-start gap-2" title="Stock is discarded or recorded as wasted">
            <Trash2 className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-charcoal-900 block">Waste</span>
              <span className="text-charcoal-500">Stock is discarded or recorded as wasted.</span>
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-white border border-gray-200 flex items-start gap-2" title="Stock quantity is corrected after verification">
            <SlidersHorizontal className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-charcoal-900 block">Adjust</span>
              <span className="text-charcoal-500">Stock quantity is corrected after verification.</span>
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-white border border-gray-200 flex items-start gap-2" title="Stock moves between branches">
            <ArrowLeftRight className="w-4 h-4 text-purple-600 flex-shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-charcoal-900 block">Transfer</span>
              <span className="text-charcoal-500">Stock moves between branches.</span>
            </div>
          </div>
        </div>
      </Card>

      {/* Filter Bar */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-2 overflow-x-auto">
          <span className="text-xs font-semibold text-charcoal-600 mr-1">Movement Type:</span>
          {['all', 'receive', 'use', 'waste', 'adjust', 'transfer'].map((t) => (
            <button
              key={t}
              onClick={() => {
                setTypeFilter(t);
                setPage(1);
              }}
              className={`text-xs px-3 py-1.5 rounded-full capitalize font-medium transition-colors ${
                typeFilter === t
                  ? 'bg-forest-700 text-white shadow-xs'
                  : 'bg-gray-100 text-charcoal-600 hover:bg-gray-200'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </Card>

      {/* Movements Table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-charcoal-700">
            <thead className="text-xs text-charcoal-500 uppercase bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Ingredient</th>
                <th className="py-3 px-4">Batch Lot #</th>
                <th className="py-3 px-4">Quantity</th>
                <th className="py-3 px-4">Reason / Reference</th>
                <th className="py-3 px-4">Operator</th>
                <th className="py-3 px-4">Occurred At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-charcoal-400">
                    Loading movement history...
                  </td>
                </tr>
              ) : movements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-charcoal-400">
                    No stock movements recorded for this filter.
                  </td>
                </tr>
              ) : (
                movements.map((m) => (
                  <tr key={m.id} className="hover:bg-gray-50/50">
                    <td className="py-3 px-4">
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
                    </td>
                    <td className="py-3 px-4 font-semibold text-charcoal-900">
                      {m.ingredientName}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-forest-700">
                      {m.batchNumber || 'N/A'}
                    </td>
                    <td
                      className={`py-3 px-4 font-mono font-semibold text-xs ${
                        getMovementSign(m) === '+' ? 'text-emerald-700' : 'text-charcoal-900'
                      }`}
                    >
                      {formatMovementSignedQuantity(m)}
                    </td>
                    <td className="py-3 px-4 text-xs text-charcoal-600 max-w-xs truncate">
                      {m.reason}
                    </td>
                    <td className="py-3 px-4 text-xs text-charcoal-600">
                      {m.actorName}
                    </td>
                    <td className="py-3 px-4 text-xs text-charcoal-500 whitespace-nowrap">
                      {new Date(m.occurredAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </Button>
            <span className="text-xs text-charcoal-500">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
