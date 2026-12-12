import React, { useState, useEffect } from 'react';
import { Leaf, Plus, Zap, Droplets, Flame } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Alert } from '../components/ui/Alert';
import { StatCard } from '../components/ui/StatCard';
import { PermissionGate } from '../components/ui/PermissionGate';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';
import { formatCurrency } from '../lib/format';

export default function SustainabilityPage() {
  const { activeOrg } = useAuth();
  const currency = activeOrg?.currency || 'INR';

  const [summary, setSummary] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [logDate, setLogDate] = useState(new Date().toISOString().slice(0, 10));
  const [electricityKwh, setElectricityKwh] = useState('');
  const [waterLiters, setWaterLiters] = useState('');
  const [lpgKg, setLpgKg] = useState('');
  const [coversServed, setCoversServed] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.get<{ data: any }>('/v1/sustainability/summary?days=30');
      setSummary(res.data);
    } catch (err: any) {
      setError(err.message || 'Failed to load sustainability summary');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleLogUtility = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await api.post('/v1/sustainability/utilities', {
        logDate,
        electricityKwh: Number(electricityKwh || 0),
        waterLiters: Number(waterLiters || 0),
        lpgKg: Number(lpgKg || 0),
        coversServed: coversServed ? Number(coversServed) : undefined,
      });
      setElectricityKwh('');
      setWaterLiters('');
      setLpgKg('');
      setCoversServed('');
      setSuccess('Utility log recorded.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to save utility log');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">Sustainability Intelligence</h1>
        <p className="text-xs text-gray-500 mt-0.5">
          Track recorded food waste, surplus recovery, and kitchen utility consumption (electricity, water, LPG).
        </p>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}
      {summary?.note && <Alert variant="info">{summary.note}</Alert>}

      {loading ? (
        <div className="h-36 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Surplus Recovered (30d)"
            value={summary?.recorded?.surplusRecoveredItemsCount ?? 0}
            subtext={`${summary?.recorded?.communityRedistributedCount ?? 0} community • ${summary?.recorded?.organicRecoveryCount ?? 0} organic`}
            icon={Leaf}
            tone="forest"
          />
          <StatCard
            label="Estimated Waste Cost (30d)"
            value={formatCurrency(summary?.estimated?.wasteCost ?? 0, currency)}
            subtext={`${summary?.recorded?.wasteEventsCount ?? 0} recorded waste events`}
            tone="red"
          />
          <StatCard
            label="Electricity (30d)"
            value={`${summary?.recorded?.electricityKwh ?? 0} kWh`}
            subtext={summary?.estimated?.electricityPerCoverKwh ? `${summary.estimated.electricityPerCoverKwh} kWh / cover` : 'Log covers for per-plate rate'}
            icon={Zap}
            tone="amber"
          />
          <StatCard
            label="Water & LPG (30d)"
            value={`${summary?.recorded?.waterLiters ?? 0} L / ${summary?.recorded?.lpgKg ?? 0} kg`}
            subtext={`${summary?.recorded?.coversServed ?? 0} covers logged`}
            icon={summary?.recorded?.waterLiters ? Droplets : Flame}
            tone="sky"
          />
        </div>
      )}

      <PermissionGate permission="sustainability:manage">
        <Card>
          <CardHeader><CardTitle>Log Daily Utilities</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleLogUtility} className="grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
              <Input label="Date" type="date" value={logDate} onChange={(e) => setLogDate(e.target.value)} />
              <Input label="Electricity (kWh)" type="number" step="any" value={electricityKwh} onChange={(e) => setElectricityKwh(e.target.value)} />
              <Input label="Water (Liters)" type="number" step="any" value={waterLiters} onChange={(e) => setWaterLiters(e.target.value)} />
              <Input label="LPG (kg)" type="number" step="any" value={lpgKg} onChange={(e) => setLpgKg(e.target.value)} />
              <Input label="Covers Served" type="number" value={coversServed} onChange={(e) => setCoversServed(e.target.value)} />
              <Button type="submit" size="sm">
                <Plus className="w-4 h-4 mr-1" /> Save
              </Button>
            </form>
          </CardContent>
        </Card>
      </PermissionGate>
    </div>
  );
}
