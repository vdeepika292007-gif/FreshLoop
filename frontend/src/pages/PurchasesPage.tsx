import React, { useState, useEffect } from 'react';
import { Receipt, Plus, CheckCircle2, XCircle, Upload, Download, Trash2 } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { PermissionGate } from '../components/ui/PermissionGate';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';
import { formatCurrency, formatDate } from '../lib/format';
import { Ingredient } from '../lib/types';

interface LineDraft {
  rawName: string;
  ingredientId: string;
  quantity: string;
  unit: string;
  rate: string;
  taxAmount: string;
}

export default function PurchasesPage() {
  const { activeOrg } = useAuth();
  const currency = activeOrg?.currency || 'INR';
  const tz = activeOrg?.timezone || 'Asia/Kolkata';

  const [purchases, setPurchases] = useState<any[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [documentId, setDocumentId] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [lines, setLines] = useState<LineDraft[]>([
    { rawName: '', ingredientId: '', quantity: '', unit: 'kg', rate: '', taxAmount: '0' },
  ]);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [pRes, iRes, sRes] = await Promise.all([
        api.get<{ data: any[] }>(`/v1/purchases${statusFilter ? `?status=${statusFilter}` : ''}`),
        api.get<{ data: Ingredient[] }>('/v1/ingredients?limit=200'),
        api.get<{ data: any[] }>('/v1/suppliers'),
      ]);
      setPurchases(pRes.data || []);
      setIngredients(iRes.data || []);
      setSuppliers(sRes.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load purchases');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDoc(true);
    setError(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
      const res = await api.post<{ data: { id: string } }>('/v1/documents', {
        type: 'invoice',
        originalName: file.name,
        mimeType: file.type,
        contentBase64: base64,
        relatedType: 'Purchase',
      });
      setDocumentId(res.data.id);
      setSuccess(`Invoice document "${file.name}" uploaded securely.`);
    } catch (err: any) {
      setError(err.message || 'Document upload failed');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const payloadLines = lines.map((l) => ({
        rawName: l.rawName || ingredients.find((i) => i.id === l.ingredientId)?.name || 'Item',
        ingredientId: l.ingredientId || undefined,
        quantity: Number(l.quantity),
        unit: l.unit,
        rate: Number(l.rate),
        taxAmount: Number(l.taxAmount || 0),
      }));

      await api.post('/v1/purchases', {
        supplierId: supplierId || undefined,
        supplierName: supplierName || suppliers.find((s) => s.id === supplierId)?.name || 'Unknown Supplier',
        invoiceNumber,
        invoiceDate,
        documentId: documentId || undefined,
        lineItems: payloadLines,
      });

      setIsModalOpen(false);
      setInvoiceNumber('');
      setDocumentId('');
      setLines([{ rawName: '', ingredientId: '', quantity: '', unit: 'kg', rate: '', taxAmount: '0' }]);
      setSuccess('Purchase draft saved. Confirm it when ready to add stock.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to create purchase draft');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirm = async (id: string) => {
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post<{ batchesCreated: number; alreadyConfirmed?: boolean }>(
        `/v1/purchases/${id}/confirm`,
        {}
      );
      setSuccess(
        res.alreadyConfirmed
          ? 'Purchase was already confirmed.'
          : `Purchase confirmed! ${res.batchesCreated} stock batch(es) created.`
      );
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to confirm purchase');
    }
  };

  const handleVoid = async (id: string) => {
    setError(null);
    setSuccess(null);
    try {
      await api.post(`/v1/purchases/${id}/void`, { reason: 'Voided by operator' });
      setSuccess('Draft purchase voided.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to void purchase');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">Purchasing & Invoices</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Drafts do not alter inventory. Confirming a purchase creates stock batches and ledger entries idempotently.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-36"
            options={[
              { value: '', label: 'All Statuses' },
              { value: 'draft', label: 'Drafts' },
              { value: 'confirmed', label: 'Confirmed' },
              { value: 'void', label: 'Voided' },
            ]}
          />
          <PermissionGate permission="purchasing:create">
            <Button size="sm" onClick={() => setIsModalOpen(true)}>
              <Plus className="w-4 h-4 mr-1.5" />
              New Purchase
            </Button>
          </PermissionGate>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      {loading ? (
        <div className="h-40 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : purchases.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No purchases recorded"
          description="Create a purchase draft from a supplier invoice to track costs, deliveries, and stock batches."
          actionLabel="New Purchase"
          onAction={() => setIsModalOpen(true)}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Purchase Orders & Invoices ({purchases.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-gray-500 uppercase">
                    <th className="py-2.5 px-3">Invoice #</th>
                    <th className="py-2.5 px-3">Supplier</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Items</th>
                    <th className="py-2.5 px-3">Total</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {purchases.map((p) => (
                    <tr key={p.id} className="hover:bg-gray-50">
                      <td className="py-3 px-3 font-mono font-semibold text-charcoal-900">{p.invoiceNumber}</td>
                      <td className="py-3 px-3 font-medium text-charcoal-800">{p.supplierName}</td>
                      <td className="py-3 px-3 text-gray-600">{formatDate(p.invoiceDate, tz)}</td>
                      <td className="py-3 px-3 text-gray-600">{p.lineItems?.length || 0} lines</td>
                      <td className="py-3 px-3 font-mono font-bold text-forest-800">
                        {formatCurrency(p.total, currency)}
                      </td>
                      <td className="py-3 px-3">
                        <Badge
                          variant={
                            p.status === 'confirmed'
                              ? 'success'
                              : p.status === 'void'
                              ? 'danger'
                              : 'warning'
                          }
                        >
                          {p.status.toUpperCase()}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-right space-x-2">
                        {p.documentId && (
                          <a
                            href={`/api/v1/documents/${p.documentId}/download`}
                            className="inline-flex items-center text-xs text-forest-700 hover:underline mr-2"
                            target="_blank"
                            rel="noreferrer"
                          >
                            <Download className="w-3.5 h-3.5 mr-1" />
                            Doc
                          </a>
                        )}
                        {p.status === 'draft' && (
                          <>
                            <PermissionGate permission="purchasing:confirm">
                              <Button size="sm" variant="primary" onClick={() => handleConfirm(p.id)}>
                                <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                Confirm
                              </Button>
                            </PermissionGate>
                            <PermissionGate permission="purchasing:void">
                              <Button size="sm" variant="ghost" onClick={() => handleVoid(p.id)}>
                                <XCircle className="w-3.5 h-3.5 mr-1 text-red-600" />
                                Void
                              </Button>
                            </PermissionGate>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Create Purchase Draft"
        subtitle="Enter invoice details. Stock is only updated after confirmation."
        size="lg"
      >
        <form onSubmit={handleCreateDraft} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Supplier"
              value={supplierId}
              onChange={(e) => {
                setSupplierId(e.target.value);
                const found = suppliers.find((s) => s.id === e.target.value);
                if (found) setSupplierName(found.name);
              }}
              options={[
                { value: '', label: 'Select or type below...' },
                ...suppliers.map((s) => ({ value: s.id, label: s.name })),
              ]}
            />
            <Input
              label="Supplier Name"
              required
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              placeholder="e.g. FreshFarm Produce"
            />
            <Input
              label="Invoice Number"
              required
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              placeholder="e.g. INV-2026-001"
            />
            <Input
              label="Invoice Date"
              type="date"
              required
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
            />
          </div>

          <div className="p-3 bg-gray-50 rounded-lg border border-gray-200 flex items-center justify-between">
            <div className="text-xs text-gray-600">
              <span className="font-semibold text-charcoal-800 block">Attach Invoice (PDF / Image)</span>
              <span>Stored privately with SHA-256 verification</span>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-gray-300 rounded-md text-xs font-semibold text-charcoal-700 cursor-pointer hover:bg-gray-50">
              <Upload className="w-3.5 h-3.5" />
              {uploadingDoc ? 'Uploading...' : documentId ? 'Uploaded ✓' : 'Choose File'}
              <input type="file" accept=".pdf,image/jpeg,image/png,image/webp" className="hidden" onChange={handleFileUpload} />
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-gray-500">Line Items</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setLines([...lines, { rawName: '', ingredientId: '', quantity: '', unit: 'kg', rate: '', taxAmount: '0' }])
                }
              >
                + Add Line
              </Button>
            </div>
            {lines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-end bg-gray-50 p-2.5 rounded-lg border border-gray-200">
                <div className="col-span-4">
                  <Select
                    label="Match Ingredient"
                    value={line.ingredientId}
                    onChange={(e) => {
                      const ing = ingredients.find((i) => i.id === e.target.value);
                      const next = [...lines];
                      next[idx] = {
                        ...line,
                        ingredientId: e.target.value,
                        rawName: ing ? ing.name : line.rawName,
                        unit: ing ? ing.baseUnit : line.unit,
                        rate: ing?.defaultUnitCost ? String(ing.defaultUnitCost) : line.rate,
                      };
                      setLines(next);
                    }}
                    options={[
                      { value: '', label: 'Select ingredient...' },
                      ...ingredients.map((i) => ({ value: i.id, label: `${i.name} (${i.baseUnit})` })),
                    ]}
                  />
                </div>
                <div className="col-span-2">
                  <Input
                    label="Qty"
                    type="number"
                    step="any"
                    required
                    value={line.quantity}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].quantity = e.target.value;
                      setLines(next);
                    }}
                  />
                </div>
                <div className="col-span-2">
                  <Input
                    label="Unit"
                    required
                    value={line.unit}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].unit = e.target.value;
                      setLines(next);
                    }}
                  />
                </div>
                <div className="col-span-3">
                  <Input
                    label={`Rate (${currency})`}
                    type="number"
                    step="any"
                    required
                    value={line.rate}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].rate = e.target.value;
                      setLines(next);
                    }}
                  />
                </div>
                <div className="col-span-1 flex justify-end pb-1">
                  {lines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                      aria-label="Remove line"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={submitting}>
              Save Draft
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
