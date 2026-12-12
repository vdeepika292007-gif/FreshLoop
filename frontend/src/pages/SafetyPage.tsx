import React, { useState, useEffect } from 'react';
import { Thermometer, Clock, Flame, FileCheck2, Sliders } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { Tabs } from '../components/ui/Tabs';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';
import { formatCurrency, formatDateTime } from '../lib/format';

export default function SafetyPage() {
  const { activeOrg } = useAuth();
  const currency = activeOrg?.currency || 'INR';
  const tz = activeOrg?.timezone || 'Asia/Kolkata';

  const [tab, setTab] = useState('cold');
  const [equipment, setEquipment] = useState<any[]>([]);
  const [temps, setTemps] = useState<any[]>([]);
  const [timers, setTimers] = useState<any[]>([]);
  const [oilLogs, setOilLogs] = useState<any[]>([]);
  const [docs, setDocs] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Forms
  const [eqId, setEqId] = useState('');
  const [tempC, setTempC] = useState('');
  const [tempNote, setTempNote] = useState('');

  const [timerItem, setTimerItem] = useState('');
  const [timerMins, setTimerMins] = useState('120');

  const [fryerName, setFryerName] = useState('Main Fryer 1');
  const [oilAction, setOilAction] = useState('inspection');
  const [oilReading, setOilReading] = useState('');

  const [docCategory, setDocCategory] = useState('Licence');
  const [docTitle, setDocTitle] = useState('');
  const [docExpiry, setDocExpiry] = useState('');

  const [wastePct, setWastePct] = useState('20');
  const [pricePct, setPricePct] = useState('0');
  const [simResult, setSimResult] = useState<any | null>(null);

  const loadAll = async () => {
    try {
      const [eRes, tRes, hRes, oRes, cRes] = await Promise.all([
        api.get<{ data: any[] }>('/v1/safety/equipment'),
        api.get<{ data: any[] }>('/v1/safety/temperatures'),
        api.get<{ data: any[] }>('/v1/safety/hold-timers'),
        api.get<{ data: any[] }>('/v1/safety/oil-logs'),
        api.get<{ data: any[] }>('/v1/safety/compliance-docs'),
      ]);
      setEquipment(eRes.data || []);
      if (eRes.data?.length && !eqId) setEqId(eRes.data[0].id);
      setTemps(tRes.data || []);
      setTimers(hRes.data || []);
      setOilLogs(oRes.data || []);
      setDocs(cRes.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load safety records');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleLogTemp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/v1/safety/temperatures', { equipmentId: eqId, tempC: Number(tempC), notes: tempNote });
      setTempC('');
      setTempNote('');
      setSuccess('Temperature reading logged.');
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to log temperature');
    }
  };

  const handleStartTimer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/v1/safety/hold-timers', { itemName: timerItem, durationMinutes: Number(timerMins) });
      setTimerItem('');
      setSuccess('Hold timer started.');
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to start timer');
    }
  };

  const handleLogOil = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/v1/safety/oil-logs', { fryerName, actionType: oilAction, readingValue: oilReading });
      setOilReading('');
      setSuccess('Frying oil log recorded.');
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to log frying oil');
    }
  };

  const handleAddDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/v1/safety/compliance-docs', { category: docCategory, title: docTitle, expiryDate: docExpiry || undefined });
      setDocTitle('');
      setDocExpiry('');
      setSuccess('Compliance document added to binder.');
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to add compliance document');
    }
  };

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post<{ data: any }>('/v1/safety/what-if', {
        wasteReductionPct: Number(wastePct),
        supplierPriceChangePct: Number(pricePct),
      });
      setSimResult(res.data);
    } catch (err: any) {
      setError(err.message || 'Failed to run simulation');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">Food Safety & Compliance</h1>
        <p className="text-xs text-gray-500 mt-0.5">
          User-configured Cold-Room Guard, Hold-Clock timers, Frying-Oil logs, Compliance Binder, and What-If Simulator.
        </p>
      </div>

      <Alert variant="warning">
        Verify all operational procedures and records against current FSSAI and applicable local rules. FreshLoop provides logging tools only and does not certify food safety or regulatory compliance.
      </Alert>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <Tabs
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'cold', label: 'Cold-Room Guard', count: temps.length },
          { id: 'hold', label: 'Hold-Clock', count: timers.length },
          { id: 'oil', label: 'Frying Oil', count: oilLogs.length },
          { id: 'binder', label: 'Compliance Binder', count: docs.length },
          { id: 'whatif', label: 'What-If Simulator' },
        ]}
      />

      {tab === 'cold' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Thermometer className="w-4 h-4 text-forest-700" />Log Temperature Reading</CardTitle></CardHeader>
            <CardContent>
              {equipment.length === 0 ? (
                <p className="text-xs text-gray-500">No equipment configured yet. Add cold-room/chiller units via API or demo seed.</p>
              ) : (
                <form onSubmit={handleLogTemp} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                  <Select
                    label="Equipment"
                    value={eqId}
                    onChange={(e) => setEqId(e.target.value)}
                    options={equipment.map((eq) => ({ value: eq.id, label: `${eq.name} (${eq.minTempC}°C to ${eq.maxTempC}°C)` }))}
                  />
                  <Input label="Temp (°C)" type="number" step="0.1" required value={tempC} onChange={(e) => setTempC(e.target.value)} />
                  <Input label="Note" value={tempNote} onChange={(e) => setTempNote(e.target.value)} placeholder="e.g. Morning check" />
                  <Button type="submit" size="sm">Record Reading</Button>
                </form>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Temperature History</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {temps.map((t) => (
                <div key={t.id} className="p-2.5 rounded border border-gray-200 bg-gray-50 flex justify-between items-center">
                  <div>
                    <span className="font-bold">{t.equipmentName}</span> &bull; <span className="font-mono">{t.tempC} °C</span>
                    {t.notes && <span className="text-gray-500 ml-2">({t.notes})</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={t.isBreach ? 'danger' : 'success'}>{t.isBreach ? 'BREACH' : 'IN RANGE'}</Badge>
                    <span className="text-gray-400">{formatDateTime(t.recordedAt, tz)}</span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'hold' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Clock className="w-4 h-4 text-forest-700" />Start Hold-Clock Timer</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleStartTimer} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <Input label="Prepared Item" required value={timerItem} onChange={(e) => setTimerItem(e.target.value)} placeholder="e.g. Dal Makhani Batch 2" />
                <Input label="Duration (Minutes)" type="number" required value={timerMins} onChange={(e) => setTimerMins(e.target.value)} />
                <Button type="submit" size="sm">Start Timer</Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 space-y-2 text-xs">
              {timers.map((tm) => (
                <div key={tm.id} className="p-2.5 rounded border border-gray-200 flex justify-between">
                  <span className="font-semibold">{tm.itemName} ({tm.durationMinutes} min)</span>
                  <span className="font-mono text-gray-600">Review by: {formatDateTime(tm.expiresAt, tz)}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'oil' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Flame className="w-4 h-4 text-amber-600" />Frying-Oil Log</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleLogOil} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <Input label="Fryer" required value={fryerName} onChange={(e) => setFryerName(e.target.value)} />
                <Select
                  label="Action"
                  value={oilAction}
                  onChange={(e) => setOilAction(e.target.value)}
                  options={[
                    { value: 'usage', label: 'Usage' },
                    { value: 'inspection', label: 'Inspection' },
                    { value: 'test_reading', label: 'Test Reading' },
                    { value: 'replacement', label: 'Replacement' },
                    { value: 'disposal', label: 'Disposal' },
                  ]}
                />
                <Input label="Reading / Note" value={oilReading} onChange={(e) => setOilReading(e.target.value)} placeholder="e.g. Clear, TPM 14%" />
                <Button type="submit" size="sm">Log Oil Entry</Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 space-y-2 text-xs">
              {oilLogs.map((o) => (
                <div key={o.id} className="p-2.5 rounded border border-gray-200 flex justify-between">
                  <span><strong>{o.fryerName}</strong> &bull; {o.actionType.replace('_', ' ')} {o.readingValue ? `(${o.readingValue})` : ''}</span>
                  <span className="text-gray-400">{formatDateTime(o.recordedAt, tz)}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'binder' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><FileCheck2 className="w-4 h-4 text-forest-700" />Add Compliance Record</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleAddDoc} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <Select
                  label="Category"
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value)}
                  options={[
                    { value: 'Licence', label: 'Licence' },
                    { value: 'Cleaning Record', label: 'Cleaning Record' },
                    { value: 'Hygiene Record', label: 'Hygiene Record' },
                    { value: 'Pest Control', label: 'Pest Control' },
                    { value: 'Training Record', label: 'Training Record' },
                    { value: 'Checklist', label: 'Checklist' },
                  ]}
                />
                <Input label="Title" required value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="e.g. FSSAI Registration" />
                <Input label="Expiry Date (Optional)" type="date" value={docExpiry} onChange={(e) => setDocExpiry(e.target.value)} />
                <Button type="submit" size="sm">Add to Binder</Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 space-y-2 text-xs">
              {docs.map((d) => (
                <div key={d.id} className="p-2.5 rounded border border-gray-200 flex justify-between items-center">
                  <div>
                    <Badge variant="neutral" className="mr-2">{d.category}</Badge>
                    <span className="font-semibold">{d.title}</span>
                  </div>
                  <span className="text-gray-500 font-mono">{d.expiryDate ? `Expires: ${d.expiryDate.slice(0, 10)}` : 'No expiry'}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'whatif' && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Sliders className="w-4 h-4 text-forest-700" />What-If Scenario Simulator</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleSimulate} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <Input label="Target Waste Reduction (%)" type="number" value={wastePct} onChange={(e) => setWastePct(e.target.value)} />
              <Input label="Supplier Price Change (%)" type="number" value={pricePct} onChange={(e) => setPricePct(e.target.value)} />
              <Button type="submit" size="sm">Run Scenario</Button>
            </form>
            {simResult && (
              <div className="p-4 rounded-lg bg-forest-50 border border-forest-200 space-y-2 text-xs">
                <div><strong>30d Baseline Waste Cost:</strong> {formatCurrency(simResult.baseline30d.wasteCost, currency)}</div>
                <div><strong>30d Baseline Purchase Spend:</strong> {formatCurrency(simResult.baseline30d.purchaseSpend, currency)}</div>
                <div className="text-forest-800 font-bold">
                  Estimated Waste Savings: {formatCurrency(simResult.projected30d.estimatedWasteSavings, currency)}
                </div>
                <p className="text-gray-600 italic">{simResult.disclaimer}</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
