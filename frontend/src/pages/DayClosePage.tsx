import React, { useState, useEffect } from 'react';
import { Moon, Save, CheckCircle2 } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Textarea } from '../components/ui/Textarea';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';
import { formatCurrency } from '../lib/format';

export default function DayClosePage() {
  const { activeOrg, hasPermission } = useAuth();
  const currency = activeOrg?.currency || 'INR';

  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [closeDate, setCloseDate] = useState(new Date().toISOString().slice(0, 10));
  const [salesTotal, setSalesTotal] = useState('');
  const [coversCount, setCoversCount] = useState('');
  const [importantLeftovers, setImportantLeftovers] = useState('');
  const [majorWasteEvents, setMajorWasteEvents] = useState('');
  const [operationalExceptions, setOperationalExceptions] = useState('');
  const [notes, setNotes] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.get<{ data: any[] }>('/v1/day-closes');
      setRecords(res.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load day close records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const saveDayClose = async (status: 'draft' | 'submitted') => {
    setError(null);
    setSuccess(null);
    try {
      await api.post('/v1/day-closes', {
        closeDate,
        salesTotal: Number(salesTotal || 0),
        coversCount: coversCount ? Number(coversCount) : undefined,
        importantLeftovers,
        majorWasteEvents,
        operationalExceptions,
        notes,
        status,
      });
      setSuccess(status === 'submitted' ? 'Day Close submitted!' : 'Day Close draft saved.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to save Day Close');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">Quick Day Close</h1>
        <p className="text-xs text-gray-500 mt-0.5">
          Capture essential end-of-day sales, covers, leftovers, and exceptions in under 2 minutes.
        </p>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Moon className="w-4 h-4 text-forest-700" />
            <span>Daily Closing Entry</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input label="Close Date" type="date" value={closeDate} onChange={(e) => setCloseDate(e.target.value)} />
            <Input label={`Sales Total (${currency})`} type="number" step="any" value={salesTotal} onChange={(e) => setSalesTotal(e.target.value)} placeholder="e.g. 42500" />
            <Input label="Covers / Orders (Optional)" type="number" value={coversCount} onChange={(e) => setCoversCount(e.target.value)} placeholder="e.g. 115" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Textarea label="Important Leftovers" value={importantLeftovers} onChange={(e) => setImportantLeftovers(e.target.value)} placeholder="e.g. Cooked Basmati Rice ~3 kg, Paneer Gravy ~1.5 kg" />
            <Textarea label="Major Waste Events" value={majorWasteEvents} onChange={(e) => setMajorWasteEvents(e.target.value)} placeholder="e.g. Spoiled tomato crate (1.5 kg)" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Operational Exceptions" value={operationalExceptions} onChange={(e) => setOperationalExceptions(e.target.value)} placeholder="e.g. 2-hour power cut at 3 PM" />
            <Input label="Shift Notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Any handover notes for tomorrow's prep" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => saveDayClose('draft')}>
              <Save className="w-3.5 h-3.5 mr-1.5" />
              Save Draft
            </Button>
            {hasPermission('day_close:submit') && (
              <Button variant="primary" size="sm" onClick={() => saveDayClose('submitted')}>
                <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                Submit Day Close
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent Day Closes</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="h-24 bg-gray-100 rounded animate-pulse" />
          ) : records.length === 0 ? (
            <p className="text-xs text-gray-500 py-4 text-center">No Day Close records yet.</p>
          ) : (
            <div className="space-y-2.5">
              {records.map((r) => (
                <div key={r.id} className="p-3 rounded-lg border border-gray-200 bg-gray-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-charcoal-900">{r.closeDate}</span>
                      <Badge variant={r.status === 'submitted' ? 'success' : 'warning'}>{r.status.toUpperCase()}</Badge>
                    </div>
                    {r.importantLeftovers && <p className="text-gray-600 mt-1">Leftovers: {r.importantLeftovers}</p>}
                  </div>
                  <div className="text-right font-mono">
                    <span className="font-bold text-forest-800 block">{formatCurrency(r.salesTotal, currency)}</span>
                    {r.priorComparison && (
                      <span className={`text-[11px] ${r.priorComparison.salesDelta >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                        {r.priorComparison.salesDelta >= 0 ? '+' : ''}
                        {formatCurrency(r.priorComparison.salesDelta, currency)} vs {r.priorComparison.priorDate}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
