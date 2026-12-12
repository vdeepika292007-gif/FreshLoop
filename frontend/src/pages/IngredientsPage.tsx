import React, { useState, useEffect } from 'react';
import { 
  Plus, 
  Search, 
  Filter, 
  Archive, 
  RotateCcw, 
  Edit2, 
  Apple, 
  AlertCircle,
  Info
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';
import { Ingredient } from '../lib/types';

const CATEGORIES = [
  'All',
  'Produce',
  'Dairy',
  'Meat & Poultry',
  'Seafood',
  'Bakery',
  'Dry Goods & Grains',
  'Beverages',
  'Frozen',
  'Other',
];

const BASE_UNITS = ['kg', 'g', 'liters', 'ml', 'count', 'boxes', 'packs'];

export default function IngredientsPage() {
  const { activeOrg } = useAuth();
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search & Filters
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [showArchived, setShowArchived] = useState(false);

  // Modal / Form state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingIngredient, setEditingIngredient] = useState<Ingredient | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    category: 'Produce',
    baseUnit: 'kg',
    supplier: '',
    storageNotes: '',
    defaultUnitCost: '',
    minStockLevel: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const canManage = activeOrg?.role === 'owner' || activeOrg?.role === 'admin' || activeOrg?.role === 'manager';

  const fetchIngredients = async () => {
    if (!activeOrg) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.append('search', search.trim());
      if (category !== 'All') params.append('category', category);
      if (showArchived) params.append('includeArchived', 'true');

      const res = await api.get<any>(`/v1/ingredients?${params.toString()}`);
      setIngredients(res.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load ingredients');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIngredients();
  }, [activeOrg?.id, category, showArchived]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchIngredients();
  };

  const handleOpenCreate = () => {
    setEditingIngredient(null);
    setFormData({
      name: '',
      category: 'Produce',
      baseUnit: 'kg',
      supplier: '',
      storageNotes: '',
      defaultUnitCost: '',
      minStockLevel: '',
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (ing: Ingredient) => {
    setEditingIngredient(ing);
    setFormData({
      name: ing.name,
      category: ing.category,
      baseUnit: ing.baseUnit,
      supplier: ing.supplier || '',
      storageNotes: ing.storageNotes || '',
      defaultUnitCost: ing.defaultUnitCost ? String(ing.defaultUnitCost) : '',
      minStockLevel: ing.minStockLevel ? String(ing.minStockLevel) : '',
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setIsSubmitting(true);

    try {
      const payload = {
        name: formData.name,
        category: formData.category,
        baseUnit: formData.baseUnit,
        supplier: formData.supplier,
        storageNotes: formData.storageNotes,
        defaultUnitCost: formData.defaultUnitCost ? Number(formData.defaultUnitCost) : 0,
        minStockLevel: formData.minStockLevel ? Number(formData.minStockLevel) : 0,
      };
      if (editingIngredient) {
        await api.patch(`/v1/ingredients/${editingIngredient.id}`, payload);
      } else {
        await api.post('/v1/ingredients', payload);
      }
      setIsModalOpen(false);
      fetchIngredients();
    } catch (err: any) {
      setFormError(err.message || 'Failed to save ingredient');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleArchiveToggle = async (ing: Ingredient) => {
    const isArchived = !!ing.archivedAt;
    const confirmMessage = isArchived
      ? `Restore '${ing.name}' to active ingredient catalogue?`
      : `Archive '${ing.name}'? Historical batch and movement records will remain intact.`;

    if (!window.confirm(confirmMessage)) return;

    try {
      if (isArchived) {
        await api.post(`/v1/ingredients/${ing.id}/unarchive`);
      } else {
        await api.post(`/v1/ingredients/${ing.id}/archive`);
      }
      fetchIngredients();
    } catch (err: any) {
      alert(err.message || 'Action failed');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">
            Ingredient Catalogue
          </h1>
          <p className="text-xs text-charcoal-500 mt-0.5">
            Define your kitchen's ingredients, measurement units, unit purchase prices, suppliers, and reorder thresholds. When available stock drops below your threshold, FreshLoop alerts you.
          </p>
        </div>

        {canManage && (
          <Button variant="primary" size="md" onClick={handleOpenCreate} className="shadow-sm">
            <Plus className="w-4 h-4 mr-1.5" />
            + Add Ingredient
          </Button>
        )}
      </div>

      {/* Quick Workflow Guide */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
        <div className="p-2.5 rounded-lg bg-forest-50/70 border border-forest-200">
          <span className="font-semibold text-forest-900 block">Add Ingredient</span>
          <span className="text-forest-800">Create the ingredient record.</span>
        </div>
        <div className="p-2.5 rounded-lg bg-white border border-gray-200">
          <span className="font-semibold text-charcoal-900 block">Receive Stock Batch</span>
          <span className="text-charcoal-500">Record an actual delivery of that ingredient.</span>
        </div>
        <div className="p-2.5 rounded-lg bg-white border border-gray-200">
          <span className="font-semibold text-charcoal-900 block">Inventory</span>
          <span className="text-charcoal-500">View currently recorded stock.</span>
        </div>
        <div className="p-2.5 rounded-lg bg-white border border-gray-200">
          <span className="font-semibold text-charcoal-900 block">Count Stock</span>
          <span className="text-charcoal-500">Physically count stock and record actual quantities.</span>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      {/* Filter and Search Bar */}
      <Card className="p-4">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <form onSubmit={handleSearchSubmit} className="flex-1 flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-charcoal-400" />
              <input
                type="text"
                placeholder="Search ingredients by name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-500"
              />
            </div>
            <Button type="submit" variant="outline" size="sm">
              Search
            </Button>
          </form>

          <div className="flex items-center gap-3">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="text-xs font-medium py-2 px-3 border border-gray-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-forest-500 text-charcoal-700"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'All Categories' : c}
                </option>
              ))}
            </select>

            <label
              className="flex items-center gap-2 text-xs text-charcoal-600 cursor-pointer select-none"
              title="Archived: A record is inactive and excluded from normal active operations, but its historical information remains available."
            >
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="rounded text-forest-600 focus:ring-forest-500"
              />
              <span>Show Archived</span>
              <Info className="w-3.5 h-3.5 text-charcoal-400" />
            </label>
          </div>
        </div>
        {showArchived && (
          <div className="mt-3 text-xs text-charcoal-600 bg-gray-50 border border-gray-200 rounded-md px-3 py-2 flex items-center gap-2">
            <Info className="w-4 h-4 text-forest-700 flex-shrink-0" />
            <span>
              <strong>Archived:</strong> A record is inactive and excluded from normal active operations, but its historical information remains available. (Note: Empty stock batches are marked <em>Depleted</em>, not Archived.)
            </span>
          </div>
        )}
      </Card>

      {/* Ingredients Table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-charcoal-700">
            <thead className="text-xs text-charcoal-500 uppercase bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="py-3 px-4">Ingredient Name</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Base Unit</th>
                <th className="py-3 px-4">Min Stock Level</th>
                <th className="py-3 px-4">Supplier</th>
                <th className="py-3 px-4">Storage Notes</th>
                <th className="py-3 px-4">Status</th>
                {canManage && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-charcoal-400">
                    Loading ingredient catalogue...
                  </td>
                </tr>
              ) : ingredients.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <div className="flex flex-col items-center justify-center">
                      <div className="w-10 h-10 rounded-full bg-forest-50 text-forest-600 flex items-center justify-center mb-2">
                        <Apple className="w-5 h-5" />
                      </div>
                      <h4 className="text-sm font-semibold text-charcoal-800">No ingredients found</h4>
                      <p className="text-xs text-charcoal-500 mt-1 max-w-sm">
                        {search || category !== 'All'
                          ? 'Try adjusting your search criteria or category filter.'
                          : 'Begin by adding the core ingredients used in your kitchen.'}
                      </p>
                      {canManage && !search && category === 'All' && (
                        <Button variant="primary" size="sm" className="mt-4" onClick={handleOpenCreate}>
                          <Plus className="w-4 h-4 mr-1.5" />
                          Add First Ingredient
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                ingredients.map((ing) => (
                  <tr key={ing.id} className="hover:bg-gray-50/50">
                    <td className="py-3.5 px-4 font-semibold text-charcoal-900">
                      {ing.name}
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge variant="neutral" size="sm">
                        {ing.category}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-charcoal-600">
                      {ing.baseUnit}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-charcoal-700 font-medium">
                      {ing.minStockLevel != null && ing.minStockLevel > 0 ? (
                        `${ing.minStockLevel} ${ing.baseUnit}`
                      ) : (
                        <span className="text-charcoal-400 italic">Not set</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-charcoal-600">
                      {ing.supplier || <span className="text-charcoal-400 italic">None</span>}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-charcoal-500 max-w-xs truncate">
                      {ing.storageNotes || <span className="text-charcoal-400 italic">Standard ambient</span>}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className="inline-flex items-center gap-1"
                        title={
                          ing.archivedAt
                            ? 'Archived: A record is inactive and excluded from normal active operations, but its historical information remains available.'
                            : 'Active ingredient available for receiving and inventory tracking.'
                        }
                      >
                        <Badge variant={ing.archivedAt ? 'danger' : 'success'} size="sm">
                          {ing.archivedAt ? 'Archived' : 'Active'}
                        </Badge>
                        {ing.archivedAt && <Info className="w-3.5 h-3.5 text-charcoal-400" />}
                      </span>
                    </td>
                    {canManage && (
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(ing)}
                            className="p-1.5 text-charcoal-500 hover:text-forest-600 hover:bg-forest-50 rounded"
                            title="Edit Ingredient"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleArchiveToggle(ing)}
                            className="p-1.5 text-charcoal-500 hover:text-red-600 hover:bg-red-50 rounded"
                            title={ing.archivedAt ? 'Restore' : 'Archive'}
                          >
                            {ing.archivedAt ? (
                              <RotateCcw className="w-3.5 h-3.5 text-forest-600" />
                            ) : (
                              <Archive className="w-3.5 h-3.5 text-charcoal-400" />
                            )}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Modal Create/Edit */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6 border border-gray-200">
            <h3 className="text-lg font-bold text-charcoal-900 mb-1">
              {editingIngredient ? 'Edit Ingredient' : 'New Ingredient'}
            </h3>
            <p className="text-xs text-charcoal-500 mb-4">
              Enter ingredient details. The base unit is immutable after creation to safeguard stock ledger calculations.
            </p>

            {formError && <Alert variant="danger" className="mb-4">{formError}</Alert>}

            <form onSubmit={handleSubmitForm} className="space-y-4">
              <Input
                label="Ingredient Name"
                required
                placeholder="e.g. Extra Virgin Olive Oil"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-charcoal-700">Category</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-forest-500"
                  >
                    {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-charcoal-700">Base Unit</label>
                  <select
                    disabled={!!editingIngredient}
                    value={formData.baseUnit}
                    onChange={(e) => setFormData({ ...formData, baseUnit: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-forest-500 disabled:bg-gray-100 disabled:text-gray-400"
                  >
                    {BASE_UNITS.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
              </div>

              <Input
                label="Primary Supplier (Optional)"
                placeholder="e.g. Mediterranean Imports Ltd."
                value={formData.supplier}
                onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
              />

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label={`Default Unit Cost (per ${formData.baseUnit})`}
                  type="number"
                  step="any"
                  min="0"
                  placeholder="e.g. 4.50"
                  value={formData.defaultUnitCost}
                  onChange={(e) => setFormData({ ...formData, defaultUnitCost: e.target.value })}
                />
                <Input
                  label={`Low-Stock Alert Threshold (${formData.baseUnit})`}
                  type="number"
                  step="any"
                  min="0"
                  placeholder="e.g. 10"
                  value={formData.minStockLevel}
                  onChange={(e) => setFormData({ ...formData, minStockLevel: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-charcoal-700 mb-1">
                  Storage Notes / Instructions (Optional)
                </label>
                <textarea
                  rows={2}
                  value={formData.storageNotes}
                  onChange={(e) => setFormData({ ...formData, storageNotes: e.target.value })}
                  placeholder="e.g. Store below 18C away from direct sunlight"
                  className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-forest-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                <Button type="button" variant="outline" size="sm" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" isLoading={isSubmitting}>
                  {editingIngredient ? 'Update Ingredient' : 'Create Ingredient'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
