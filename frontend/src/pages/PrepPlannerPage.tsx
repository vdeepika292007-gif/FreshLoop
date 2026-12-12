import React, { useState, useEffect } from 'react';
import { CalendarDays, Sparkles } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { EmptyState } from '../components/ui/EmptyState';
import { api } from '../lib/api';

export default function PrepPlannerPage() {
  const [targetDate, setTargetDate] = useState(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [festivalMultiplier, setFestivalMultiplier] = useState('1.0');
  const [plan, setPlan] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPlan = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ data: any }>(
        `/v1/intelligence/prep-planner?targetDate=${targetDate}&festivalMultiplier=${festivalMultiplier}`
      );
      setPlan(res.data);
    } catch (err: any) {
      setError(err.message || 'Failed to load prep planner');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlan();
  }, [targetDate, festivalMultiplier]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">Prep Planner</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Same-weekday statistical baselines combined with Day Close leftover notes and festival adjustments.
          </p>
        </div>
        <div className="flex items-end gap-3">
          <Input label="Target Date" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} className="w-40" />
          <Input
            label="Festival / Event Factor"
            type="number"
            step="0.1"
            min="0.5"
            max="3"
            value={festivalMultiplier}
            onChange={(e) => setFestivalMultiplier(e.target.value)}
            className="w-36"
          />
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      {plan?.disclaimer && <Alert variant="info">{plan.disclaimer}</Alert>}

      {loading ? (
        <div className="h-48 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : !plan?.dishes || plan.dishes.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="Not enough sales history for prep estimates"
          description="Import daily dish sales records or complete Day Closes to unlock same-weekday prep ranges."
        />
      ) : (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-forest-700" />
                <span>Estimated Prep Ranges for {plan.targetDate}</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 text-gray-500 uppercase">
                      <th className="py-2.5 px-3">Dish</th>
                      <th className="py-2.5 px-3">Low</th>
                      <th className="py-2.5 px-3">Expected</th>
                      <th className="py-2.5 px-3">High</th>
                      <th className="py-2.5 px-3">Sample Days</th>
                      <th className="py-2.5 px-3">Confidence</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {plan.dishes.map((d: any) => (
                      <tr key={d.dishName}>
                        <td className="py-2.5 px-3 font-semibold text-charcoal-900">{d.dishName}</td>
                        <td className="py-2.5 px-3 font-mono text-gray-600">{d.lowEstimate}</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-forest-800">{d.expectedEstimate}</td>
                        <td className="py-2.5 px-3 font-mono text-gray-600">{d.highEstimate}</td>
                        <td className="py-2.5 px-3 font-mono">{d.sampleDays}</td>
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
            </CardContent>
          </Card>

          {plan.recentLeftoverNotes?.length > 0 && (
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
    </div>
  );
}
