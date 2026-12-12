import React, { useState, useEffect } from 'react';
import { Trash2, Plus, Download, AlertTriangle, Filter, Search, Calendar } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { PageHeader } from '../components/ui/PageHeader';
import { WorkflowStepper } from '../components/ui/WorkflowStepper';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';
import { formatCurrency } from '../lib/format';
import { WasteEvent, Ingredient, InventoryBatch } from '../lib/types';

const WASTE_REASONS = [
  'Spoilage',
  'Preparation Waste',
  'Plate Waste',
  'Overproduction',
  'Damage / Spill',
  'Quality Review',
  'Other',
];

export default function WasteEventsPage() {
  const { activeOrg, hasPermission } = useAuth();
  const canViewCost = hasPermission('reports:view') || hasPermission('purchasing:view');
  const [wasteEvents, setWasteEvents] = useState<WasteEvent[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [batches, setBatches] = useState<InventoryBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters
  const [selectedReason, setSelectedReason] = useState('All');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [wasteStep, setWasteStep] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    ingredientId: '',
    batchId: '',
    quantity: '',
    unit: '',
    reason: 'Spoilage',
    notes: '',
  });

  const fetchData = async () => {
    if (!activeOrg) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedReason !== 'All') params.append('reason', selectedReason);
      params.append('page', page.toString());
      params.append('limit', '25');

      const [wasteRes, ingRes, batchRes] = await Promise.all([
        api.get<any>(`/v1/waste-events?${params.toString()}`),
        api.get<any>('/v1/ingredients?limit=100'),
        api.get<any>('/v1/batches?status=active&limit=100'),
      ]);

      setWasteEvents(wasteRes.data || []);
      setTotalPages(wasteRes.pagination?.totalPages || 1);
      setIngredients(ingRes.data || []);
      setBatches(batchRes.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load waste records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [activeOrg?.id, selectedReason, page]);

  const handleIngredientSelect = (ingId: string) => {
    const ing = ingredients.find((i) => i.id === ingId);
    setFormData({
      ...formData,
      ingredientId: ingId,
      unit: ing ? ing.baseUnit : '',
      batchId: '', // reset batch selection
    });
  };

  const handleLogWasteSubmit = async () => {
    if (isSubmitting || !formData.ingredientId || !formData.quantity) return;
    setIsSubmitting(true);
    setError(null);

    try {
      await api.post('/v1/waste-events', {
        ...formData,
        batchId: formData.batchId || undefined,
        quantity: Number(formData.quantity),
      });

      setSuccessMsg('Food waste incident logged to records and movement ledger.');
      setIsModalOpen(false);
      setWasteStep(0);
      setFormData({
        ingredientId: '',
        batchId: '',
        quantity: '',
        unit: '',
        reason: 'Spoilage',
        notes: '',
      });
      window.dispatchEvent(new Event('freshloop:data-updated'));
      fetchData();
    } catch (err: any) {
      setError(err.message || 'Failed to record waste');
    } finally {
      setIsSubmitting(false);
    }
  };

  const availableBatchesForIngredient = batches.filter(
    (b) => b.ingredientId === formData.ingredientId
  );

  const handleExportCSV = () => {
    if (wasteEvents.length === 0) return;
    const headers = ['Event ID,Ingredient,Reason,Quantity,Unit,Batch Lot,Notes,Operator,Recorded At'];
    const rows = wasteEvents.map((w) =>
      `"${w.id}","${w.ingredientName || ''}","${w.reason}",${w.quantity},"${w.unit}","${w.batchNumber || 'Unassigned'}","${(w.notes || '').replace(/"/g, '""')}","${w.actorName || ''}","${w.recordedAt}"`
    );
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `freshloop-waste-log-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title="Waste & Leftovers"
        technicalSubtitle="Food Waste Tracking"
        description="Log, classify, and audit food loss across kitchen stations, preparation, and plate returns."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleExportCSV}>
              <Download className="w-4 h-4 mr-1.5" />
              Export CSV
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setWasteStep(0);
                setIsModalOpen(true);
              }}
            >
              <Plus className="w-4 h-4 mr-1.5" />
              Log Food Waste
            </Button>
          </div>
        }
      />

      {error && <Alert variant="danger">{error}</Alert>}
      {successMsg && <Alert variant="success">{successMsg}</Alert>}

      {/* Filter Bar */}
      <Card className="p-4">
        <div className="flex items-center gap-2 overflow-x-auto">
          <span className="text-xs font-semibold text-charcoal-600 mr-1">Waste Reason:</span>
          {['All', ...WASTE_REASONS].map((r) => (
            <button
              key={r}
              onClick={() => {
                setSelectedReason(r);
                setPage(1);
              }}
              className={`text-xs px-3 py-1.5 rounded-full font-medium transition-colors whitespace-nowrap ${
                selectedReason === r
                  ? 'bg-forest-700 text-white shadow-xs'
                  : 'bg-gray-100 text-charcoal-600 hover:bg-gray-200'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </Card>

      {/* Waste Events Table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-charcoal-700">
            <thead className="text-xs text-charcoal-500 uppercase bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="py-3 px-4">Ingredient</th>
                <th className="py-3 px-4">Reason Category</th>
                <th className="py-3 px-4">Quantity Discarded</th>
                <th className="py-3 px-4">Batch Lot #</th>
                <th className="py-3 px-4">Operational Notes</th>
                <th className="py-3 px-4">Logged By</th>
                <th className="py-3 px-4">Date & Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-charcoal-400">
                    Loading waste records...
                  </td>
                </tr>
              ) : wasteEvents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <div className="flex flex-col items-center justify-center">
                      <div className="w-10 h-10 rounded-full bg-forest-50 text-forest-600 flex items-center justify-center mb-2">
                        <Trash2 className="w-5 h-5" />
                      </div>
                      <h4 className="text-sm font-semibold text-charcoal-800">No waste logged</h4>
                      <p className="text-xs text-charcoal-500 mt-1 max-w-sm">
                        Consistent logging helps your team identify spoilage patterns and optimize prep quantities.
                      </p>
                      <Button variant="primary" size="sm" className="mt-4" onClick={() => setIsModalOpen(true)}>
                        <Plus className="w-4 h-4 mr-1.5" />
                        Log First Waste Incident
                      </Button>
                    </div>
                  </td>
                </tr>
              ) : (
                wasteEvents.map((w) => (
                  <tr key={w.id} className="hover:bg-gray-50/50">
                    <td className="py-3 px-4 font-semibold text-charcoal-900">
                      {w.ingredientName}
                    </td>
                    <td className="py-3 px-4">
                      <Badge
                        variant={
                          w.reason === 'Spoilage'
                            ? 'danger'
                            : w.reason === 'Overproduction'
                            ? 'warning'
                            : 'neutral'
                        }
                        size="sm"
                      >
                        {w.reason}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-xs text-red-700">
                      -{w.quantity} {w.unit}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-charcoal-600">
                      {w.batchNumber ? (
                        <span className="text-forest-700 font-semibold">{w.batchNumber}</span>
                      ) : (
                        <span className="text-charcoal-400 italic">Unassigned lot</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-charcoal-600 max-w-xs truncate">
                      {w.notes || <span className="text-charcoal-400 italic">None</span>}
                    </td>
                    <td className="py-3 px-4 text-xs text-charcoal-600">
                      {w.actorName}
                    </td>
                    <td className="py-3 px-4 text-xs text-charcoal-500 whitespace-nowrap">
                      {new Date(w.recordedAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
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

      {/* Guided 3-Step Modal: Log Waste */}
      {isModalOpen && (() => {
        const selectedIng = ingredients.find((i) => i.id === formData.ingredientId);
        const selectedBatch = availableBatchesForIngredient.find((b) => b.id === formData.batchId);
        const unitCost = selectedBatch?.unitCost || selectedIng?.defaultUnitCost || 0;
        const estCost = unitCost > 0 && Number(formData.quantity) > 0 ? Math.round(unitCost * Number(formData.quantity) * 100) / 100 : null;

        return (
          <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 border border-gray-200 space-y-4">
              <div>
                <h3 className="text-lg font-bold text-charcoal-900">Log Food Waste</h3>
                <p className="text-xs text-charcoal-500 mt-0.5">
                  Linking to a batch lot deducts stock and records the movement ledger automatically.
                </p>
              </div>

              <WorkflowStepper
                steps={[
                  { id: 'item', label: 'Select Item', description: 'Ingredient & batch' },
                  { id: 'details', label: 'Quantity & Reason', description: 'Amount & notes' },
                  { id: 'review', label: 'Review & Confirm', description: 'Verify before saving' },
                ]}
                currentStepIndex={wasteStep}
                onStepClick={setWasteStep}
              />

              {wasteStep === 0 && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-charcoal-700 mb-1">
                      Ingredient Discarded *
                    </label>
                    <select
                      required
                      value={formData.ingredientId}
                      onChange={(e) => handleIngredientSelect(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-forest-500"
                    >
                      <option value="">-- Choose ingredient --</option>
                      {ingredients.filter((i) => !i.archivedAt).map((ing) => (
                        <option key={ing.id} value={ing.id}>
                          {ing.name} ({ing.category} - {ing.baseUnit})
                        </option>
                      ))}
                    </select>
                  </div>

                  {formData.ingredientId && availableBatchesForIngredient.length > 0 && (
                    <div>
                      <label className="block text-xs font-semibold text-charcoal-700 mb-1">
                        Specific Active Batch Lot (Optional)
                      </label>
                      <select
                        value={formData.batchId}
                        onChange={(e) => setFormData({ ...formData, batchId: e.target.value })}
                        className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-forest-500"
                      >
                        <option value="">General Prep / Unassigned Lot</option>
                        {availableBatchesForIngredient.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.batchNumber} — {b.currentQuantity} {b.unit} available ({b.location})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                    <Button type="button" variant="outline" size="sm" onClick={() => setIsModalOpen(false)}>
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!formData.ingredientId}
                      onClick={() => setWasteStep(1)}
                    >
                      Continue
                    </Button>
                  </div>
                </div>
              )}

              {wasteStep === 1 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label={`Quantity Discarded (${formData.unit || 'unit'}) *`}
                      type="number"
                      step="any"
                      min="0.001"
                      required
                      placeholder="e.g. 2.5"
                      value={formData.quantity}
                      onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                    />

                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-charcoal-700">Reason Category *</label>
                      <select
                        value={formData.reason}
                        onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                        className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-forest-500"
                      >
                        {WASTE_REASONS.map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-charcoal-700 mb-1">
                      Operational Details / Notes (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={formData.notes}
                      onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                      placeholder="e.g. Broken vacuum seal; trimmed outer bruised leaves"
                      className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-forest-500"
                    />
                  </div>

                  <div className="flex justify-between gap-2 pt-2 border-t border-gray-100">
                    <Button type="button" variant="outline" size="sm" onClick={() => setWasteStep(0)}>
                      Back
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!formData.quantity || Number(formData.quantity) <= 0}
                      onClick={() => setWasteStep(2)}
                    >
                      Review Waste
                    </Button>
                  </div>
                </div>
              )}

              {wasteStep === 2 && (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-1.5 text-xs">
                    <div>
                      Item: <strong>{selectedIng?.name}</strong>
                      {selectedBatch && <span className="text-gray-500 ml-1">({selectedBatch.batchNumber})</span>}
                    </div>
                    <div>
                      Quantity: <strong>{formData.quantity} {formData.unit}</strong> &bull; Reason: <strong>{formData.reason}</strong>
                    </div>
                    {canViewCost && estCost !== null && (
                      <div>
                        Estimated Cost Impact: <strong>{formatCurrency(estCost, activeOrg?.currency || 'INR')}</strong>
                      </div>
                    )}
                    {formData.notes && <div className="text-gray-600">Notes: {formData.notes}</div>}
                  </div>
                  <div className="flex justify-between gap-2 pt-2 border-t border-gray-100">
                    <Button type="button" variant="outline" size="sm" onClick={() => setWasteStep(1)}>
                      Back
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      isLoading={isSubmitting}
                      onClick={handleLogWasteSubmit}
                    >
                      Confirm Waste Record
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
