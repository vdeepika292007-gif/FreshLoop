import React, { useState, useEffect } from 'react';
import { Moon, Save, CheckCircle2 } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Textarea } from '../components/ui/Textarea';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { PageHeader } from '../components/ui/PageHeader';
import { WorkflowStepper } from '../components/ui/WorkflowStepper';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';
import { formatCurrency } from '../lib/format';

const DAY_CLOSE_STEPS = [
  { id: 'sales', label: 'Sales & Activity', description: 'Today’s sales & covers' },
  { id: 'waste', label: 'Leftovers & Waste', description: 'Remaining & lost food' },
  { id: 'notes', label: 'Exceptions & Notes', description: 'Issues & handover' },
  { id: 'review', label: 'Review & Submit', description: 'Confirm Day Close' },
];

export default function DayClosePage() {
  const { activeOrg, hasPermission } = useAuth();
  const currency = activeOrg?.currency || 'INR';

  const [records, setRecords] = useState<any[]>([]);
  const [snapshot, setSnapshot] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [step, setStep] = useState(0);
  const [closeDate, setCloseDate] = useState(new Date().toISOString().slice(0, 10));
  const [salesTotal, setSalesTotal] = useState('');
  const [coversCount, setCoversCount] = useState('');
  const [leftoverStatus, setLeftoverStatus] = useState<'recorded' | 'none' | 'unknown'>('recorded');
  const [importantLeftovers, setImportantLeftovers] = useState('');
  const [wasteStatus, setWasteStatus] = useState<'recorded' | 'none' | 'unknown'>('recorded');
  const [majorWasteEvents, setMajorWasteEvents] = useState('');
  const [operationalExceptions, setOperationalExceptions] = useState('');
  const [notes, setNotes] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [dcRes, dashRes] = await Promise.all([
        api.get<{ data: any[] }>('/v1/day-closes'),
        api.get<{ data: any }>('/v1/dashboard/metrics').catch(() => ({ data: null })),
      ]);
      setRecords(dcRes.data || []);
      setSnapshot(dashRes.data);
    } catch (err: any) {
      setError(err.message || 'Failed to load day close records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeOrg?.id]);

  const resolvedLeftovers =
    leftoverStatus === 'none'
      ? 'Nothing to report'
      : leftoverStatus === 'unknown'
      ? 'Not recorded'
      : importantLeftovers;

  const resolvedWaste =
    wasteStatus === 'none'
      ? 'Nothing to report'
      : wasteStatus === 'unknown'
      ? 'Not recorded'
      : majorWasteEvents;

  const saveDayClose = async (status: 'draft' | 'submitted') => {
    if (submitting) return;
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      await api.post('/v1/day-closes', {
        closeDate,
        salesTotal: Number(salesTotal || 0),
        coversCount: coversCount ? Number(coversCount) : undefined,
        importantLeftovers: resolvedLeftovers,
        majorWasteEvents: resolvedWaste,
        operationalExceptions,
        notes,
        status,
      });
      setSuccess(
        status === 'submitted'
          ? `Day Close for ${closeDate} submitted!`
          : `Day Close draft for ${closeDate} saved.`
      );
      window.dispatchEvent(new Event('freshloop:data-updated'));
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to save Day Close');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Close the Day"
        technicalSubtitle="Guided Day Close"
        description="Complete your end-of-day sales, leftovers, waste, and operational handover in four quick steps."
      />

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <Card>
        <CardHeader className="space-y-4">
          <CardTitle className="flex items-center gap-2">
            <Moon className="w-4 h-4 text-forest-700" />
            <span>Daily Closing Entry</span>
          </CardTitle>
          <WorkflowStepper steps={DAY_CLOSE_STEPS} currentStepIndex={step} onStepClick={setStep} />
        </CardHeader>

        <CardContent className="space-y-5">
          {step === 0 && (
            <div className="space-y-4">
              {snapshot && (
                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-gray-500 block">Active Batches</span>
                    <strong className="font-mono text-sm">{snapshot.activeBatchesCount ?? 0}</strong>
                  </div>
                  <div>
                    <span className="text-gray-500 block">Stock Alerts</span>
                    <strong className="font-mono text-sm">{snapshot.kpis?.stockAlerts?.value ?? 0}</strong>
                  </div>
                  <div>
                    <span className="text-gray-500 block">Waste Logs (7d)</span>
                    <strong className="font-mono text-sm">{snapshot.kpis?.weeklyWasteCost?.eventsCount ?? 0}</strong>
                  </div>
                  <div>
                    <span className="text-gray-500 block">Open Attention Items</span>
                    <strong className="font-mono text-sm">{(snapshot.needsAttention || []).length}</strong>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Input
                  label="Close Date *"
                  type="date"
                  value={closeDate}
                  onChange={(e) => setCloseDate(e.target.value)}
                />
                <Input
                  label={`Sales Total (${currency}) *`}
                  type="number"
                  step="any"
                  min="0"
                  value={salesTotal}
                  onChange={(e) => setSalesTotal(e.target.value)}
                  placeholder="e.g. 42500"
                />
                <Input
                  label="Covers / Orders (Optional)"
                  type="number"
                  min="0"
                  value={coversCount}
                  onChange={(e) => setCoversCount(e.target.value)}
                  placeholder="e.g. 115"
                />
              </div>

              <div className="flex justify-between gap-2 pt-2">
                <Button variant="outline" size="sm" isLoading={submitting} onClick={() => saveDayClose('draft')}>
                  <Save className="w-3.5 h-3.5 mr-1.5" />
                  Save Draft
                </Button>
                <Button
                  size="sm"
                  disabled={!closeDate || salesTotal === '' || Number(salesTotal) < 0}
                  onClick={() => setStep(1)}
                >
                  Continue to Leftovers &amp; Waste
                </Button>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-charcoal-800">Important Leftovers</label>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'recorded', label: 'Record details' },
                    { id: 'none', label: 'Nothing to report' },
                    { id: 'unknown', label: 'Not recorded' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLeftoverStatus(opt.id as any)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                        leftoverStatus === opt.id
                          ? 'bg-[#231113] text-white border-[#231113]'
                          : 'bg-white text-gray-600 border-gray-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {leftoverStatus === 'recorded' && (
                  <Textarea
                    value={importantLeftovers}
                    onChange={(e) => setImportantLeftovers(e.target.value)}
                    placeholder="e.g. Cooked Basmati Rice ~3 kg, Paneer Gravy ~1.5 kg"
                  />
                )}
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-charcoal-800">Major Waste Events</label>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'recorded', label: 'Record details' },
                    { id: 'none', label: 'Nothing to report' },
                    { id: 'unknown', label: 'Not recorded' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setWasteStatus(opt.id as any)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                        wasteStatus === opt.id
                          ? 'bg-[#231113] text-white border-[#231113]'
                          : 'bg-white text-gray-600 border-gray-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {wasteStatus === 'recorded' && (
                  <Textarea
                    value={majorWasteEvents}
                    onChange={(e) => setMajorWasteEvents(e.target.value)}
                    placeholder="e.g. Spoiled tomato crate (1.5 kg)"
                  />
                )}
              </div>

              <div className="flex justify-between gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={() => setStep(0)}>
                  Back
                </Button>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" isLoading={submitting} onClick={() => saveDayClose('draft')}>
                    <Save className="w-3.5 h-3.5 mr-1.5" />
                    Save Draft
                  </Button>
                  <Button size="sm" onClick={() => setStep(2)}>
                    Continue to Exceptions
                  </Button>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Operational Exceptions (Optional)"
                  value={operationalExceptions}
                  onChange={(e) => setOperationalExceptions(e.target.value)}
                  placeholder="e.g. 2-hour power cut at 3 PM"
                />
                <Input
                  label="Shift Handover Notes (Optional)"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Any handover notes for tomorrow's prep"
                />
              </div>
              <div className="flex justify-between gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={() => setStep(1)}>
                  Back
                </Button>
                <Button size="sm" onClick={() => setStep(3)}>
                  Review Summary
                </Button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 text-xs space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <span className="text-gray-500 block">Close Date</span>
                    <strong>{closeDate}</strong>
                  </div>
                  <div>
                    <span className="text-gray-500 block">Sales Total</span>
                    <strong>{formatCurrency(Number(salesTotal || 0), currency)}</strong>
                  </div>
                  <div>
                    <span className="text-gray-500 block">Covers / Orders</span>
                    <strong>{coversCount || 'Not recorded'}</strong>
                  </div>
                </div>
                <div>
                  <span className="text-gray-500 block">Leftovers</span>
                  <strong>{resolvedLeftovers || 'Not specified'}</strong>
                </div>
                <div>
                  <span className="text-gray-500 block">Major Waste Events</span>
                  <strong>{resolvedWaste || 'Not specified'}</strong>
                </div>
                {(operationalExceptions || notes) && (
                  <div className="text-gray-600">
                    {operationalExceptions && <div>Exceptions: {operationalExceptions}</div>}
                    {notes && <div>Notes: {notes}</div>}
                  </div>
                )}
              </div>

              <div className="flex justify-between gap-2">
                <Button variant="outline" size="sm" onClick={() => setStep(2)}>
                  Back
                </Button>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" isLoading={submitting} onClick={() => saveDayClose('draft')}>
                    <Save className="w-3.5 h-3.5 mr-1.5" />
                    Save Draft
                  </Button>
                  {hasPermission('day_close:submit') && (
                    <Button variant="primary" size="sm" isLoading={submitting} onClick={() => saveDayClose('submitted')}>
                      <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                      Submit Day Close
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent Day Closes</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="h-24 bg-gray-100 rounded-xl animate-pulse" />
          ) : records.length === 0 ? (
            <p className="text-xs text-gray-500">No Day Close records yet.</p>
          ) : (
            <div className="space-y-2">
              {records.map((rec) => (
                <div
                  key={rec.id}
                  className="p-3 rounded-xl border border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-bold text-charcoal-900">{rec.closeDate}</span>
                    <span className="ml-2 font-mono text-gray-700">
                      {formatCurrency(rec.salesTotal, currency)}
                    </span>
                    {rec.coversCount !== undefined && (
                      <span className="ml-2 text-gray-500">&bull; {rec.coversCount} covers</span>
                    )}
                    {rec.priorComparison && (
                      <span
                        className={`ml-2 font-mono ${
                          rec.priorComparison.salesDelta >= 0 ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        ({rec.priorComparison.salesDelta >= 0 ? '+' : ''}
                        {formatCurrency(rec.priorComparison.salesDelta, currency)} vs {rec.priorComparison.priorDate})
                      </span>
                    )}
                    {rec.importantLeftovers && (
                      <p className="text-[11px] text-gray-600 mt-0.5">Leftovers: {rec.importantLeftovers}</p>
                    )}
                  </div>
                  <Badge variant={rec.status === 'submitted' ? 'success' : 'warning'}>
                    {rec.status.toUpperCase()}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
