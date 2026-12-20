import React, { useState, useEffect, useMemo } from 'react';
import {
  Receipt,
  Plus,
  CheckCircle2,
  XCircle,
  Upload,
  Download,
  Trash2,
  Search,
  ChevronDown,
  AlertCircle,
  Building2,
  X,
} from 'lucide-react';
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
import { api, ApiError, downloadAuthorizedFile } from '../lib/api';
import { formatCurrency, formatDate } from '../lib/format';
import { Ingredient } from '../lib/types';

interface LineDraft {
  rawName: string;
  ingredientId: string;
  ingredientQuery: string;
  quantity: string;
  unit: string;
  rate: string;
  taxAmount: string;
}

interface SupplierItem {
  id: string;
  name: string;
  contactName?: string;
  phone?: string;
  email?: string;
  category?: string;
}

type FieldErrors = Record<string, string>;

const EMPTY_LINE = (): LineDraft => ({
  rawName: '',
  ingredientId: '',
  ingredientQuery: '',
  quantity: '',
  unit: 'kg',
  rate: '',
  taxAmount: '0',
});

export default function PurchasesPage() {
  const { activeOrg } = useAuth();
  const currency = activeOrg?.currency || 'INR';
  const tz = activeOrg?.timezone || 'Asia/Kolkata';

  const [purchases, setPurchases] = useState<any[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  // Supplier combobox state
  const [supplierId, setSupplierId] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [supplierDropdownOpen, setSupplierDropdownOpen] = useState(false);

  // Invoice header state
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [documentId, setDocumentId] = useState('');
  const [attachedFileName, setAttachedFileName] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Line items & per-line ingredient dropdown state
  const [lines, setLines] = useState<LineDraft[]>([EMPTY_LINE()]);
  const [openIngredientLineIdx, setOpenIngredientLineIdx] = useState<number | null>(null);

  const loadAllIngredients = async (): Promise<Ingredient[]> => {
    const first = await api.get<{ data: Ingredient[]; pagination?: { pages?: number } }>(
      '/v1/ingredients?limit=100&page=1'
    );
    const items = [...(first.data || [])];
    const totalPages = Math.min(first.pagination?.pages || 1, 10);
    for (let p = 2; p <= totalPages; p++) {
      const next = await api.get<{ data: Ingredient[] }>(`/v1/ingredients?limit=100&page=${p}`);
      if (next.data?.length) items.push(...next.data);
    }
    return items;
  };

  const loadData = async () => {
    setLoading(true);
    setLoadingCatalog(true);
    setError(null);

    const [pResult, iResult, sResult] = await Promise.allSettled([
      api.get<{ data: any[] }>(`/v1/purchases${statusFilter ? `?status=${statusFilter}` : ''}`),
      loadAllIngredients(),
      api.get<{ data: SupplierItem[] }>('/v1/suppliers'),
    ]);

    const errors: string[] = [];

    if (pResult.status === 'fulfilled') {
      setPurchases(pResult.value.data || []);
    } else {
      errors.push(pResult.reason?.message || 'Failed to load purchases');
    }

    if (iResult.status === 'fulfilled') {
      setIngredients(iResult.value);
    } else {
      errors.push(iResult.reason?.message || 'Failed to load ingredients');
    }

    if (sResult.status === 'fulfilled') {
      setSuppliers(sResult.value.data || []);
    } else {
      errors.push(sResult.reason?.message || 'Failed to load suppliers');
    }

    if (errors.length > 0) {
      setError(errors.join(' • '));
    }
    setLoading(false);
    setLoadingCatalog(false);
  };

  useEffect(() => {
    loadData();
  }, [statusFilter, activeOrg?.id]);

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === supplierId) || null,
    [suppliers, supplierId]
  );

  const filteredSuppliers = useMemo(() => {
    const q = supplierName.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.phone && s.phone.toLowerCase().includes(q)) ||
        (s.category && s.category.toLowerCase().includes(q))
    );
  }, [suppliers, supplierName]);

  const selectedIngredientIds = useMemo(
    () => new Set(lines.map((l) => l.ingredientId).filter(Boolean)),
    [lines]
  );

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDoc(true);
    setFormError(null);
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
      setAttachedFileName(file.name);
      setSuccess(`Invoice document "${file.name}" attached.`);
    } catch (err: any) {
      setFormError(err.message || 'Document upload failed');
    } finally {
      setUploadingDoc(false);
    }
  };

  const validateForm = (): FieldErrors => {
    const errs: FieldErrors = {};
    if (!supplierName.trim() || supplierName.trim().length < 2) {
      errs.supplierName = 'Select an existing supplier or enter a supplier name (at least 2 characters).';
    }
    if (!invoiceNumber.trim()) {
      errs.invoiceNumber = 'Invoice number is required.';
    }
    if (!invoiceDate || Number.isNaN(new Date(invoiceDate).getTime())) {
      errs.invoiceDate = 'Enter a valid invoice date.';
    }
    if (lines.length === 0) {
      errs.lineItems = 'Add at least one invoice line item.';
    }

    const seenIngredients = new Map<string, number>();
    lines.forEach((line, idx) => {
      const ing = ingredients.find((i) => i.id === line.ingredientId);
      const itemName = (line.rawName || ing?.name || '').trim();
      if (!itemName) {
        errs[`lineItems.${idx}.ingredientId`] = 'Select an ingredient or enter an item name.';
      }
      if (line.ingredientId) {
        if (seenIngredients.has(line.ingredientId)) {
          errs[`lineItems.${idx}.ingredientId`] = `Duplicate ingredient (already selected on line ${seenIngredients.get(line.ingredientId)! + 1}).`;
        } else {
          seenIngredients.set(line.ingredientId, idx);
        }
      }
      const qty = Number(line.quantity);
      if (!line.quantity || !Number.isFinite(qty) || qty <= 0) {
        errs[`lineItems.${idx}.quantity`] = 'Quantity must be greater than 0.';
      }
      if (!line.unit.trim()) {
        errs[`lineItems.${idx}.unit`] = 'Unit is required.';
      }
      const rate = Number(line.rate);
      if (line.rate === '' || !Number.isFinite(rate) || rate < 0) {
        errs[`lineItems.${idx}.rate`] = 'Rate must be 0 or higher.';
      }
    });

    return errs;
  };

  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccess(null);

    const clientErrors = validateForm();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setFormError('Please fix the highlighted fields below before saving.');
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const payloadLines = lines.map((l) => {
        const ing = ingredients.find((i) => i.id === l.ingredientId);
        return {
          rawName: (l.rawName || ing?.name || 'Item').trim(),
          ingredientId: l.ingredientId || undefined,
          quantity: Number(l.quantity),
          unit: l.unit.trim(),
          rate: Number(l.rate),
          taxAmount: Number(l.taxAmount || 0),
        };
      });

      await api.post('/v1/purchases', {
        supplierId: supplierId || undefined,
        supplierName: supplierName.trim(),
        invoiceNumber: invoiceNumber.trim(),
        invoiceDate,
        documentId: documentId || undefined,
        lineItems: payloadLines,
      });

      setIsModalOpen(false);
      setSupplierId('');
      setSupplierName('');
      setInvoiceNumber('');
      setDocumentId('');
      setAttachedFileName('');
      setFieldErrors({});
      setFormError(null);
      setLines([EMPTY_LINE()]);
      setSuccess('Purchase draft saved. Confirm it when ready to add stock.');
      await loadData();
    } catch (err: any) {
      if (err instanceof ApiError && err.details) {
        const mapped: FieldErrors = {};
        if (Array.isArray(err.details)) {
          for (const d of err.details as Array<{ path?: string; message?: string }>) {
            if (d.path && d.message) mapped[d.path] = d.message;
          }
        } else if (typeof err.details === 'object') {
          for (const [k, v] of Object.entries(err.details as Record<string, string[]>)) {
            if (Array.isArray(v) && v.length > 0) mapped[k] = v[0];
          }
        }
        if (Object.keys(mapped).length > 0) {
          setFieldErrors(mapped);
        }
      }
      setFormError(err.message || 'Failed to create purchase draft');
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

  const handleDownloadDoc = async (docId: string, invNumber: string) => {
    setError(null);
    try {
      await downloadAuthorizedFile(`/v1/documents/${docId}/download`, `invoice-${invNumber}.pdf`);
    } catch (err: any) {
      setError(err.message || 'Failed to download attached document');
    }
  };

  const openNewPurchaseModal = () => {
    setFormError(null);
    setFieldErrors({});
    setSupplierDropdownOpen(false);
    setOpenIngredientLineIdx(null);
    setIsModalOpen(true);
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
            <Button size="sm" onClick={openNewPurchaseModal}>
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
          onAction={openNewPurchaseModal}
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
                          <button
                            type="button"
                            onClick={() => handleDownloadDoc(p.documentId, p.invoiceNumber)}
                            className="inline-flex items-center text-xs text-forest-700 hover:underline mr-2"
                          >
                            <Download className="w-3.5 h-3.5 mr-1" />
                            Doc
                          </button>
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
        <form onSubmit={handleCreateDraft} noValidate className="space-y-4">
          {formError && (
            <Alert variant="danger">
              <div className="flex items-start gap-2 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            </Alert>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Searchable Supplier Combobox */}
            <div className="sm:col-span-2 relative">
              <label className="block text-xs font-semibold text-charcoal-700 mb-1">
                Supplier *
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  aria-label="Supplier Search or Name"
                  value={supplierName}
                  onFocus={() => setSupplierDropdownOpen(true)}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSupplierName(val);
                    if (selectedSupplier && selectedSupplier.name !== val) {
                      setSupplierId('');
                    }
                    setSupplierDropdownOpen(true);
                    clearFieldError('supplierName');
                  }}
                  placeholder={
                    loadingCatalog
                      ? 'Loading suppliers...'
                      : suppliers.length > 0
                      ? 'Type or click to select a supplier...'
                      : 'No saved suppliers — type supplier name...'
                  }
                  className={`w-full pl-8 pr-8 py-2 text-xs rounded-lg border bg-white focus:outline-none focus:ring-2 focus:ring-forest-500 ${
                    fieldErrors.supplierName ? 'border-red-500' : 'border-gray-300'
                  }`}
                />
                <button
                  type="button"
                  aria-label="Toggle supplier list"
                  onClick={() => setSupplierDropdownOpen((prev) => !prev)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-charcoal-700 p-1"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>

              {selectedSupplier && (
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1">
                  <Building2 className="w-3.5 h-3.5 text-emerald-700" />
                  <span className="font-semibold">{selectedSupplier.name}</span>
                  {selectedSupplier.phone && <span>• {selectedSupplier.phone}</span>}
                  {selectedSupplier.category && <span>• {selectedSupplier.category}</span>}
                  <button
                    type="button"
                    onClick={() => {
                      setSupplierId('');
                      setSupplierName('');
                    }}
                    className="ml-auto text-emerald-700 hover:text-emerald-950"
                    aria-label="Clear selected supplier"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}

              {fieldErrors.supplierName && (
                <p className="mt-1 text-[11px] text-red-600 font-medium">{fieldErrors.supplierName}</p>
              )}

              {supplierDropdownOpen && (
                <div className="absolute z-30 mt-1 w-full max-h-48 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg text-xs">
                  {loadingCatalog ? (
                    <div className="p-3 text-gray-500">Loading suppliers...</div>
                  ) : suppliers.length === 0 ? (
                    <div className="p-3 text-gray-500">
                      No suppliers recorded for this organization yet. You can type a supplier name above or add one in Purchasing → Suppliers.
                    </div>
                  ) : filteredSuppliers.length === 0 ? (
                    <div className="p-3 text-gray-500">
                      No saved supplier matches "{supplierName}". Continue typing to use this name, or clear to browse all {suppliers.length} suppliers.
                    </div>
                  ) : (
                    filteredSuppliers.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setSupplierId(s.id);
                          setSupplierName(s.name);
                          setSupplierDropdownOpen(false);
                          clearFieldError('supplierName');
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-emerald-50 border-b border-gray-100 last:border-b-0 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-semibold text-charcoal-900">{s.name}</div>
                          {(s.contactName || s.phone || s.email) && (
                            <div className="text-[11px] text-gray-500">
                              {[s.contactName, s.phone, s.email].filter(Boolean).join(' • ')}
                            </div>
                          )}
                        </div>
                        {s.category && <Badge variant="neutral">{s.category}</Badge>}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <div>
              <Input
                label="Invoice Number *"
                required
                value={invoiceNumber}
                onChange={(e) => {
                  setInvoiceNumber(e.target.value);
                  clearFieldError('invoiceNumber');
                }}
                placeholder="e.g. INV-2026-001"
                error={fieldErrors.invoiceNumber}
              />
            </div>

            <div>
              <Input
                label="Invoice Date *"
                type="date"
                required
                value={invoiceDate}
                onChange={(e) => {
                  setInvoiceDate(e.target.value);
                  clearFieldError('invoiceDate');
                }}
                error={fieldErrors.invoiceDate}
              />
            </div>
          </div>

          <div className="p-3 bg-gray-50 rounded-lg border border-gray-200 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-gray-600">
              <span className="font-semibold text-charcoal-800 block">Attach Invoice (PDF / Image)</span>
              <span>
                {attachedFileName
                  ? `Attached: ${attachedFileName}`
                  : 'Stored privately with SHA-256 verification'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {documentId && (
                <button
                  type="button"
                  onClick={() => {
                    setDocumentId('');
                    setAttachedFileName('');
                  }}
                  className="text-xs text-red-600 hover:underline"
                >
                  Remove
                </button>
              )}
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-gray-300 rounded-md text-xs font-semibold text-charcoal-700 cursor-pointer hover:bg-gray-50">
                <Upload className="w-3.5 h-3.5" />
                {uploadingDoc ? 'Uploading...' : documentId ? 'Uploaded ✓' : 'Choose File'}
                <input
                  type="file"
                  accept=".pdf,image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleFileUpload}
                />
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-gray-500">Line Items</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setLines([...lines, EMPTY_LINE()])}
              >
                + Add Line
              </Button>
            </div>

            {lines.map((line, idx) => {
              const matchedIng = ingredients.find((i) => i.id === line.ingredientId);
              const query = (line.ingredientQuery || '').trim().toLowerCase();
              const matchingIngredients = ingredients.filter(
                (i) =>
                  !query ||
                  i.name.toLowerCase().includes(query) ||
                  i.category.toLowerCase().includes(query)
              );

              return (
                <div key={idx} className="bg-gray-50 p-3 rounded-lg border border-gray-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-charcoal-700">Line {idx + 1}</span>
                      {matchedIng ? (
                        <Badge variant="success">Matched: {matchedIng.name}</Badge>
                      ) : line.rawName.trim() ? (
                        <Badge variant="warning">Unmatched Item</Badge>
                      ) : (
                        <Badge variant="neutral">Select Ingredient</Badge>
                      )}
                    </div>
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setLines(lines.filter((_, i) => i !== idx));
                          setOpenIngredientLineIdx(null);
                        }}
                        className="p-1 text-red-600 hover:bg-red-50 rounded"
                        aria-label={`Remove line ${idx + 1}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
                    {/* Searchable Ingredient Match */}
                    <div className="sm:col-span-5 relative">
                      <label className="block text-[11px] font-semibold text-charcoal-700 mb-1">
                        Match Ingredient *
                      </label>
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          aria-label={`Match Ingredient Line ${idx + 1}`}
                          value={
                            openIngredientLineIdx === idx
                              ? line.ingredientQuery
                              : matchedIng
                              ? `${matchedIng.name} (${matchedIng.baseUnit})`
                              : line.rawName
                          }
                          onFocus={() => {
                            const next = [...lines];
                            next[idx] = {
                              ...line,
                              ingredientQuery: matchedIng ? matchedIng.name : line.rawName,
                            };
                            setLines(next);
                            setOpenIngredientLineIdx(idx);
                          }}
                          onChange={(e) => {
                            const val = e.target.value;
                            const next = [...lines];
                            next[idx] = {
                              ...line,
                              ingredientQuery: val,
                              rawName: val,
                              ingredientId: matchedIng && matchedIng.name === val ? line.ingredientId : '',
                            };
                            setLines(next);
                            setOpenIngredientLineIdx(idx);
                            clearFieldError(`lineItems.${idx}.ingredientId`);
                          }}
                          placeholder={
                            loadingCatalog
                              ? 'Loading ingredients...'
                              : ingredients.length > 0
                              ? 'Search ingredient...'
                              : 'No catalogue ingredients'
                          }
                          className={`w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border bg-white focus:outline-none focus:ring-2 focus:ring-forest-500 ${
                            fieldErrors[`lineItems.${idx}.ingredientId`] ? 'border-red-500' : 'border-gray-300'
                          }`}
                        />
                        <button
                          type="button"
                          aria-label={`Toggle ingredients line ${idx + 1}`}
                          onClick={() =>
                            setOpenIngredientLineIdx(openIngredientLineIdx === idx ? null : idx)
                          }
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-charcoal-700"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {fieldErrors[`lineItems.${idx}.ingredientId`] && (
                        <p className="mt-1 text-[11px] text-red-600 font-medium">
                          {fieldErrors[`lineItems.${idx}.ingredientId`]}
                        </p>
                      )}

                      {openIngredientLineIdx === idx && (
                        <div className="absolute z-30 mt-1 w-full max-h-44 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg text-xs">
                          {loadingCatalog ? (
                            <div className="p-2.5 text-gray-500">Loading ingredients...</div>
                          ) : ingredients.length === 0 ? (
                            <div className="p-2.5 text-gray-500">
                              No ingredients in this organization&apos;s catalogue yet. Type an item name to record an unmatched line.
                            </div>
                          ) : matchingIngredients.length === 0 ? (
                            <div className="p-2.5 text-gray-500">
                              No ingredients match &quot;{line.ingredientQuery}&quot;.
                            </div>
                          ) : (
                            matchingIngredients.map((ing) => {
                              const usedElsewhere =
                                selectedIngredientIds.has(ing.id) && line.ingredientId !== ing.id;
                              return (
                                <button
                                  key={ing.id}
                                  type="button"
                                  disabled={usedElsewhere}
                                  onClick={() => {
                                    const next = [...lines];
                                    next[idx] = {
                                      ...line,
                                      ingredientId: ing.id,
                                      ingredientQuery: ing.name,
                                      rawName: ing.name,
                                      unit: ing.baseUnit,
                                      rate:
                                        ing.defaultUnitCost && ing.defaultUnitCost > 0
                                          ? String(ing.defaultUnitCost)
                                          : line.rate,
                                    };
                                    setLines(next);
                                    setOpenIngredientLineIdx(null);
                                    clearFieldError(`lineItems.${idx}.ingredientId`);
                                    clearFieldError(`lineItems.${idx}.unit`);
                                  }}
                                  className={`w-full text-left px-2.5 py-2 border-b border-gray-100 last:border-b-0 flex items-center justify-between gap-2 ${
                                    usedElsewhere
                                      ? 'opacity-45 cursor-not-allowed bg-gray-50'
                                      : 'hover:bg-emerald-50 cursor-pointer'
                                  }`}
                                >
                                  <div>
                                    <div className="font-semibold text-charcoal-900">
                                      {ing.name} <span className="text-gray-500">({ing.baseUnit})</span>
                                    </div>
                                    <div className="text-[10px] text-gray-500">{ing.category}</div>
                                  </div>
                                  {usedElsewhere && (
                                    <span className="text-[10px] text-amber-700 font-semibold">Selected</span>
                                  )}
                                </button>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>

                    <div className="sm:col-span-2">
                      <Input
                        label="Qty *"
                        type="number"
                        step="any"
                        min="0.01"
                        required
                        value={line.quantity}
                        onChange={(e) => {
                          const next = [...lines];
                          next[idx].quantity = e.target.value;
                          setLines(next);
                          clearFieldError(`lineItems.${idx}.quantity`);
                        }}
                        error={fieldErrors[`lineItems.${idx}.quantity`]}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <Input
                        label="Unit *"
                        required
                        value={line.unit}
                        onChange={(e) => {
                          const next = [...lines];
                          next[idx].unit = e.target.value;
                          setLines(next);
                          clearFieldError(`lineItems.${idx}.unit`);
                        }}
                        error={fieldErrors[`lineItems.${idx}.unit`]}
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <Input
                        label={`Rate (${currency}) *`}
                        type="number"
                        step="any"
                        min="0"
                        required
                        value={line.rate}
                        onChange={(e) => {
                          const next = [...lines];
                          next[idx].rate = e.target.value;
                          setLines(next);
                          clearFieldError(`lineItems.${idx}.rate`);
                        }}
                        error={fieldErrors[`lineItems.${idx}.rate`]}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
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
