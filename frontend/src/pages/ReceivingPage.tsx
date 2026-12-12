import React, { useState, useEffect, useMemo } from 'react';
import { ClipboardCheck, Plus, AlertTriangle, CheckCircle2, Truck } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { WorkflowStepper } from '../components/ui/WorkflowStepper';
import { PermissionGate } from '../components/ui/PermissionGate';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';
import { formatDate } from '../lib/format';

const RECEIVING_STEPS = [
  { id: 'select', label: 'Select Delivery', description: 'Supplier & invoice' },
  { id: 'verify', label: 'Verify Quantities', description: 'Ordered vs received' },
  { id: 'review', label: 'Review & Confirm', description: 'Discrepancies & audit' },
];

export default function ReceivingPage() {
  const { activeOrg } = useAuth();
  const tz = activeOrg?.timezone || 'Asia/Kolkata';

  const [checks, setChecks] = useState<any[]>([]);
  const [purchases, setPurchases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [selectedPurchaseId, setSelectedPurchaseId] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<
    Array<{
      itemName: string;
      ingredientId?: string;
      billedQty: string;
      receivedQty: string;
      unit: string;
      damagedQty: string;
      qualityIssue: string;
    }>
  >([{ itemName: '', billedQty: '', receivedQty: '', unit: 'kg', damagedQty: '0', qualityIssue: '' }]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [cRes, pRes] = await Promise.all([
        api.get<{ data: any[] }>('/v1/receiving'),
        api.get<{ data: any[] }>('/v1/purchases?limit=50'),
      ]);
      setChecks(cRes.data || []);
      setPurchases(pRes.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load receiving checks');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeOrg?.id]);

  const verifiedPurchaseIds = useMemo(
    () => new Set(checks.map((c) => c.purchaseId).filter(Boolean).map(String)),
    [checks]
  );

  const pendingDeliveries = useMemo(
    () =>
      purchases.filter(
        (p) => p.status !== 'void' && !verifiedPurchaseIds.has(String(p.id || p._id))
      ),
    [purchases, verifiedPurchaseIds]
  );

  const openNewCheckModal = (purchase?: any) => {
    setError(null);
    if (purchase) {
      const pid = String(purchase.id || purchase._id);
      setSelectedPurchaseId(pid);
      setSupplierName(purchase.supplierName || '');
      setInvoiceNumber(purchase.invoiceNumber || '');
      setItems(
        (purchase.lineItems || []).map((l: any) => ({
          itemName: l.rawName,
          ingredientId: l.ingredientId,
          billedQty: String(l.quantity),
          receivedQty: String(l.quantity),
          unit: l.unit,
          damagedQty: '0',
          qualityIssue: '',
        }))
      );
      setStep(1);
    } else {
      setSelectedPurchaseId('');
      setSupplierName('');
      setInvoiceNumber('');
      setNotes('');
      setItems([{ itemName: '', billedQty: '', receivedQty: '', unit: 'kg', damagedQty: '0', qualityIssue: '' }]);
      setStep(0);
    }
    setIsOpen(true);
  };

  const handleSelectPurchase = (pid: string) => {
    setSelectedPurchaseId(pid);
    const p = purchases.find((x) => (x.id || x._id) === pid);
    if (p) {
      setSupplierName(p.supplierName);
      setInvoiceNumber(p.invoiceNumber);
      setItems(
        (p.lineItems || []).map((l: any) => ({
          itemName: l.rawName,
          ingredientId: l.ingredientId,
          billedQty: String(l.quantity),
          receivedQty: String(l.quantity),
          unit: l.unit,
          damagedQty: '0',
          qualityIssue: '',
        }))
      );
    }
  };

  const computedDiscrepancies = useMemo(
    () =>
      items.map((i) => {
        const billed = Number(i.billedQty || 0);
        const received = Number(i.receivedQty || 0);
        const damaged = Number(i.damagedQty || 0);
        const diff = Math.round((received - billed) * 1000) / 1000;
        return { ...i, billed, received, damaged, diff, hasIssue: diff !== 0 || damaged > 0 || Boolean(i.qualityIssue.trim()) };
      }),
    [items]
  );

  const handleConfirmReceipt = async () => {
    if (submitting) return;
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      await api.post('/v1/receiving', {
        purchaseId: selectedPurchaseId || undefined,
        supplierName,
        invoiceNumber,
        notes,
        items: items.map((i) => ({
          ingredientId: i.ingredientId,
          itemName: i.itemName,
          billedQty: Number(i.billedQty),
          receivedQty: Number(i.receivedQty),
          unit: i.unit,
          damagedQty: Number(i.damagedQty || 0),
          qualityIssue: i.qualityIssue,
        })),
      });
      setIsOpen(false);
      setSuccess('Delivery check confirmed. Discrepancies (if any) are now logged in supplier history.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to record receiving check');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateResolution = async (id: string, resolutionStatus: string) => {
    try {
      await api.patch(`/v1/receiving/${id}/resolution`, { resolutionStatus });
      setSuccess('Discrepancy resolution status updated.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to update resolution');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Check a Delivery"
        technicalSubtitle="Receiving Check"
        description="Verify physically received deliveries against billed invoice quantities and log shortfalls or damaged items."
        actions={
          <PermissionGate permission="receiving:check">
            <Button size="sm" onClick={() => openNewCheckModal()}>
              <Plus className="w-4 h-4 mr-1.5" />
              New Delivery Check
            </Button>
          </PermissionGate>
        }
      />

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      {/* Pending Deliveries Awaiting Verification */}
      {!loading && pendingDeliveries.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Truck className="w-4 h-4 text-amber-700" />
              <span>Pending Deliveries to Verify ({pendingDeliveries.length})</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {pendingDeliveries.slice(0, 4).map((p) => (
                <div
                  key={p.id || p._id}
                  className="p-3 rounded-xl bg-white border border-amber-200 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-charcoal-900">{p.supplierName}</div>
                    <div className="text-gray-500">
                      Invoice {p.invoiceNumber || 'N/A'} &bull; {(p.lineItems || []).length} item(s)
                    </div>
                  </div>
                  <PermissionGate permission="receiving:check">
                    <Button size="sm" variant="outline" onClick={() => openNewCheckModal(p)}>
                      Verify Delivery
                    </Button>
                  </PermissionGate>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {loading ? (
        <div className="h-40 bg-white border border-gray-200 rounded-2xl animate-pulse" />
      ) : checks.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No delivery checks logged yet"
          description="Verify incoming deliveries against purchase invoices to catch shortfalls and damaged goods."
          actionLabel="Start Delivery Check"
          onAction={() => openNewCheckModal()}
        />
      ) : (
        <div className="space-y-4">
          {checks.map((c) => (
            <Card key={c.id} className={c.hasDiscrepancy ? 'border-amber-300' : ''}>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    {c.hasDiscrepancy ? (
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    )}
                    <span>{c.supplierName}</span>
                    {c.invoiceNumber && (
                      <span className="text-xs font-mono text-gray-500">({c.invoiceNumber})</span>
                    )}
                  </CardTitle>
                  <p className="text-xs text-gray-500 mt-0.5">Checked {formatDate(c.checkedAt, tz)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={c.hasDiscrepancy ? 'warning' : 'success'}>
                    {c.hasDiscrepancy ? `Discrepancy: ${c.resolutionStatus}` : 'Matched'}
                  </Badge>
                  {c.hasDiscrepancy && (
                    <Select
                      value={c.resolutionStatus}
                      onChange={(e) => handleUpdateResolution(c.id, e.target.value)}
                      className="w-40"
                      options={[
                        { value: 'open', label: 'Open' },
                        { value: 'acknowledged', label: 'Acknowledged' },
                        { value: 'credit_requested', label: 'Credit Requested' },
                        { value: 'resolved', label: 'Resolved' },
                      ]}
                    />
                  )}
                </div>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-gray-200 text-gray-500 uppercase">
                        <th className="py-2 px-2">Item</th>
                        <th className="py-2 px-2">Ordered / Billed</th>
                        <th className="py-2 px-2">Received</th>
                        <th className="py-2 px-2">Difference</th>
                        <th className="py-2 px-2">Damaged / Quality</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {(c.items || []).map((item: any, idx: number) => (
                        <tr key={idx}>
                          <td className="py-2 px-2 font-medium">{item.itemName}</td>
                          <td className="py-2 px-2 font-mono">
                            {item.billedQty} {item.unit}
                          </td>
                          <td className="py-2 px-2 font-mono">
                            {item.receivedQty} {item.unit}
                          </td>
                          <td
                            className={`py-2 px-2 font-mono font-bold ${
                              item.discrepancyQty < 0
                                ? 'text-red-600'
                                : item.discrepancyQty > 0
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                            }`}
                          >
                            {item.discrepancyQty > 0 ? '+' : ''}
                            {item.discrepancyQty} {item.unit}
                          </td>
                          <td className="py-2 px-2 text-gray-600">
                            {item.damagedQty > 0 ? `${item.damagedQty} ${item.unit} damaged ` : ''}
                            {item.qualityIssue || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Guided Delivery Check" size="lg">
        <div className="space-y-5">
          <WorkflowStepper steps={RECEIVING_STEPS} currentStepIndex={step} onStepClick={setStep} />

          {step === 0 && (
            <div className="space-y-4">
              {pendingDeliveries.length > 0 && (
                <Select
                  label="Link Pending Purchase (Recommended)"
                  value={selectedPurchaseId}
                  onChange={(e) => handleSelectPurchase(e.target.value)}
                  options={[
                    { value: '', label: 'Manual delivery entry (no linked purchase)' },
                    ...pendingDeliveries.map((p) => ({
                      value: p.id || p._id,
                      label: `${p.supplierName} — ${p.invoiceNumber || 'Draft'}`,
                    })),
                  ]}
                />
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Supplier Name *"
                  required
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                />
                <Input
                  label="Invoice / Challan Number"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setIsOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={!supplierName.trim()}
                  onClick={() => setStep(1)}
                >
                  Continue to Quantities
                </Button>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div className="space-y-2">
                {items.map((item, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end bg-gray-50 p-2.5 rounded-xl border border-gray-200"
                  >
                    <Input
                      label="Item *"
                      value={item.itemName}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].itemName = e.target.value;
                        setItems(next);
                      }}
                    />
                    <Input
                      label="Ordered / Billed *"
                      type="number"
                      step="any"
                      min="0"
                      value={item.billedQty}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].billedQty = e.target.value;
                        setItems(next);
                      }}
                    />
                    <Input
                      label="Actually Received *"
                      type="number"
                      step="any"
                      min="0"
                      value={item.receivedQty}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].receivedQty = e.target.value;
                        setItems(next);
                      }}
                    />
                    <Input
                      label="Unit *"
                      value={item.unit}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].unit = e.target.value;
                        setItems(next);
                      }}
                    />
                    <Input
                      label="Damaged"
                      type="number"
                      step="any"
                      min="0"
                      value={item.damagedQty}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].damagedQty = e.target.value;
                        setItems(next);
                      }}
                    />
                    <Input
                      label="Quality Issue"
                      placeholder="Optional"
                      value={item.qualityIssue}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].qualityIssue = e.target.value;
                        setItems(next);
                      }}
                    />
                  </div>
                ))}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setItems([
                      ...items,
                      { itemName: '', billedQty: '', receivedQty: '', unit: 'kg', damagedQty: '0', qualityIssue: '' },
                    ])
                  }
                >
                  + Add Another Item
                </Button>
              </div>
              <Input
                label="Delivery Notes (Optional)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Driver noted partial crate shortage"
              />
              <div className="flex justify-between gap-2">
                <Button type="button" variant="outline" onClick={() => setStep(0)}>
                  Back
                </Button>
                <Button
                  type="button"
                  disabled={items.some((i) => !i.itemName.trim() || i.billedQty === '' || i.receivedQty === '')}
                  onClick={() => setStep(2)}
                >
                  Review Discrepancies
                </Button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <Alert variant="info">
                Confirming saves this delivery verification record and flags any shortfalls or damaged items to{' '}
                <strong>{supplierName}</strong>’s supplier history. Existing confirmed stock batches are not duplicated.
              </Alert>
              <div className="overflow-x-auto border border-gray-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase">
                    <tr>
                      <th className="py-2 px-3">Item</th>
                      <th className="py-2 px-3">Ordered</th>
                      <th className="py-2 px-3">Received</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {computedDiscrepancies.map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-3 font-semibold">{item.itemName}</td>
                        <td className="py-2 px-3 font-mono">
                          {item.billed} {item.unit}
                        </td>
                        <td className="py-2 px-3 font-mono">
                          {item.received} {item.unit}
                        </td>
                        <td className="py-2 px-3">
                          {item.hasIssue ? (
                            <Badge variant="warning">
                              {item.diff !== 0 ? `${item.diff > 0 ? '+' : ''}${item.diff} ${item.unit}` : 'Quality/Damage'}
                            </Badge>
                          ) : (
                            <Badge variant="success">Matched</Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-between gap-2">
                <Button type="button" variant="outline" onClick={() => setStep(1)}>
                  Back
                </Button>
                <Button type="button" isLoading={submitting} onClick={handleConfirmReceipt}>
                  Confirm Delivery Check
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
