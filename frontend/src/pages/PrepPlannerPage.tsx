import React, { useState, useEffect } from 'react';
import { CalendarDays, Sparkles, Plus, Save, RefreshCw, CheckCircle2 } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { api } from '../lib/api';

interface PlanDishRow {
  dishName: string;
  unit: string;
  lowEstimate: number;
  expectedEstimate: number;
  highEstimate: number;
  adjustedQty: number;
  sampleDays: number;
  confidence: 'high' | 'medium' | 'low';
  source: 'calculated_estimate' | 'menu_item' | 'operator_edited';
}

export default function PrepPlannerPage() {
  const [targetDate, setTargetDate] = useState(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [festivalMultiplier, setFestivalMultiplier] = useState('1.0');
  const [expectedCovers, setExpectedCovers] = useState('');
  const [planNotes, setPlanNotes] = useState('');

  const [plan, setPlan] = useState<any | null>(null);
  const [dishes, setDishes] = useState<PlanDishRow[]>([]);
  const [menuItems, setMenuItems] = useState<any[]>([]);
  const [savedPlans, setSavedPlans] = useState<any[]>([]);
  const [activeSavedPlanId, setActiveSavedPlanId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Add Menu Item Modal
  const [isMenuModalOpen, setIsMenuModalOpen] = useState(false);
  const [newDishName, setNewDishName] = useState('');
  const [newDishCategory, setNewDishCategory] = useState('Main');
  const [newDishUnit, setNewDishUnit] = useState('portions');
  const [newDishQty, setNewDishQty] = useState('15');
  const [addingMenuItem, setAddingMenuItem] = useState(false);

  const buildMergedDishes = (computedDishes: any[], customMenuItems: any[]) => {
    const map = new Map<string, PlanDishRow>();
    for (const d of computedDishes || []) {
      map.set(d.dishName.toLowerCase(), {
        dishName: d.dishName,
        unit: d.unit || 'portions',
        lowEstimate: Number(d.lowEstimate || 0),
        expectedEstimate: Number(d.expectedEstimate || 0),
        highEstimate: Number(d.highEstimate || 0),
        adjustedQty: Number(d.expectedEstimate || 0),
        sampleDays: Number(d.sampleDays || 0),
        confidence: d.confidence || 'low',
        source: 'calculated_estimate',
      });
    }
    const mult = Number(festivalMultiplier || 1);
    for (const m of customMenuItems || []) {
      const key = String(m.name || '').toLowerCase();
      if (!key || map.has(key)) continue;
      const base = Math.round(Number(m.defaultExpectedQty || 10) * (Number.isFinite(mult) ? mult : 1));
      map.set(key, {
        dishName: m.name,
        unit: m.unit || 'portions',
        lowEstimate: Math.max(0, Math.round(base * 0.8)),
        expectedEstimate: base,
        highEstimate: Math.round(base * 1.2),
        adjustedQty: base,
        sampleDays: 0,
        confidence: 'low',
        source: 'menu_item',
      });
    }
    return Array.from(map.values());
  };

  const loadPlan = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        targetDate,
        festivalMultiplier: festivalMultiplier || '1.0',
      });
      if (expectedCovers.trim()) {
        params.set('expectedCovers', expectedCovers.trim());
      }
      const [planRes, menuRes, savedRes] = await Promise.all([
        api.get<{ data: any }>(`/v1/intelligence/prep-planner?${params.toString()}`),
        api.get<{ data: any[] }>('/v1/intelligence/menu-items').catch(() => ({ data: [] })),
        api.get<{ data: any[] }>('/v1/intelligence/prep-plans').catch(() => ({ data: [] })),
      ]);

      setPlan(planRes.data);
      setMenuItems(menuRes.data || []);
      setSavedPlans(savedRes.data || []);
      setDishes(buildMergedDishes(planRes.data?.dishes || [], menuRes.data || []));
      setActiveSavedPlanId(null);
    } catch (err: any) {
      setError(err.message || 'Failed to load prep planner');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlan();
  }, []);

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccess(null);
    await loadPlan();
  };

  const handleQtyChange = (dishName: string, val: string) => {
    const parsed = Number(val);
    setDishes((prev) =>
      prev.map((d) =>
        d.dishName === dishName
          ? {
              ...d,
              adjustedQty: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
              source: 'operator_edited',
            }
          : d
      )
    );
  };

  const handleAddMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addingMenuItem || newDishName.trim().length < 2) return;
    setAddingMenuItem(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post<{ data: any }>('/v1/intelligence/menu-items', {
        name: newDishName.trim(),
        category: newDishCategory.trim() || 'Main',
        unit: newDishUnit.trim() || 'portions',
        defaultExpectedQty: Number(newDishQty || 10),
      });
      const added = res.data;
      const updatedMenu = [...menuItems.filter((m) => m.name.toLowerCase() !== added.name.toLowerCase()), added];
      setMenuItems(updatedMenu);
      setDishes((prev) => {
        const exists = prev.some((d) => d.dishName.toLowerCase() === added.name.toLowerCase());
        if (exists) return prev;
        const base = Number(added.defaultExpectedQty || 10);
        return [
          ...prev,
          {
            dishName: added.name,
            unit: added.unit || 'portions',
            lowEstimate: Math.round(base * 0.8),
            expectedEstimate: base,
            highEstimate: Math.round(base * 1.2),
            adjustedQty: base,
            sampleDays: 0,
            confidence: 'low',
            source: 'menu_item',
          },
        ];
      });
      setIsMenuModalOpen(false);
      setNewDishName('');
      setSuccess(`Added menu item "${added.name}" to Prep Planner.`);
    } catch (err: any) {
      setError(err.message || 'Failed to add menu item');
    } finally {
      setAddingMenuItem(false);
    }
  };

  const handleSavePlan = async (status: 'draft' | 'approved') => {
    if (saving || dishes.length === 0) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const payload = {
        targetDate,
        festivalMultiplier: Number(festivalMultiplier || 1),
        expectedCoversOverride: expectedCovers.trim() ? Number(expectedCovers) : undefined,
        notes: planNotes.trim(),
        status,
        dishes: dishes.map((d) => ({
          dishName: d.dishName,
          unit: d.unit,
          lowEstimate: d.lowEstimate,
          expectedEstimate: d.expectedEstimate,
          highEstimate: d.highEstimate,
          adjustedQty: d.adjustedQty,
          source: d.source,
          confidence: d.confidence,
        })),
      };

      if (activeSavedPlanId) {
        await api.patch(`/v1/intelligence/prep-plans/${activeSavedPlanId}`, payload);
      } else {
        const res = await api.post<{ data: any }>('/v1/intelligence/prep-plans', payload);
        setActiveSavedPlanId(res.data?.id || null);
      }

      const savedRes = await api.get<{ data: any[] }>('/v1/intelligence/prep-plans');
      setSavedPlans(savedRes.data || []);
      setSuccess(
        status === 'approved'
          ? `Prep plan for ${targetDate} approved and saved.`
          : `Prep plan draft for ${targetDate} saved.`
      );
    } catch (err: any) {
      setError(err.message || 'Failed to save prep plan');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadSavedPlan = (saved: any) => {
    setActiveSavedPlanId(saved.id);
    setTargetDate(saved.targetDate);
    setFestivalMultiplier(String(saved.festivalMultiplier ?? 1.0));
    setExpectedCovers(saved.expectedCoversOverride != null ? String(saved.expectedCoversOverride) : '');
    setPlanNotes(saved.notes || '');
    setDishes(
      (saved.dishes || []).map((d: any) => ({
        dishName: d.dishName,
        unit: d.unit || 'portions',
        lowEstimate: Number(d.lowEstimate || 0),
        expectedEstimate: Number(d.expectedEstimate || 0),
        highEstimate: Number(d.highEstimate || 0),
        adjustedQty: Number(d.adjustedQty ?? d.expectedEstimate ?? 0),
        sampleDays: 0,
        confidence: d.confidence || 'low',
        source: d.source || 'operator_edited',
      }))
    );
    setSuccess(`Loaded saved prep plan for ${saved.targetDate} (${saved.status}).`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">Prep Planner</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Combine historical sales baselines, menu items, and demand forecasts—then review, edit, and save your kitchen prep plan.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setIsMenuModalOpen(true)}>
            <Plus className="w-4 h-4 mr-1.5" />
            Add Menu Item
          </Button>
        </div>
      </div>

      {/* Forecast & Plan Controls */}
      <Card>
        <CardContent className="p-4">
          <form onSubmit={handleGeneratePlan} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <Input
              label="Target Prep Date"
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
            />
            <Input
              label="Festival / Event Factor"
              type="number"
              step="0.1"
              min="0.5"
              max="3"
              value={festivalMultiplier}
              onChange={(e) => setFestivalMultiplier(e.target.value)}
            />
            <Input
              label="Expected Covers / Demand Forecast"
              type="number"
              min="0"
              placeholder="Optional override (e.g. 120)"
              value={expectedCovers}
              onChange={(e) => setExpectedCovers(e.target.value)}
            />
            <Button type="submit" size="sm" isLoading={loading} disabled={loading}>
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
              Generate Plan
            </Button>
          </form>
        </CardContent>
      </Card>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      {plan?.disclaimer && <Alert variant="info">{plan.disclaimer}</Alert>}

      {loading ? (
        <div className="h-48 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : dishes.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No dishes in this prep plan yet"
          description="Add a menu item or import daily dish sales records to generate preparation quantities."
          actionLabel="Add Menu Item"
          onAction={() => setIsMenuModalOpen(true)}
        />
      ) : (
        <div className="space-y-4">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-forest-700" />
                <span>Preparation Quantities for {targetDate}</span>
              </CardTitle>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  isLoading={saving}
                  disabled={saving}
                  onClick={() => handleSavePlan('draft')}
                >
                  <Save className="w-3.5 h-3.5 mr-1.5" />
                  Save Draft
                </Button>
                <Button
                  size="sm"
                  isLoading={saving}
                  disabled={saving}
                  onClick={() => handleSavePlan('approved')}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                  Approve &amp; Save Plan
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 text-gray-500 uppercase">
                      <th className="py-2.5 px-3">Dish</th>
                      <th className="py-2.5 px-3">Source</th>
                      <th className="py-2.5 px-3">Calculated Range (Low–High)</th>
                      <th className="py-2.5 px-3">Suggested Estimate</th>
                      <th className="py-2.5 px-3">Planned Qty (Editable)</th>
                      <th className="py-2.5 px-3">Confidence</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {dishes.map((d) => (
                      <tr key={d.dishName}>
                        <td className="py-2.5 px-3 font-semibold text-charcoal-900">
                          {d.dishName}
                          <span className="text-[11px] font-normal text-gray-500 ml-1">({d.unit})</span>
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge
                            variant={
                              d.source === 'operator_edited'
                                ? 'info'
                                : d.source === 'menu_item'
                                ? 'neutral'
                                : 'warning'
                            }
                          >
                            {d.source === 'operator_edited'
                              ? 'Operator Edited'
                              : d.source === 'menu_item'
                              ? 'Menu Item'
                              : 'Calculated Estimate'}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-gray-600">
                          {d.lowEstimate} – {d.highEstimate}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-forest-800">{d.expectedEstimate}</td>
                        <td className="py-2.5 px-3 w-36">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            aria-label={`Planned quantity for ${d.dishName}`}
                            value={d.adjustedQty}
                            onChange={(e) => handleQtyChange(d.dishName, e.target.value)}
                            className="w-24 rounded border border-gray-300 px-2 py-1 font-mono text-xs font-bold text-charcoal-900 focus:outline-none focus:ring-2 focus:ring-forest-500"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge variant={d.confidence === 'high' ? 'success' : d.confidence === 'medium' ? 'warning' : 'neutral'}>
                            {d.confidence.toUpperCase()}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <Input
                label="Chef / Kitchen Plan Notes"
                placeholder="Optional prep notes, special events, or ingredient substitutions..."
                value={planNotes}
                onChange={(e) => setPlanNotes(e.target.value)}
              />
            </CardContent>
          </Card>

          {plan?.recentLeftoverNotes?.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Recent Day-Close Leftover Notes (Operator Review Required)</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {plan.recentLeftoverNotes.map((n: any) => (
                  <div key={n.closeDate} className="p-2.5 rounded bg-amber-50 border border-amber-200">
                    <span className="font-mono font-bold mr-2">{n.closeDate}:</span>
                    <span>{n.note}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Saved Prep Plans History */}
      {savedPlans.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Saved Prep Plans ({savedPlans.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {savedPlans.map((sp) => (
              <div
                key={sp.id}
                className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border border-gray-200 bg-gray-50/70 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-charcoal-900 mr-2">{sp.targetDate}</span>
                  <Badge variant={sp.status === 'approved' ? 'success' : 'warning'}>{sp.status.toUpperCase()}</Badge>
                  <span className="text-gray-500 ml-2">{sp.dishes?.length || 0} dishes • Factor {sp.festivalMultiplier}x</span>
                </div>
                <Button size="sm" variant="outline" onClick={() => handleLoadSavedPlan(sp)}>
                  Open / Edit Plan
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Add Menu Item Modal */}
      <Modal isOpen={isMenuModalOpen} onClose={() => setIsMenuModalOpen(false)} title="Add Menu Item to Prep Planner">
        <form onSubmit={handleAddMenuItem} className="space-y-3">
          <Input
            label="Dish / Menu Item Name *"
            required
            minLength={2}
            placeholder="e.g. Paneer Butter Masala"
            value={newDishName}
            onChange={(e) => setNewDishName(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Category"
              value={newDishCategory}
              onChange={(e) => setNewDishCategory(e.target.value)}
            />
            <Input
              label="Unit"
              value={newDishUnit}
              onChange={(e) => setNewDishUnit(e.target.value)}
            />
            <Input
              label="Baseline Qty"
              type="number"
              min="0"
              step="any"
              value={newDishQty}
              onChange={(e) => setNewDishQty(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setIsMenuModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={addingMenuItem} disabled={addingMenuItem}>
              Add Menu Item
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
