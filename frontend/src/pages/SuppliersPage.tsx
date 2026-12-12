import React, { useState, useEffect } from 'react';
import { Truck, Plus } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { PermissionGate } from '../components/ui/PermissionGate';
import { api } from '../lib/api';

export default function SuppliersPage() {
  const [scorecards, setScorecards] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Produce');
  const [phone, setPhone] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.get<{ data: any[] }>('/v1/suppliers/scorecards');
      setScorecards(res.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load supplier scorecards');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/v1/suppliers', { name, category, phone });
      setIsOpen(false);
      setName('');
      setPhone('');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to create supplier');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">Suppliers & Scorecard</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Delivery accuracy, quantity discrepancies, and sample sizes across recorded purchases and receiving checks.
          </p>
        </div>
        <PermissionGate permission="suppliers:manage">
          <Button size="sm" onClick={() => setIsOpen(true)}>
            <Plus className="w-4 h-4 mr-1.5" />
            Add Supplier
          </Button>
        </PermissionGate>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      {loading ? (
        <div className="h-40 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : scorecards.length === 0 ? (
        <EmptyState
          icon={Truck}
          title="No suppliers yet"
          description="Add your vendors to track delivery accuracy, invoice discrepancies, and price trends."
          actionLabel="Add Supplier"
          onAction={() => setIsOpen(true)}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Supplier Directory & Performance ({scorecards.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-gray-500 uppercase">
                    <th className="py-2.5 px-3">Supplier</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Sample Size</th>
                    <th className="py-2.5 px-3">Accuracy</th>
                    <th className="py-2.5 px-3">Discrepancies</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {scorecards.map((s) => (
                    <tr key={s.supplierId}>
                      <td className="py-3 px-3 font-semibold text-charcoal-900">{s.supplierName}</td>
                      <td className="py-3 px-3 text-gray-600">{s.category || 'General'}</td>
                      <td className="py-3 px-3 font-mono">{s.sampleSize} records</td>
                      <td className="py-3 px-3 font-mono font-bold">
                        {s.deliveryAccuracyPct !== null ? `${s.deliveryAccuracyPct}%` : '—'}
                      </td>
                      <td className="py-3 px-3 font-mono">{s.discrepancyCount}</td>
                      <td className="py-3 px-3">
                        <Badge
                          variant={
                            s.status === 'Reliable'
                              ? 'success'
                              : s.status === 'Needs Review'
                              ? 'warning'
                              : 'neutral'
                          }
                        >
                          {s.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Add Supplier">
        <form onSubmit={handleCreate} className="space-y-4">
          <Input label="Supplier Name" required value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Category" value={category} onChange={(e) => setCategory(e.target.value)} />
          <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setIsOpen(false)}>Cancel</Button>
            <Button type="submit">Save Supplier</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
