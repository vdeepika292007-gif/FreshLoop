import React, { useState, useEffect } from 'react';
import { ClipboardList, Plus, CheckCircle2 } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { WorkflowStepper } from '../components/ui/WorkflowStepper';
import { PermissionGate } from '../components/ui/PermissionGate';
import { api } from '../lib/api';
import { Ingredient } from '../lib/types';

export default function SpotCountPage() {
  const [counts, setCounts] = useState<any[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [title, setTitle] = useState(`Spot Count ${new Date().toISOString().slice(0, 10)}`);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [draftInputs, setDraftInputs] = useState<Record<string, Record<string, { countedQty: string; reason: string }>>>({});

  const loadData = async () => {
    setLoading(true);
    try {
      const [cRes, iRes] = await Promise.all([
        api.get<{ data: any[] }>('/v1/spot-counts'),
        api.get<{ data: Ingredient[] }>('/v1/ingredients?limit=100'),
      ]);
      setCounts(cRes.data || []);
      setIngredients(iRes.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load spot-counts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleStartCount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/v1/spot-counts', { title, ingredientIds: selectedIds });
      setIsCreateOpen(false);
      setSelectedIds([]);
      setSuccess('Blind spot-count started. Enter physical quantities without expected-stock bias.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to start spot-count');
    }
  };

  const handleSaveCounts = async (count: any) => {
    setError(null);
    setSuccess(null);
    try {
      const inputs = draftInputs[count.id] || {};
      const items = count.items
        .map((item: any) => {
          const rawVal = inputs[item.ingredientId]?.countedQty ?? (item.countedQty !== null && item.countedQty !== undefined ? String(item.countedQty) : '');
          if (rawVal === '') return null;
          return {
            ingredientId: item.ingredientId,
            countedQty: Number(rawVal),
            reason: inputs[item.ingredientId]?.reason ?? item.reason ?? '',
          };
        })
        .filter(Boolean);
      if (items.length === 0) {
        setError('Enter at least one physical count before saving draft.');
        return;
      }
      await api.patch(`/v1/spot-counts/${count.id}/counts`, { items });
      setSuccess('Draft counts saved. Expected quantities remain hidden until you submit for review.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to save physical counts');
    }
  };

  const handleSubmitForReview = async (count: any) => {
    setError(null);
    setSuccess(null);
    try {
      const inputs = draftInputs[count.id] || {};
      const items = count.items.map((item: any) => ({
        ingredientId: item.ingredientId,
        countedQty: Number(inputs[item.ingredientId]?.countedQty ?? item.countedQty ?? 0),
        reason: inputs[item.ingredientId]?.reason ?? item.reason ?? '',
      }));
      await api.patch(`/v1/spot-counts/${count.id}/counts`, { items });
      await api.post(`/v1/spot-counts/${count.id}/submit`, {});
      setSuccess('Counts submitted for variance review. Expected quantities and variances are now visible.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to submit counts for review');
    }
  };

  const handleConfirm = async (id: string) => {
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post<{ adjustmentsCreated: number }>(`/v1/spot-counts/${id}/confirm`, {});
      setSuccess(`Spot-count confirmed! ${res.adjustmentsCreated ?? 0} adjustment movement(s) recorded.`);
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to confirm spot-count');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Count Stock"
        technicalSubtitle="Blind Spot-Count"
        description="Expected quantities stay hidden throughout your draft count so physical audits remain unbiased."
        actions={
          <PermissionGate permission="spot_count:manage">
            <Button size="sm" onClick={() => setIsCreateOpen(true)}>
              <Plus className="w-4 h-4 mr-1.5" />
              Start Stock Count
            </Button>
          </PermissionGate>
        }
      />

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      {loading ? (
        <div className="h-40 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : counts.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No spot-counts yet"
          description="Select key ingredients like Paneer, Cooking oil, or Rice to run a quick blind physical audit."
          actionLabel="Start Spot-Count"
          onAction={() => setIsCreateOpen(true)}
        />
      ) : (
        <div className="space-y-4">
          {counts.map((c) => {
            const inputs = draftInputs[c.id] || {};
            const allEntered = c.items.every((i: any) => {
              const val = inputs[i.ingredientId]?.countedQty ?? i.countedQty;
              return val !== null && val !== undefined && String(val).trim() !== '';
            });
            const countedItems = c.items.filter((i: any) => {
              const val = inputs[i.ingredientId]?.countedQty ?? i.countedQty;
              return val !== null && val !== undefined && String(val).trim() !== '';
            }).length;
            const stepIndex = c.status === 'confirmed' ? 2 : c.status === 'submitted' ? 1 : 0;
            return (
              <Card key={c.id}>
                <CardHeader className="space-y-3">
                  <div className="flex flex-row items-center justify-between">
                    <div>
                      <CardTitle>{c.title}</CardTitle>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {countedItems} of {c.items.length} items counted
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={c.status === 'confirmed' ? 'success' : c.status === 'submitted' ? 'info' : 'warning'}>
                        {c.status === 'submitted' ? 'AWAITING REVIEW' : c.status.toUpperCase()}
                      </Badge>
                      {c.status === 'draft' && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => handleSaveCounts(c)}>
                            Save Draft
                          </Button>
                          {allEntered && (
                            <Button size="sm" variant="primary" onClick={() => handleSubmitForReview(c)}>
                              Submit for Review
                            </Button>
                          )}
                        </>
                      )}
                      {c.status === 'submitted' && (
                        <Button size="sm" variant="primary" onClick={() => handleConfirm(c.id)}>
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                          Confirm Adjustments
                        </Button>
                      )}
                    </div>
                  </div>
                  <WorkflowStepper
                    steps={[
                      { id: 'draft', label: 'Enter Physical Counts', description: 'Expected stock hidden' },
                      { id: 'submitted', label: 'Review Variances', description: 'Compare expected vs actual' },
                      { id: 'confirmed', label: 'Confirmed', description: 'Ledger adjusted' },
                    ]}
                    currentStepIndex={stepIndex}
                  />
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-gray-200 text-gray-500 uppercase">
                          <th className="py-2 px-2">Ingredient</th>
                          <th className="py-2 px-2">Physical Count</th>
                          <th className="py-2 px-2">Expected</th>
                          <th className="py-2 px-2">Variance</th>
                          <th className="py-2 px-2">Reason</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {c.items.map((item: any) => {
                          const inputVal = draftInputs[c.id]?.[item.ingredientId]?.countedQty ?? (item.countedQty ?? '');
                          const reasonVal = draftInputs[c.id]?.[item.ingredientId]?.reason ?? (item.reason ?? '');
                          return (
                            <tr key={item.ingredientId}>
                              <td className="py-2 px-2 font-semibold">{item.ingredientName} ({item.unit})</td>
                              <td className="py-2 px-2 w-32">
                                {c.status === 'draft' ? (
                                  <Input
                                    type="number"
                                    step="any"
                                    value={inputVal}
                                    onChange={(e) =>
                                      setDraftInputs({
                                        ...draftInputs,
                                        [c.id]: {
                                          ...(draftInputs[c.id] || {}),
                                          [item.ingredientId]: { countedQty: e.target.value, reason: String(reasonVal) },
                                        },
                                      })
                                    }
                                  />
                                ) : (
                                  <span className="font-mono">{item.countedQty} {item.unit}</span>
                                )}
                              </td>
                              <td className="py-2 px-2 font-mono text-gray-500">
                                {item.expectedQty !== undefined ? `${item.expectedQty} ${item.unit}` : 'Hidden (Blind)'}
                              </td>
                              <td className={`py-2 px-2 font-mono font-bold ${(item.varianceQty ?? 0) < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                                {item.varianceQty !== undefined && item.varianceQty !== null
                                  ? `${item.varianceQty > 0 ? '+' : ''}${item.varianceQty} ${item.unit}`
                                  : '—'}
                              </td>
                              <td className="py-2 px-2">
                                {c.status === 'draft' ? (
                                  <Input
                                    placeholder="Optional reason"
                                    value={reasonVal}
                                    onChange={(e) =>
                                      setDraftInputs({
                                        ...draftInputs,
                                        [c.id]: {
                                          ...(draftInputs[c.id] || {}),
                                          [item.ingredientId]: { countedQty: String(inputVal), reason: e.target.value },
                                        },
                                      })
                                    }
                                  />
                                ) : (
                                  item.reason || '—'
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Start Blind Spot-Count">
        <form onSubmit={handleStartCount} className="space-y-4">
          <Input label="Count Title" required value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="space-y-1.5 max-h-64 overflow-y-auto border border-gray-200 rounded-lg p-3">
            {ingredients.map((ing) => (
              <label key={ing.id} className="flex items-center gap-2 text-xs text-charcoal-800 cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(ing.id)}
                  onChange={(e) =>
                    setSelectedIds(
                      e.target.checked ? [...selectedIds, ing.id] : selectedIds.filter((id) => id !== ing.id)
                    )
                  }
                />
                <span>{ing.name} ({ing.baseUnit})</span>
              </label>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setIsCreateOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={selectedIds.length === 0}>Start Count</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
