import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Radar, Sparkles, TrendingUp, Check, Clock, X, AlertCircle, ArrowRight } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { Tabs } from '../components/ui/Tabs';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';
import { formatCurrency } from '../lib/format';

export default function IntelligencePage() {
  const { activeOrg } = useAuth();
  const currency = activeOrg?.currency || 'INR';

  const [tab, setTab] = useState('moves');
  const [moves, setMoves] = useState<any[]>([]);
  const [radar, setRadar] = useState<any | null>(null);
  const [spikes, setSpikes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [mRes, rRes, sRes] = await Promise.all([
        api.get<{ data: any[] }>('/v1/intelligence/moves'),
        api.get<{ data: any }>('/v1/intelligence/leak-radar'),
        api.get<{ data: any[] }>('/v1/intelligence/price-spikes'),
      ]);
      setMoves(mRes.data || []);
      setRadar(rRes.data || null);
      setSpikes(sRes.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load intelligence center');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleMoveStatus = async (id: string, status: 'done' | 'snoozed' | 'dismissed') => {
    try {
      await api.patch(`/v1/intelligence/moves/${id}/status`, { status });
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to update recommendation status');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">Intelligence Center</h1>
        <p className="text-xs text-gray-500 mt-0.5">
          Evidence-backed operational recommendations, Leak Radar anomaly detection, and price-spike warnings.
        </p>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      <Tabs
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'moves', label: "Today's 3 Moves", count: moves.length },
          { id: 'radar', label: 'Leak Radar', count: radar?.findings?.length || 0 },
          { id: 'spikes', label: 'Price-Spike Warnings', count: spikes.length },
        ]}
      />

      {loading ? (
        <div className="h-48 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : tab === 'moves' ? (
        moves.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="No urgent moves right now"
            description="When expiring batches, price spikes, receiving shortfalls, or count variances are detected, up to 3 high-priority actions will appear here."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {moves.map((m) => (
              <Card key={m.id} className="border-forest-200">
                <CardContent className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant={m.priority === 'high' ? 'danger' : 'warning'}>
                        {m.priority.toUpperCase()} PRIORITY
                      </Badge>
                      <Badge variant="neutral">Confidence: {m.confidence}</Badge>
                    </div>
                    <h3 className="text-base font-bold text-charcoal-900">{m.actionTitle}</h3>
                    <p className="text-xs text-gray-600">{m.reason}</p>
                    {m.evidence?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {m.evidence.map((ev: any, idx: number) => (
                          <span key={idx} className="text-[11px] bg-gray-100 text-charcoal-700 px-2 py-0.5 rounded font-mono">
                            {ev.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link to={m.link}>
                      <Button size="sm" variant="primary">
                        Inspect <ArrowRight className="w-3.5 h-3.5 ml-1" />
                      </Button>
                    </Link>
                    <Button size="sm" variant="outline" onClick={() => handleMoveStatus(m.id, 'done')}>
                      <Check className="w-3.5 h-3.5 mr-1" /> Done
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => handleMoveStatus(m.id, 'snoozed')}>
                      <Clock className="w-3.5 h-3.5 mr-1" /> Snooze
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => handleMoveStatus(m.id, 'dismissed')}>
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : tab === 'radar' ? (
        <div className="space-y-4">
          {radar?.missingData?.length > 0 && (
            <Alert variant="warning" title="Data Coverage Notice">
              Some Leak Radar checks need more history: {radar.missingData.join('; ')}.
            </Alert>
          )}
          {!radar?.findings || radar.findings.length === 0 ? (
            <EmptyState
              icon={Radar}
              title="No leaks or anomalies flagged"
              description="As purchases, waste events, spot-counts, and receiving checks accumulate, Leak Radar will surface confirmed and estimated patterns here."
            />
          ) : (
            radar.findings.map((f: any) => (
              <Card key={f.id}>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="text-base">{f.title}</CardTitle>
                  <div className="flex items-center gap-2">
                    <Badge variant={f.certainty === 'confirmed' ? 'danger' : 'warning'}>
                      {f.certainty.toUpperCase()}
                    </Badge>
                    <Badge variant="neutral">Confidence: {f.confidence}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-xs text-charcoal-700">
                  <p><strong className="text-charcoal-900">What changed:</strong> {f.whatChanged}</p>
                  <p><strong className="text-charcoal-900">Why flagged:</strong> {f.whyFlagged}</p>
                  <div>
                    <strong className="text-charcoal-900 block mb-1">Possible factors:</strong>
                    <ul className="list-disc pl-5 space-y-0.5 text-gray-600">
                      {f.possibleFactors.map((pf: string, idx: number) => <li key={idx}>{pf}</li>)}
                    </ul>
                  </div>
                  <p><strong className="text-charcoal-900">What remains unexplained:</strong> {f.whatRemainsUnexplained}</p>
                  <div className="pt-2 flex items-center justify-between border-t border-gray-100">
                    <span className="text-forest-800 font-semibold">Next step: {f.nextStep}</span>
                    <Link to={f.link} className="text-forest-700 font-bold hover:underline">
                      Open Module &rarr;
                    </Link>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      ) : spikes.length === 0 ? (
        <EmptyState
          icon={TrendingUp}
          title="No price spikes detected"
          description="Requires at least 3 comparable purchase receipts per ingredient before flagging a 15%+ increase."
        />
      ) : (
        <div className="space-y-3">
          {spikes.map((s) => (
            <Card key={s.ingredientId}>
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                    <span className="font-bold text-charcoal-900">{s.ingredientName}</span>
                    <Badge variant="warning">+{s.percentIncrease}%</Badge>
                  </div>
                  <p className="text-xs text-gray-600 mt-1">
                    Supplier: {s.supplierName} &bull; Sample: {s.sampleSize} receipts &bull; {s.note}
                  </p>
                </div>
                <div className="text-right font-mono text-xs">
                  <div className="font-bold text-red-700">Current: {formatCurrency(s.currentPrice, currency)}</div>
                  <div className="text-gray-500">Prior Median: {formatCurrency(s.previousMedianPrice, currency)}</div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
