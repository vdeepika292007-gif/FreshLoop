import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  Boxes, 
  Plus, 
  MinusCircle, 
  SlidersHorizontal, 
  Search, 
  Calendar, 
  Clock, 
  ShieldCheck, 
  ArrowRight,
  Eye,
  CheckCircle2,
  Info
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';
import { InventoryBatch, Ingredient } from '../lib/types';
import { formatMovementSignedQuantity, getMovementSign } from '../lib/format';
import { StockWorkflowCards } from '../components/inventory/StockWorkflowCards';

export default function BatchesPage() {
  const { activeOrg } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [batches, setBatches] = useState<InventoryBatch[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'depleted' | 'archived'>('active');

  // Modals
  const [isReceiveModalOpen, setIsReceiveModalOpen] = useState(false);
  const [isUseModalOpen, setIsUseModalOpen] = useState(false);
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState<InventoryBatch | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [batchDetail, setBatchDetail] = useState<any | null>(null);

  // Receive Form
  const [customIngredientMode, setCustomIngredientMode] = useState(false);
  const [customIngName, setCustomIngName] = useState('');
  const [customIngCategory, setCustomIngCategory] = useState('Produce');
  const [receiveData, setReceiveData] = useState({
    ingredientId: '',
    batchNumber: '',
    receivedQuantity: '',
    unit: 'kg',
    location: 'Main Walk-in Cooler',
    supplier: '',
    deliveryReference: '',
    unitCost: '',
    operatorRecordedDate: '',
    dateLabelType: 'Use By',
    notes: '',
  });

  // Usage Form
  const [usageData, setUsageData] = useState({
    quantity: '',
    reason: 'Daily Service Prep',
  });

  // Adjust Form
  const [adjustData, setAdjustData] = useState({
    adjustmentType: 'increase' as 'increase' | 'decrease',
    quantity: '',
    reason: '',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const canManage = activeOrg?.role === 'owner' || activeOrg?.role === 'admin' || activeOrg?.role === 'manager';

  const [highlightedBatchId, setHighlightedBatchId] = useState<string | null>(
    () => searchParams.get('batchId')
  );

  useEffect(() => {
    const action = searchParams.get('action');
    const urlBatchId = searchParams.get('batchId');
    const urlSearch = searchParams.get('search');

    if (action === 'receive') {
      setIsReceiveModalOpen(true);
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
    if (urlSearch && !search) {
      setSearch(urlSearch);
    }
    if (urlBatchId && activeOrg) {
      setHighlightedBatchId(urlBatchId);
      handleOpenDetail({ id: urlBatchId } as InventoryBatch);
    }
  }, [searchParams, activeOrg?.id]);

  const fetchData = async () => {
    if (!activeOrg) return;
    setLoading(true);
    try {
      const [batchRes, ingRes] = await Promise.all([
        api.get<any>(`/v1/batches?status=${statusFilter}${search ? `&search=${search}` : ''}`),
        api.get<any>('/v1/ingredients?limit=100'),
      ]);
      setBatches(batchRes.data || []);
      setIngredients(ingRes.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load inventory batches');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData();
    }, 220);
    return () => clearTimeout(timer);
  }, [activeOrg?.id, statusFilter, search]);

  const handleIngredientChange = (ingId: string) => {
    const ing = ingredients.find((i) => i.id === ingId);
    setReceiveData({
      ...receiveData,
      ingredientId: ingId,
      unit: ing ? ing.baseUnit : '',
      supplier: ing?.supplier || '',
      unitCost: ing?.defaultUnitCost ? String(ing.defaultUnitCost) : '',
    });
  };

  const handleReceiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!receiveData.receivedQuantity) return;
    if (!customIngredientMode && !receiveData.ingredientId) return;
    if (customIngredientMode && !customIngName.trim()) return;

    setIsSubmitting(true);
    setError(null);

    try {
      let targetIngredientId = receiveData.ingredientId;
      let targetUnit = receiveData.unit || 'kg';

      if (customIngredientMode) {
        const trimmedName = customIngName.trim();
        const existing = ingredients.find(
          (i) => !i.archivedAt && i.name.toLowerCase() === trimmedName.toLowerCase()
        );
        if (existing) {
          targetIngredientId = existing.id;
          targetUnit = existing.baseUnit;
        } else {
          const ingRes = await api.post<any>('/v1/ingredients', {
            name: trimmedName,
            category: customIngCategory,
            baseUnit: targetUnit,
            supplier: receiveData.supplier || undefined,
            defaultUnitCost: receiveData.unitCost ? Number(receiveData.unitCost) : 0,
          });
          targetIngredientId = ingRes.data.id;
        }
      }

      await api.post('/v1/batches', {
        ...receiveData,
        ingredientId: targetIngredientId,
        unit: targetUnit,
        receivedQuantity: Number(receiveData.receivedQuantity),
        unitCost: receiveData.unitCost ? Number(receiveData.unitCost) : undefined,
        operatorRecordedDate: receiveData.operatorRecordedDate
          ? new Date(receiveData.operatorRecordedDate).toISOString()
          : undefined,
      });

      setSuccessMsg('Stock batch received into inventory and logged to movement ledger.');
      setIsReceiveModalOpen(false);
      setCustomIngName('');
      setCustomIngredientMode(false);
      setReceiveData({
        ingredientId: '',
        batchNumber: '',
        receivedQuantity: '',
        unit: 'kg',
        location: 'Main Walk-in Cooler',
        supplier: '',
        deliveryReference: '',
        unitCost: '',
        operatorRecordedDate: '',
        dateLabelType: 'Use By',
        notes: '',
      });
      fetchData();
    } catch (err: any) {
      setError(err.message || 'Failed to receive stock');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenUse = (batch: InventoryBatch) => {
    setSelectedBatch(batch);
    setUsageData({ quantity: '', reason: 'Prep & Line Cooking' });
    setIsUseModalOpen(true);
  };

  const handleUsageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatch || !usageData.quantity) return;
    setIsSubmitting(true);
    setError(null);

    try {
      await api.post('/v1/stock-movements/use', {
        batchId: selectedBatch.id,
        quantity: Number(usageData.quantity),
        reason: usageData.reason,
      });

      setSuccessMsg(`Used ${usageData.quantity} ${selectedBatch.unit} from batch ${selectedBatch.batchNumber}`);
      setIsUseModalOpen(false);
      fetchData();
    } catch (err: any) {
      setError(err.message || 'Usage deduction failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenAdjust = (batch: InventoryBatch) => {
    setSelectedBatch(batch);
    setAdjustData({ adjustmentType: 'increase', quantity: '', reason: '' });
    setIsAdjustModalOpen(true);
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatch || !adjustData.quantity || !adjustData.reason) return;
    setIsSubmitting(true);
    setError(null);

    try {
      await api.post('/v1/stock-movements/adjust', {
        batchId: selectedBatch.id,
        adjustmentType: adjustData.adjustmentType,
        quantity: Number(adjustData.quantity),
        reason: adjustData.reason,
      });

      setSuccessMsg(`Audit adjustment recorded for batch ${selectedBatch.batchNumber}`);
      setIsAdjustModalOpen(false);
      fetchData();
    } catch (err: any) {
      setError(err.message || 'Adjustment failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenDetail = async (batch: InventoryBatch) => {
    setSelectedBatch(batch);
    setIsDetailModalOpen(true);
    try {
      const res = await api.get<any>(`/v1/batches/${batch.id}`);
      setBatchDetail(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">
            Inventory Batches
          </h1>
          <p className="text-xs text-charcoal-500 mt-0.5">
            Track every delivery lot separately with supplier, unit cost, storage location, and recorded dates. Recording kitchen usage or waste deducts from the batch and writes to the permanent movement history.
          </p>
        </div>

        <Button variant="primary" size="sm" onClick={() => setIsReceiveModalOpen(true)}>
          <Plus className="w-4 h-4 mr-1.5" />
          Receive Stock Batch
        </Button>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {successMsg && <Alert variant="success">{successMsg}</Alert>}

      {/* Food Safety Banner */}
      <div className="p-3.5 bg-forest-50/70 border border-forest-200 rounded-lg flex items-start gap-3 text-xs text-forest-900">
        <ShieldCheck className="w-5 h-5 text-forest-700 flex-shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold block mb-0.5">Operator-Recorded Food Dates</span>
          <span className="text-forest-800">
            Recorded dates represent physical container labels confirmed upon delivery. System reminders are strictly procedural prompts and do not alter or certify food safety.
          </span>
        </div>
      </div>

      {/* Quick Workflow Guide */}
      <StockWorkflowCards
        activeCard={isReceiveModalOpen ? 'receive-batch' : 'inventory'}
        canManageIngredients={canManage}
        onReceiveBatch={() => setIsReceiveModalOpen(true)}
      />

      {/* Filter Bar */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-96">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-charcoal-400" />
            <input
              type="text"
              placeholder="Search ingredient (e.g. Rice, Cor) or batch/lot # (e.g. RICE-101)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchData()}
              className="w-full pl-9 pr-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <span className="text-xs font-semibold text-charcoal-600">Status:</span>
            {(['active', 'depleted', 'archived'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                title={
                  s === 'depleted'
                    ? 'A batch has no remaining stock. Its history is retained.'
                    : s === 'archived'
                    ? 'A record is inactive and excluded from normal active operations, but its historical information remains available.'
                    : 'Batches with remaining stock available for kitchen use.'
                }
                className={`text-xs px-3 py-1.5 rounded-full capitalize font-medium transition-colors flex items-center gap-1 ${
                  statusFilter === s
                    ? 'bg-forest-700 text-white shadow-xs'
                    : 'bg-gray-100 text-charcoal-600 hover:bg-gray-200'
                }`}
              >
                {s}
                {s !== 'active' && <Info className="w-3 h-3 opacity-80" />}
              </button>
            ))}
          </div>
        </div>
        {(statusFilter === 'depleted' || statusFilter === 'archived') && (
          <div className="text-xs text-charcoal-600 bg-gray-50 border border-gray-200 rounded-md px-3 py-2 flex items-center gap-2">
            <Info className="w-4 h-4 text-forest-700 flex-shrink-0" />
            <span>
              {statusFilter === 'depleted' ? (
                <>
                  <strong>Depleted:</strong> A batch has no remaining stock. Its history is retained.
                </>
              ) : (
                <>
                  <strong>Archived:</strong> A record is inactive and excluded from normal active operations, but its historical information remains available.
                </>
              )}
            </span>
          </div>
        )}
      </Card>

      {/* Batches Table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-charcoal-700">
            <thead className="text-xs text-charcoal-500 uppercase bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="py-3 px-4">Batch Lot #</th>
                <th className="py-3 px-4">Ingredient</th>
                <th className="py-3 px-4">Available / Received</th>
                <th className="py-3 px-4">Location</th>
                <th className="py-3 px-4">Recorded Date</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-charcoal-400">
                    Loading inventory batches...
                  </td>
                </tr>
              ) : batches.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <div className="flex flex-col items-center justify-center">
                      <div className="w-10 h-10 rounded-full bg-forest-50 text-forest-600 flex items-center justify-center mb-2">
                        <Boxes className="w-5 h-5" />
                      </div>
                      <h4 className="text-sm font-semibold text-charcoal-800">No {statusFilter} batches found</h4>
                      <p className="text-xs text-charcoal-500 mt-1 max-w-sm">
                        Receive incoming food deliveries to begin tracking batch balances and movement history.
                      </p>
                      {statusFilter === 'active' && (
                        <Button variant="primary" size="sm" className="mt-4" onClick={() => setIsReceiveModalOpen(true)}>
                          <Plus className="w-4 h-4 mr-1.5" />
                          Receive Stock Delivery
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                batches.map((batch) => {
                  const percentLeft = Math.round((batch.currentQuantity / batch.receivedQuantity) * 100);
                  const isLow = percentLeft <= 25 && batch.currentQuantity > 0;

                  return (
                    <tr
                      key={batch.id}
                      className={
                        highlightedBatchId === batch.id
                          ? 'bg-amber-50/80 ring-1 ring-inset ring-amber-300'
                          : 'hover:bg-gray-50/50'
                      }
                    >
                      <td className="py-3.5 px-4 font-mono font-semibold text-xs text-forest-800">
                        {batch.batchNumber}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-charcoal-900">
                          {batch.ingredient?.name || 'Unknown Ingredient'}
                        </div>
                        <div className="text-[11px] text-charcoal-500">{batch.ingredient?.category}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-baseline gap-1.5 font-medium">
                          <span className={`text-sm ${isLow ? 'text-amber-700 font-bold' : 'text-charcoal-900'}`}>
                            {batch.currentQuantity}
                          </span>
                          <span className="text-xs text-charcoal-500">/ {batch.receivedQuantity} {batch.unit}</span>
                        </div>
                        <div className="w-24 bg-gray-200 rounded-full h-1.5 mt-1 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${isLow ? 'bg-amber-500' : 'bg-emerald-600'}`}
                            style={{ width: `${Math.min(100, Math.max(0, percentLeft))}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-charcoal-600">
                        {batch.location}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {batch.operatorRecordedDate ? (
                          <div>
                            <span className="font-medium text-charcoal-800 block">
                              {new Date(batch.operatorRecordedDate).toLocaleDateString()}
                            </span>
                            <span className="text-[10px] text-charcoal-500">{batch.dateLabelType}</span>
                          </div>
                        ) : (
                          <span className="text-charcoal-400 italic">None recorded</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="inline-flex items-center gap-1" title={
                          batch.status === 'depleted'
                            ? 'A batch has no remaining stock. Its history is retained.'
                            : batch.status === 'archived'
                            ? 'A record is inactive and excluded from normal active operations, but its historical information remains available.'
                            : 'Active stock batch'
                        }>
                          <Badge
                            variant={batch.status === 'active' ? 'success' : 'neutral'}
                            size="sm"
                          >
                            {batch.status.toUpperCase()}
                          </Badge>
                          {batch.status !== 'active' && (
                            <Info className="w-3.5 h-3.5 text-charcoal-400" />
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(batch)}
                            className="p-1.5 text-charcoal-500 hover:text-forest-600 hover:bg-forest-50 rounded"
                            title="View Batch History & Movements"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {batch.status === 'active' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenUse(batch)}
                                className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded flex items-center gap-1 text-xs font-semibold px-2 border border-emerald-200"
                                title="Log Stock Usage"
                              >
                                <MinusCircle className="w-3 h-3" />
                                Use
                              </button>

                              {canManage && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenAdjust(batch)}
                                  className="p-1.5 text-charcoal-500 hover:text-forest-700 hover:bg-gray-100 rounded"
                                  title="Audit Adjustment"
                                >
                                  <SlidersHorizontal className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Modal: Receive Stock */}
      {isReceiveModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6 border border-gray-200">
            <h3 className="text-lg font-bold text-charcoal-900 mb-1">Receive Food Batch</h3>
            <p className="text-xs text-charcoal-500 mb-4">
              Enter delivery batch lot details. This writes the primary receive record to the stock movement ledger.
            </p>

            <form onSubmit={handleReceiveSubmit} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-charcoal-700">
                    {customIngredientMode ? 'New Ingredient Name *' : 'Select Ingredient *'}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !customIngredientMode;
                      setCustomIngredientMode(next);
                      if (next && !receiveData.unit) {
                        setReceiveData({ ...receiveData, unit: 'kg' });
                      }
                    }}
                    className="text-[11px] font-semibold text-forest-700 hover:underline"
                  >
                    {customIngredientMode ? '← Choose from list' : '+ Type new ingredient'}
                  </button>
                </div>

                {customIngredientMode ? (
                  <div className="space-y-2.5 p-3 rounded-lg bg-forest-50/50 border border-forest-200">
                    <Input
                      required
                      placeholder="Type ingredient name (e.g. Tomatoes)"
                      value={customIngName}
                      onChange={(e) => setCustomIngName(e.target.value)}
                    />
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-charcoal-700 mb-1">Category</label>
                        <select
                          value={customIngCategory}
                          onChange={(e) => setCustomIngCategory(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-gray-300 rounded-md"
                        >
                          {['Produce', 'Dairy', 'Meat & Poultry', 'Seafood', 'Bakery', 'Dry Goods & Grains', 'Beverages', 'Frozen', 'Other'].map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-charcoal-700 mb-1">Unit</label>
                        <select
                          value={receiveData.unit || 'kg'}
                          onChange={(e) => setReceiveData({ ...receiveData, unit: e.target.value })}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-gray-300 rounded-md"
                        >
                          {['kg', 'g', 'liters', 'ml', 'count', 'boxes', 'packs'].map((u) => (
                            <option key={u} value={u}>{u}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                ) : (
                  <select
                    required
                    value={receiveData.ingredientId}
                    onChange={(e) => {
                      if (e.target.value === '__new__') {
                        setCustomIngredientMode(true);
                        if (!receiveData.unit) setReceiveData({ ...receiveData, unit: 'kg' });
                      } else {
                        handleIngredientChange(e.target.value);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-forest-500"
                  >
                    <option value="">-- Choose an ingredient --</option>
                    {ingredients.filter((i) => !i.archivedAt).map((ing) => (
                      <option key={ing.id} value={ing.id}>
                        {ing.name} ({ing.category} - {ing.baseUnit})
                      </option>
                    ))}
                    <option value="__new__">+ Type a new ingredient...</option>
                  </select>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label={`Quantity Received (${receiveData.unit || 'unit'}) *`}
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  placeholder="e.g. 25"
                  value={receiveData.receivedQuantity}
                  onChange={(e) => setReceiveData({ ...receiveData, receivedQuantity: e.target.value })}
                />

                <Input
                  label="Supplier Lot / Batch # (Optional)"
                  placeholder="Auto-generated if blank"
                  value={receiveData.batchNumber}
                  onChange={(e) => setReceiveData({ ...receiveData, batchNumber: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Storage Location *"
                  required
                  placeholder="e.g. Walk-in Cooler Shelf 2"
                  value={receiveData.location}
                  onChange={(e) => setReceiveData({ ...receiveData, location: e.target.value })}
                />

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-charcoal-700">Date Label Type</label>
                  <select
                    value={receiveData.dateLabelType}
                    onChange={(e) => setReceiveData({ ...receiveData, dateLabelType: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-forest-500"
                  >
                    <option value="Use By">Use By</option>
                    <option value="Best Before">Best Before</option>
                    <option value="Received Date">Received Date</option>
                    <option value="Custom Review Date">Custom Review Date</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  label="Supplier (Optional)"
                  placeholder="e.g. Valley Farms"
                  value={receiveData.supplier}
                  onChange={(e) => setReceiveData({ ...receiveData, supplier: e.target.value })}
                />
                <Input
                  label="Invoice / Delivery Ref"
                  placeholder="e.g. INV-1042"
                  value={receiveData.deliveryReference}
                  onChange={(e) => setReceiveData({ ...receiveData, deliveryReference: e.target.value })}
                />
                <Input
                  label={`Unit Cost (${activeOrg?.currency || 'INR'})`}
                  type="number"
                  step="any"
                  min="0"
                  placeholder="e.g. 4.50"
                  value={receiveData.unitCost}
                  onChange={(e) => setReceiveData({ ...receiveData, unitCost: e.target.value })}
                />
              </div>

              <div>
                <Input
                  label="Operator-Recorded Date on Label (Optional)"
                  type="date"
                  value={receiveData.operatorRecordedDate}
                  onChange={(e) => setReceiveData({ ...receiveData, operatorRecordedDate: e.target.value })}
                  helperText="Enter the exact printed date from the physical packaging"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-charcoal-700 mb-1">
                  Notes (Delivery condition, temperature, invoice ref)
                </label>
                <textarea
                  rows={2}
                  value={receiveData.notes}
                  onChange={(e) => setReceiveData({ ...receiveData, notes: e.target.value })}
                  placeholder="Arrived in good condition at 3.5C"
                  className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-forest-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                <Button type="button" variant="outline" size="sm" onClick={() => setIsReceiveModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" isLoading={isSubmitting}>
                  Confirm Receiving
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Use Stock */}
      {isUseModalOpen && selectedBatch && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 border border-gray-200">
            <h3 className="text-lg font-bold text-charcoal-900 mb-1">Record Stock Usage</h3>
            <p className="text-xs text-charcoal-500 mb-3">
              Batch: <span className="font-mono font-semibold text-forest-700">{selectedBatch.batchNumber}</span> — Available: <span className="font-semibold text-charcoal-800">{selectedBatch.currentQuantity} {selectedBatch.unit}</span>
            </p>

            <form onSubmit={handleUsageSubmit} className="space-y-4">
              <Input
                label={`Quantity to Deduct (${selectedBatch.unit}) *`}
                type="number"
                step="any"
                min="0.01"
                max={selectedBatch.currentQuantity}
                required
                placeholder="e.g. 5"
                value={usageData.quantity}
                onChange={(e) => setUsageData({ ...usageData, quantity: e.target.value })}
              />

              <Input
                label="Usage Reason / Menu Line *"
                required
                placeholder="e.g. Lunch Buffet Curry Sauce"
                value={usageData.reason}
                onChange={(e) => setUsageData({ ...usageData, reason: e.target.value })}
              />

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                <Button type="button" variant="outline" size="sm" onClick={() => setIsUseModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" isLoading={isSubmitting}>
                  Deduct Stock
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Audit Adjustment */}
      {isAdjustModalOpen && selectedBatch && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 border border-gray-200">
            <h3 className="text-lg font-bold text-charcoal-900 mb-1">Stock Adjustment (Audit)</h3>
            <p className="text-xs text-charcoal-500 mb-3">
              Batch: <span className="font-mono font-semibold">{selectedBatch.batchNumber}</span> (Current: {selectedBatch.currentQuantity} {selectedBatch.unit})
            </p>

            <form onSubmit={handleAdjustSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-charcoal-700">Adjustment Type</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-1.5 text-xs text-charcoal-800 cursor-pointer">
                    <input
                      type="radio"
                      name="adjType"
                      checked={adjustData.adjustmentType === 'increase'}
                      onChange={() => setAdjustData({ ...adjustData, adjustmentType: 'increase' })}
                    />
                    Add Count (Found Stock)
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-charcoal-800 cursor-pointer">
                    <input
                      type="radio"
                      name="adjType"
                      checked={adjustData.adjustmentType === 'decrease'}
                      onChange={() => setAdjustData({ ...adjustData, adjustmentType: 'decrease' })}
                    />
                    Reduce Count (Variance)
                  </label>
                </div>
              </div>

              <Input
                label={`Quantity to ${adjustData.adjustmentType === 'increase' ? 'Add' : 'Deduct'} (${selectedBatch.unit}) *`}
                type="number"
                step="any"
                min="0.01"
                required
                value={adjustData.quantity}
                onChange={(e) => setAdjustData({ ...adjustData, quantity: e.target.value })}
              />

              <Input
                label="Compliance Reason (Mandatory) *"
                required
                placeholder="e.g. Month-end inventory cycle count variance"
                value={adjustData.reason}
                onChange={(e) => setAdjustData({ ...adjustData, reason: e.target.value })}
                helperText="All adjustments are permanently logged to the audit ledger"
              />

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                <Button type="button" variant="outline" size="sm" onClick={() => setIsAdjustModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" isLoading={isSubmitting}>
                  Save Adjustment
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Batch Detail & Movement Ledger */}
      {isDetailModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full p-6 border border-gray-200 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <div>
                <h3 className="text-lg font-bold text-charcoal-900">
                  Batch Ledger: {selectedBatch?.batchNumber}
                </h3>
                <span className="text-xs text-charcoal-500">
                  {selectedBatch?.ingredient?.name} — {selectedBatch?.location}
                </span>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setIsDetailModalOpen(false)}>
                Close
              </Button>
            </div>

            <h4 className="text-xs font-bold uppercase text-charcoal-600 tracking-wider mb-2">
              Traceable Stock Movements
            </h4>

            {batchDetail?.movements && batchDetail.movements.length > 0 ? (
              <div className="space-y-2">
                {batchDetail.movements.map((m: any) => (
                  <div key={m.id} className="p-3 rounded-lg border border-gray-100 bg-gray-50 flex items-center justify-between text-xs">
                    <div>
                      <div className="flex items-center gap-2">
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
                        <span className="font-semibold text-charcoal-800">{m.reason}</span>
                      </div>
                      <div className="text-[11px] text-charcoal-500 mt-1">
                        By {m.actorName} on {new Date(m.occurredAt).toLocaleString()}
                      </div>
                    </div>
                    <div
                      className={`font-mono font-bold text-sm ${
                        getMovementSign(m) === '+' ? 'text-emerald-700' : 'text-charcoal-900'
                      }`}
                    >
                      {formatMovementSignedQuantity(m)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-charcoal-500 italic py-4">No movements recorded.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
