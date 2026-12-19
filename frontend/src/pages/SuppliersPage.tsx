import React, { useState, useEffect } from 'react';
import { Truck, Plus, Pencil, Eye, Power, Trash2 } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { PermissionGate } from '../components/ui/PermissionGate';
import { api } from '../lib/api';

interface SupplierRecord {
  id: string;
  name: string;
  category?: string;
  contactName?: string;
  phone?: string;
  email?: string;
  address?: string;
  leadTimeDays?: number;
  notes?: string;
  isActive: boolean;
  sampleSize?: number;
  deliveryAccuracyPct?: number | null;
  discrepancyCount?: number;
  scoreStatus?: string;
}

const emptyForm = {
  name: '',
  category: 'Produce',
  contactName: '',
  phone: '',
  email: '',
  address: '',
  leadTimeDays: '1',
  notes: '',
};

export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showInactive, setShowInactive] = useState(false);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  const [viewingSupplier, setViewingSupplier] = useState<SupplierRecord | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [supRes, scRes] = await Promise.all([
        api.get<{ data: any[] }>('/v1/suppliers?includeInactive=true'),
        api.get<{ data: any[] }>('/v1/suppliers/scorecards').catch(() => ({ data: [] })),
      ]);

      const scorecardMap = new Map<string, any>();
      for (const sc of scRes.data || []) {
        scorecardMap.set(String(sc.supplierId), sc);
      }

      const merged: SupplierRecord[] = (supRes.data || []).map((s: any) => {
        const sc = scorecardMap.get(String(s.id));
        return {
          ...s,
          sampleSize: sc?.sampleSize ?? 0,
          deliveryAccuracyPct: sc?.deliveryAccuracyPct ?? null,
          discrepancyCount: sc?.discrepancyCount ?? 0,
          scoreStatus: sc?.status ?? (s.isActive ? 'No Data' : 'Inactive'),
        };
      });
      setSuppliers(merged);
    } catch (err: any) {
      setError(err.message || 'Failed to load suppliers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(emptyForm);
    setError(null);
    setIsFormOpen(true);
  };

  const openEditModal = (s: SupplierRecord) => {
    setEditingId(s.id);
    setForm({
      name: s.name || '',
      category: s.category || 'General',
      contactName: s.contactName || '',
      phone: s.phone || '',
      email: s.email || '',
      address: s.address || '',
      leadTimeDays: String(s.leadTimeDays ?? 1),
      notes: s.notes || '',
    });
    setError(null);
    setIsFormOpen(true);
  };

  const validateForm = (): string | null => {
    if (form.name.trim().length < 2) {
      return 'Supplier name must be at least 2 characters.';
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      return 'Please enter a valid email address.';
    }
    if (form.phone.trim() && !/^[0-9+\-\s()]{6,20}$/.test(form.phone.trim())) {
      return 'Please enter a valid phone number (6–20 digits/characters).';
    }
    const lead = Number(form.leadTimeDays);
    if (!Number.isFinite(lead) || lead < 0 || lead > 90) {
      return 'Lead time must be between 0 and 90 days.';
    }
    return null;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccess(null);

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category.trim() || 'General',
        contactName: form.contactName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        address: form.address.trim(),
        leadTimeDays: Number(form.leadTimeDays || 1),
        notes: form.notes.trim(),
      };

      if (editingId) {
        await api.patch(`/v1/suppliers/${editingId}`, payload);
        setSuccess(`Updated supplier "${payload.name}".`);
      } else {
        await api.post('/v1/suppliers', payload);
        setSuccess(`Added supplier "${payload.name}".`);
      }
      setIsFormOpen(false);
      setForm(emptyForm);
      setEditingId(null);
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to save supplier');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (s: SupplierRecord) => {
    const actionLabel = s.isActive ? 'deactivate' : 'reactivate';
    if (!window.confirm(`Are you sure you want to ${actionLabel} "${s.name}"?`)) return;
    setError(null);
    setSuccess(null);
    try {
      await api.patch(`/v1/suppliers/${s.id}`, { isActive: !s.isActive });
      setSuccess(`Supplier "${s.name}" ${s.isActive ? 'deactivated' : 'reactivated'}.`);
      await loadData();
    } catch (err: any) {
      setError(err.message || `Failed to ${actionLabel} supplier`);
    }
  };

  const handleDeleteOrDeactivate = async (s: SupplierRecord) => {
    if (
      !window.confirm(
        `Delete "${s.name}"?\n\nIf this supplier is referenced by historical purchases, it will be safely deactivated instead of deleted.`
      )
    ) {
      return;
    }
    setError(null);
    setSuccess(null);
    try {
      const res = await api.delete<{ message?: string }>(`/v1/suppliers/${s.id}`);
      setSuccess(res.message || `Removed supplier "${s.name}".`);
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to remove supplier');
    }
  };

  const visibleSuppliers = showInactive ? suppliers : suppliers.filter((s) => s.isActive);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">Suppliers &amp; Scorecard</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Manage vendor contacts, lead times, delivery accuracy, and quantity discrepancies.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="rounded border-gray-300"
            />
            Show Inactive
          </label>
          <PermissionGate permission="suppliers:manage">
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="w-4 h-4 mr-1.5" />
              Add Supplier
            </Button>
          </PermissionGate>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      {loading ? (
        <div className="h-40 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : visibleSuppliers.length === 0 ? (
        <EmptyState
          icon={Truck}
          title="No suppliers yet"
          description="Add your vendors to track delivery accuracy, invoice discrepancies, and contact details."
          actionLabel="Add Supplier"
          onAction={openCreateModal}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Supplier Directory &amp; Performance ({visibleSuppliers.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-gray-500 uppercase">
                    <th className="py-2.5 px-3">Supplier</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Contact</th>
                    <th className="py-2.5 px-3">Accuracy</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {visibleSuppliers.map((s) => (
                    <tr key={s.id} className={!s.isActive ? 'opacity-60 bg-gray-50/50' : ''}>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-charcoal-900">{s.name}</div>
                        {s.address && <div className="text-[11px] text-gray-500 truncate max-w-[220px]">{s.address}</div>}
                      </td>
                      <td className="py-3 px-3 text-gray-600">{s.category || 'General'}</td>
                      <td className="py-3 px-3 text-gray-600">
                        <div>{s.contactName || '—'}</div>
                        <div className="text-[11px] text-gray-500">{s.phone || s.email || ''}</div>
                      </td>
                      <td className="py-3 px-3 font-mono font-bold">
                        {s.deliveryAccuracyPct !== null && s.deliveryAccuracyPct !== undefined
                          ? `${s.deliveryAccuracyPct}% (${s.sampleSize})`
                          : '—'}
                      </td>
                      <td className="py-3 px-3">
                        <Badge
                          variant={
                            !s.isActive
                              ? 'neutral'
                              : s.scoreStatus === 'Reliable'
                              ? 'success'
                              : s.scoreStatus === 'Needs Review'
                              ? 'warning'
                              : 'info'
                          }
                        >
                          {!s.isActive ? 'Inactive' : s.scoreStatus || 'Active'}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button size="sm" variant="ghost" title="View Details" onClick={() => setViewingSupplier(s)}>
                            <Eye className="w-3.5 h-3.5" />
                          </Button>
                          <PermissionGate permission="suppliers:manage">
                            <Button size="sm" variant="ghost" title="Edit Supplier" onClick={() => openEditModal(s)}>
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              title={s.isActive ? 'Deactivate Supplier' : 'Reactivate Supplier'}
                              onClick={() => handleToggleActive(s)}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              title="Delete Supplier"
                              onClick={() => handleDeleteOrDeactivate(s)}
                            >
                              <Trash2 className="w-3.5 h-3.5 text-red-600" />
                            </Button>
                          </PermissionGate>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Add / Edit Supplier Modal */}
      <Modal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={editingId ? 'Edit Supplier' : 'Add Supplier'}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Supplier Name *"
              required
              minLength={2}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <Input
              label="Category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            />
            <Input
              label="Contact Person"
              value={form.contactName}
              onChange={(e) => setForm({ ...form, contactName: e.target.value })}
            />
            <Input
              label="Phone Number"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            <Input
              label="Email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <Input
              label="Lead Time (Days)"
              type="number"
              min={0}
              max={90}
              value={form.leadTimeDays}
              onChange={(e) => setForm({ ...form, leadTimeDays: e.target.value })}
            />
          </div>
          <Input
            label="Address"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
          <div>
            <label className="block text-xs font-semibold text-charcoal-700 mb-1">Notes</label>
            <textarea
              rows={2}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-forest-500"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setIsFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={submitting} disabled={submitting}>
              {editingId ? 'Save Changes' : 'Save Supplier'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* View Supplier Details Modal */}
      <Modal
        isOpen={Boolean(viewingSupplier)}
        onClose={() => setViewingSupplier(null)}
        title={viewingSupplier ? `Supplier: ${viewingSupplier.name}` : 'Supplier Details'}
      >
        {viewingSupplier && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 bg-gray-50 p-3 rounded-lg border border-gray-200">
              <div><span className="text-gray-500 block">Category</span><strong>{viewingSupplier.category || 'General'}</strong></div>
              <div><span className="text-gray-500 block">Status</span><strong>{viewingSupplier.isActive ? 'Active' : 'Inactive'}</strong></div>
              <div><span className="text-gray-500 block">Contact Person</span><strong>{viewingSupplier.contactName || '—'}</strong></div>
              <div><span className="text-gray-500 block">Phone</span><strong>{viewingSupplier.phone || '—'}</strong></div>
              <div><span className="text-gray-500 block">Email</span><strong>{viewingSupplier.email || '—'}</strong></div>
              <div><span className="text-gray-500 block">Lead Time</span><strong>{viewingSupplier.leadTimeDays ?? 1} day(s)</strong></div>
            </div>
            <div>
              <span className="text-gray-500 block font-semibold">Address</span>
              <p className="text-charcoal-800 mt-0.5">{viewingSupplier.address || 'No address recorded'}</p>
            </div>
            <div>
              <span className="text-gray-500 block font-semibold">Notes</span>
              <p className="text-charcoal-800 mt-0.5">{viewingSupplier.notes || 'No notes recorded'}</p>
            </div>
            <div className="flex justify-end pt-2">
              <Button variant="outline" size="sm" onClick={() => setViewingSupplier(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
