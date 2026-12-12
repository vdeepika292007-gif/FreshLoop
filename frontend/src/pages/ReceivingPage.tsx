import React, { useState, useEffect } from 'react';
import { ClipboardCheck, Plus, AlertTriangle, CheckCircle2 } from 'lucide-react';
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
import { formatDate } from '../lib/format';

export default function ReceivingPage() {
  const { activeOrg } = useAuth();
  const tz = activeOrg?.timezone || 'Asia/Kolkata';

  const [checks, setChecks] = useState<any[]>([]);
  const [purchases, setPurchases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [selectedPurchaseId, setSelectedPurchaseId] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [items, setItems] = useState<Array<{ itemName: string; ingredientId?: string; billedQty: string; receivedQty: string; unit: string; damagedQty: string; qualityIssue: string }>>([
    { itemName: '', billedQty: '', receivedQty: '', unit: 'kg', damagedQty: '0', qualityIssue: '' },
  ]);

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
  }, []);

  const handleSelectPurchase = (pid: string) => {
    setSelectedPurchaseId(pid);
    const p = purchases.find((x) => x.id === pid);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await api.post('/v1/receiving', {
        purchaseId: selectedPurchaseId || undefined,
        supplierName,
        invoiceNumber,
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
      setSuccess('Receiving check recorded.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to record receiving check');
    }
  };

  const handleUpdateResolution = async (id: string, resolutionStatus: string) => {
    try {
      await api.patch(`/v1/receiving/${id}/resolution`, { resolutionStatus });
      setSuccess('Discrepancy status updated.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to update resolution');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">Receiving Checks</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Compare billed invoice quantities against physically received deliveries and track supplier discrepancies.
          </p>
        </div>
        <PermissionGate permission="receiving:check">
          <Button size="sm" onClick={() => setIsOpen(true)}>
            <Plus className="w-4 h-4 mr-1.5" />
            New Receiving Check
          </Button>
        </PermissionGate>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      {loading ? (
        <div className="h-40 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : checks.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No receiving checks logged"
          description="Verify incoming deliveries against purchase invoices to catch shortfalls and damaged goods."
          actionLabel="Record Receiving Check"
          onAction={() => setIsOpen(true)}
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
                        <th className="py-2 px-2">Billed</th>
                        <th className="py-2 px-2">Received</th>
                        <th className="py-2 px-2">Difference</th>
                        <th className="py-2 px-2">Damaged / Quality</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {(c.items || []).map((item: any, idx: number) => (
                        <tr key={idx}>
                          <td className="py-2 px-2 font-medium">{item.itemName}</td>
                          <td className="py-2 px-2 font-mono">{item.billedQty} {item.unit}</td>
                          <td className="py-2 px-2 font-mono">{item.receivedQty} {item.unit}</td>
                          <td className={`py-2 px-2 font-mono font-bold ${item.discrepancyQty < 0 ? 'text-red-600' : item.discrepancyQty > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                            {item.discrepancyQty > 0 ? '+' : ''}{item.discrepancyQty} {item.unit}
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

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Record Receiving Check" size="lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Link to Purchase (Optional)"
              value={selectedPurchaseId}
              onChange={(e) => handleSelectPurchase(e.target.value)}
              options={[
                { value: '', label: 'Manual entry...' },
                ...purchases.map((p) => ({ value: p.id, label: `${p.invoiceNumber} — ${p.supplierName}` })),
              ]}
            />
            <Input label="Supplier" required value={supplierName} onChange={(e) => setSupplierName(e.target.value)} />
            <Input label="Invoice #" value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} />
          </div>

          <div className="space-y-2">
            {items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 bg-gray-50 p-2.5 rounded-lg border border-gray-200">
                <div className="col-span-3">
                  <Input
                    label="Item"
                    required
                    value={item.itemName}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].itemName = e.target.value;
                      setItems(next);
                    }}
                  />
                </div>
                <div className="col-span-2">
                  <Input
                    label="Billed"
                    type="number"
                    step="any"
                    required
                    value={item.billedQty}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].billedQty = e.target.value;
                      setItems(next);
                    }}
                  />
                </div>
                <div className="col-span-2">
                  <Input
                    label="Received"
                    type="number"
                    step="any"
                    required
                    value={item.receivedQty}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].receivedQty = e.target.value;
                      setItems(next);
                    }}
                  />
                </div>
                <div className="col-span-2">
                  <Input
                    label="Unit"
                    required
                    value={item.unit}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].unit = e.target.value;
                      setItems(next);
                    }}
                  />
                </div>
                <div className="col-span-3">
                  <Input
                    label="Quality / Damage Note"
                    value={item.qualityIssue}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].qualityIssue = e.target.value;
                      setItems(next);
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setIsOpen(false)}>Cancel</Button>
            <Button type="submit">Save Receiving Check</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
