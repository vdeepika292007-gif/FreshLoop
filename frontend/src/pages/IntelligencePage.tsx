import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Radar, Sparkles, TrendingUp, Check, Clock, X, AlertCircle, ArrowRight, Boxes, Trash2, HandHeart, Building2 } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { Tabs } from '../components/ui/Tabs';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';
import { formatCurrency } from '../lib/format';

const CONFIDENCE_LABEL: Record<string, string> = {
  high: 'High Confidence',
  moderate: 'Moderate Confidence',
  medium: 'Moderate Confidence',
  limited_data: 'Limited Data',
  not_enough_data: 'Not Enough Data',
  low: 'Limited Data',
};

export default function IntelligencePage() {
  const { activeOrg } = useAuth();
  const currency = activeOrg?.currency || 'INR';

  const [tab, setTab] = useState('moves');
  const [branchId, setBranchId] = useState('all');
  const [branches, setBranches] = useState<any[]>([]);
  const [moves, setMoves] = useState<any[]>([]);
  const [radar, setRadar] = useState<any | null>(null);
  const [spikes, setSpikes] = useState<any[]>([]);
  const [smartOps, setSmartOps] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = branchId !== 'all' ? `?branchId=${encodeURIComponent(branchId)}` : '';
      const [mRes, rRes, sRes, opsRes, bRes] = await Promise.all([
        api.get<{ data: any[] }>('/v1/intelligence/moves'),
        api.get<{ data: any }>('/v1/intelligence/leak-radar'),
        api.get<{ data: any[] }>('/v1/intelligence/price-spikes'),
        api.get<{ data: any }>(`/v1/intelligence/smart-ops${qs}`),
        api.get<{ data: any[] }>('/v1/branches').catch(() => ({ data: [] })),
      ]);
      setMoves(mRes.data || []);
      setRadar(rRes.data || null);
      setSpikes(sRes.data || []);
      setSmartOps(opsRes.data || null);
      setBranches(bRes.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load intelligence center');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeOrg?.id, branchId]);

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
      <PageHeader
        title="Where Money Leaks & Smart Insights"
        technicalSubtitle="Intelligence Center"
        description="Plain-English operational alerts, stock & waste predictions, purchasing review suggestions, and supplier price checks."
        actions={
          branches.length > 0 ? (
            <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-full px-3 py-1.5">
              <Building2 className="w-3.5 h-3.5 text-forest-700" />
              <select
                aria-label="Intelligence Branch Scope"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="text-xs font-semibold text-charcoal-800 bg-transparent focus:outline-none"
              >
                <option value="all">All Branches (Org-Wide)</option>
                {branches.map((b: any) => (
                  <option key={b.id || b._id} value={b.id || b._id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          ) : undefined
        }
      />

      {error && <Alert variant="danger">{error}</Alert>}

      <Tabs
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'moves', label: "Today's 3 Priorities", count: moves.length },
          { id: 'radar', label: 'Where Money Leaks', count: radar?.findings?.length || 0 },
          { id: 'smart_ops', label: 'Stock & Purchasing' },
          { id: 'waste', label: 'Waste Prediction' },
          { id: 'surplus', label: 'Surplus Suggestions', count: smartOps?.surplusSuggestions?.length || 0 },
          { id: 'spikes', label: 'Supplier Prices', count: spikes.length },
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
      ) : tab === 'smart_ops' ? (
        <div className="space-y-6">
          {smartOps?.scope && (
            <Alert variant="info">
              <strong>Scope: {smartOps.scope.scopeLabel}.</strong> {smartOps.scope.note}
            </Alert>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Low-Stock & Run-Out Predictions */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Boxes className="w-4 h-4 text-forest-700" />
                  <span>Low-Stock &amp; Run-Out Predictions</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {(smartOps?.inventoryIntelligence?.lowStockPredictions || []).length === 0 ? (
                  <p className="text-gray-500">No low-stock or near-runout ingredients detected.</p>
                ) : (
                  smartOps.inventoryIntelligence.lowStockPredictions.map((p: any) => (
                    <div key={p.ingredientId} className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-charcoal-900">{p.ingredientName}</span>
                        <Badge variant="warning">{CONFIDENCE_LABEL[p.confidence] || p.confidence}</Badge>
                      </div>
                      <p className="text-gray-700">{p.explanation}</p>
                      <Link to={p.link} className="text-forest-700 font-semibold hover:underline inline-block">
                        {p.suggestedAction} &rarr;
                      </Link>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Smart Purchase Review Suggestions */}
            <Card>
              <CardHeader>
                <CardTitle>Purchase Review Suggestions (Human Approval Required)</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {(smartOps?.purchaseRecommendations || []).length === 0 ? (
                  <p className="text-gray-500">No replenishment or overstock hold suggestions right now.</p>
                ) : (
                  smartOps.purchaseRecommendations.map((r: any) => (
                    <div key={r.ingredientId} className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-charcoal-900">{r.ingredientName}</span>
                        <Badge variant={r.action === 'replenish' ? 'warning' : 'info'}>
                          {r.action === 'replenish' ? `Review +${r.suggestedReviewQty} ${r.unit}` : 'Hold Reorder'}
                        </Badge>
                      </div>
                      <p className="text-gray-700">{r.basis}</p>
                      {r.lastSupplierName && <p className="text-gray-500">Last supplier: {r.lastSupplierName}</p>}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* FEFO Expiry & Unusual Stock Movements */}
          {(smartOps?.inventoryIntelligence?.unusualMovements || []).length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Repeated Stock Adjustments for Review</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {smartOps.inventoryIntelligence.unusualMovements.map((u: any) => (
                  <div key={u.ingredientId} className="p-3 rounded-xl bg-amber-50/50 border border-amber-200 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-charcoal-900">{u.ingredientName}</span>
                      <Badge variant="neutral">{CONFIDENCE_LABEL[u.confidence]}</Badge>
                    </div>
                    <p className="text-gray-700">{u.explanation}</p>
                    <Link to={u.link} className="text-forest-700 font-semibold hover:underline inline-block">
                      {u.suggestedAction} &rarr;
                    </Link>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      ) : tab === 'waste' ? (
        <div className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-red-600" />
                <span>Waste Intelligence &amp; Cautious 7-Day Projection</span>
              </CardTitle>
              <Badge variant={smartOps?.wasteIntelligence?.status === 'ready' ? 'info' : 'warning'}>
                {CONFIDENCE_LABEL[smartOps?.wasteIntelligence?.confidence || 'not_enough_data']}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                  <span className="text-gray-500 block">Recorded Waste (30d)</span>
                  <strong className="text-lg font-mono">{formatCurrency(smartOps?.wasteIntelligence?.current30dCost ?? 0, currency)}</strong>
                </div>
                <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                  <span className="text-gray-500 block">Prior 30d Baseline</span>
                  <strong className="text-lg font-mono">
                    {smartOps?.wasteIntelligence?.prior30dCost !== null && smartOps?.wasteIntelligence?.prior30dCost !== undefined
                      ? formatCurrency(smartOps.wasteIntelligence.prior30dCost, currency)
                      : 'No prior baseline'}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                  <span className="text-gray-500 block">Projected Next 7d (Run-Rate)</span>
                  <strong className="text-lg font-mono">
                    {smartOps?.wasteIntelligence?.projectedNext7dCost !== null && smartOps?.wasteIntelligence?.projectedNext7dCost !== undefined
                      ? formatCurrency(smartOps.wasteIntelligence.projectedNext7dCost, currency)
                      : 'Not enough data'}
                  </strong>
                </div>
              </div>
              <p><strong>Prediction:</strong> {smartOps?.wasteIntelligence?.whatPredicted}</p>
              <p><strong>Supporting Data:</strong> {smartOps?.wasteIntelligence?.whyPredicted}</p>
              <p className="text-gray-500"><strong>Limitations:</strong> {smartOps?.wasteIntelligence?.limitations}</p>
              <p className="text-forest-800 font-semibold"><strong>Suggested Action:</strong> {smartOps?.wasteIntelligence?.suggestedAction}</p>
            </CardContent>
          </Card>
        </div>
      ) : tab === 'surplus' ? (
        <div className="space-y-4">
          <Alert variant="warning">
            FreshLoop never auto-publishes surplus or declares food safe to eat. Review these expiring batches manually before publishing in Community Connect.
          </Alert>
          {(smartOps?.surplusSuggestions || []).length === 0 ? (
            <EmptyState
              icon={HandHeart}
              title="No immediate surplus candidates"
              description="Active batches expiring within 2 days with remaining stock will be surfaced here for operator review."
            />
          ) : (
            smartOps.surplusSuggestions.map((s: any) => (
              <Card key={s.batchId}>
                <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-charcoal-900">{s.ingredientName}</span>
                      <Badge variant="warning">{s.quantity} {s.unit} • {s.daysUntilDate}d left</Badge>
                    </div>
                    <p className="text-gray-700">{s.explanation}</p>
                    <p className="text-[11px] text-amber-800">{s.safetyNotice}</p>
                  </div>
                  <Link to={s.link}>
                    <Button size="sm" variant="outline">Review in Community Connect &rarr;</Button>
                  </Link>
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
