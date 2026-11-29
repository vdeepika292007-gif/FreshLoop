import React, { useState, useEffect } from 'react';
import { 
  BrainCircuit, 
  Sparkles, 
  ShieldCheck, 
  AlertCircle, 
  Clock, 
  ChevronRight, 
  Info,
  Calendar,
  Layers,
  CheckCircle2,
  MessageSquare,
  Send,
  TrendingUp
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';
import { AdvisoryInsight } from '../lib/types';

export default function InsightsPage() {
  const { activeOrg } = useAuth();
  const [activeTab, setActiveTab] = useState<'insights' | 'assistant' | 'forecast'>('insights');
  const [insights, setInsights] = useState<AdvisoryInsight[]>([]);
  const [historyRuns, setHistoryRuns] = useState<any[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [timeWindowDays, setTimeWindowDays] = useState(30);

  // Assistant Q&A state
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [qaHistory, setQaHistory] = useState<any[]>([]);

  // Forecast state
  const [horizonDays, setHorizonDays] = useState(7);
  const [forecasting, setForecasting] = useState(false);
  const [forecastResult, setForecastResult] = useState<any | null>(null);

  const fetchPastRuns = async () => {
    if (!activeOrg) return;
    setLoading(true);
    try {
      const res = await api.get<any>('/v1/insights');
      const runs = res.data || [];
      setHistoryRuns(runs);

      if (runs.length > 0 && !selectedRunId) {
        setInsights(runs[0].insights || []);
        setSelectedRunId(runs[0].id);
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPastRuns();
  }, [activeOrg?.id]);

  const handleGenerate = async () => {
    if (!activeOrg) return;
    setGenerating(true);
    setError(null);

    try {
      const res = await api.post<any>('/v1/insights/generate', { days: timeWindowDays });
      setInsights(res.insights || []);
      setSelectedRunId(res.runId);
      await fetchPastRuns();
    } catch (err: any) {
      setError(err.message || 'Failed to generate advisory insights');
    } finally {
      setGenerating(false);
    }
  };

  const handleSelectRun = (run: any) => {
    setSelectedRunId(run.id);
    setInsights(run.insights || []);
  };

  const handleAskQuestion = async (qText?: string) => {
    const query = (qText ?? question).trim();
    if (!query || !activeOrg) return;
    setAsking(true);
    setError(null);
    try {
      const res = await api.post<any>('/v1/insights/ask', { question: query });
      setQaHistory((prev) => [res.data, ...prev]);
      if (!qText) setQuestion('');
    } catch (err: any) {
      setError(err.message || 'Failed to get AI assistant response');
    } finally {
      setAsking(false);
    }
  };

  const handleRunForecast = async (days: number = horizonDays) => {
    if (!activeOrg) return;
    setForecasting(true);
    setError(null);
    try {
      const res = await api.post<any>('/v1/insights/forecast', { horizonDays: days });
      setForecastResult(res.data);
    } catch (err: any) {
      setError(err.message || 'Failed to compute demand forecast');
    } finally {
      setForecasting(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'forecast' && !forecastResult && activeOrg) {
      handleRunForecast(horizonDays);
    }
  }, [activeTab, activeOrg?.id]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">
            Advisory Food Intelligence
          </h1>
          <p className="text-xs text-charcoal-500 mt-0.5">
            Statistical pattern detection across waste logs, stock velocity, and operator-recorded dates.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'insights' && (
            <>
              <select
                value={timeWindowDays}
                onChange={(e) => setTimeWindowDays(Number(e.target.value))}
                className="text-xs font-medium py-2 px-3 border border-gray-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-forest-500 text-charcoal-700"
              >
                <option value={7}>Analyze Past 7 Days</option>
                <option value={30}>Analyze Past 30 Days</option>
                <option value={60}>Analyze Past 60 Days</option>
                <option value={90}>Analyze Past 90 Days</option>
              </select>

              <Button
                variant="primary"
                size="sm"
                onClick={handleGenerate}
                isLoading={generating}
              >
                <Sparkles className="w-4 h-4 mr-1.5 text-emerald-300" />
                Generate New Analysis
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('insights')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'insights'
              ? 'bg-forest-700 text-white'
              : 'bg-white border border-gray-200 text-charcoal-700 hover:bg-gray-50'
          }`}
        >
          <BrainCircuit className="w-4 h-4" />
          Advisory Insights
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('assistant')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'assistant'
              ? 'bg-forest-700 text-white'
              : 'bg-white border border-gray-200 text-charcoal-700 hover:bg-gray-50'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          AI Kitchen Assistant
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('forecast')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'forecast'
              ? 'bg-forest-700 text-white'
              : 'bg-white border border-gray-200 text-charcoal-700 hover:bg-gray-50'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          Demand Forecasting
        </button>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      {/* Mandatory Food Safety Guard Banner */}
      <Card className="bg-forest-50/70 border-forest-200">
        <div className="flex gap-3 text-forest-900 text-xs">
          <ShieldCheck className="w-6 h-6 text-forest-700 flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="font-bold text-sm text-forest-950">Food-Safety & Advisory Boundaries</h4>
            <p className="leading-relaxed text-forest-800">
              FreshLoop insights identify historical correlations and operational volume trends. They <strong>never</strong> certify food safety, predict biological expiry, or alter recorded dates. All food handling, preparation, and disposal decisions remain strictly with certified kitchen operators.
            </p>
          </div>
        </div>
      </Card>

      {activeTab === 'insights' && (
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Past Runs Sidebar */}
        <div className="lg:col-span-1 space-y-3">
          <Card className="p-3">
            <h3 className="text-xs font-bold uppercase text-charcoal-600 tracking-wider mb-2 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-charcoal-400" />
              Analysis History
            </h3>
            {historyRuns.length === 0 ? (
              <p className="text-xs text-charcoal-400 py-4 text-center">
                No past analysis runs yet. Click "Generate" to run your first analysis.
              </p>
            ) : (
              <div className="space-y-1.5">
                {historyRuns.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => handleSelectRun(r)}
                    className={`w-full text-left p-2.5 rounded-lg text-xs transition-colors flex items-center justify-between ${
                      selectedRunId === r.id
                        ? 'bg-forest-100 text-forest-900 font-semibold border border-forest-200'
                        : 'hover:bg-gray-100 text-charcoal-700'
                    }`}
                  >
                    <div>
                      <span className="block font-medium">
                        {new Date(r.createdAt).toLocaleDateString()} at {new Date(r.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <span className="text-[10px] text-charcoal-500">
                        {r.recordsAnalyzed} records &bull; {r.insightsCount} findings
                      </span>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Insights Display */}
        <div className="lg:col-span-3 space-y-4">
          {loading ? (
            <Card className="py-16 text-center text-xs text-charcoal-400">
              Loading intelligence findings...
            </Card>
          ) : insights.length === 0 ? (
            <Card className="py-16 text-center">
              <div className="w-12 h-12 rounded-xl bg-forest-50 text-forest-600 flex items-center justify-center mx-auto mb-3">
                <BrainCircuit className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-charcoal-800">
                Ready to generate advisory insights
              </h3>
              <p className="text-xs text-charcoal-500 max-w-md mx-auto mt-1 mb-4">
                The Python AI microservice will analyze your recorded batches, usages, and waste incidents to extract operational insights.
              </p>
              <Button variant="primary" size="sm" onClick={handleGenerate} isLoading={generating}>
                <Sparkles className="w-4 h-4 mr-1.5 text-emerald-300" />
                Run AI Analysis
              </Button>
            </Card>
          ) : (
            insights.map((insight) => (
              <Card key={insight.id} className="border-gray-200 hover:border-forest-200 transition-all">
                <CardHeader>
                  <div className="flex items-start justify-between gap-3 w-full">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <Badge
                          variant={
                            insight.category === 'waste_pattern'
                              ? 'warning'
                              : insight.category === 'stock_velocity'
                              ? 'info'
                              : insight.category === 'reminder_advisory'
                              ? 'danger'
                              : 'default'
                          }
                          size="sm"
                        >
                          {insight.category.replace('_', ' ').toUpperCase()}
                        </Badge>
                        <span className="text-[10px] text-charcoal-400 font-mono">
                          {insight.modelVersion}
                        </span>
                      </div>
                      <CardTitle className="text-base font-bold text-charcoal-900">
                        {insight.title}
                      </CardTitle>
                    </div>

                    <Badge variant="neutral" size="sm" className="whitespace-nowrap flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-forest-600" />
                      Human Review Required
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 pt-3">
                  <p className="text-xs text-charcoal-700 leading-relaxed font-medium">
                    {insight.summary}
                  </p>

                  {/* Evidence Table / Grid */}
                  {insight.evidence && insight.evidence.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {insight.evidence.map((ev, i) => (
                        <div key={i} className="p-3 rounded-lg bg-gray-50 border border-gray-100 text-xs">
                          <span className="text-[11px] font-semibold text-charcoal-500 uppercase block">
                            {ev.label}
                          </span>
                          <span className="text-sm font-bold text-forest-800 font-mono block mt-0.5">
                            {ev.value}
                          </span>
                          <span className="text-[11px] text-charcoal-500 block mt-0.5">
                            {ev.context}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Limitations and Data Window */}
                  <div className="p-3 rounded-lg bg-amber-50/50 border border-amber-100 text-xs text-amber-900 space-y-1">
                    <span className="font-semibold block text-[11px] text-amber-800 uppercase tracking-wider">
                      Stated Limitations & Boundary Conditions:
                    </span>
                    <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-amber-800">
                      {insight.limitations?.map((lim, i) => (
                        <li key={i}>{lim}</li>
                      ))}
                    </ul>
                    {insight.dataWindow && (
                      <div className="text-[10px] text-amber-700 pt-1 font-mono">
                        Data Window: {new Date(insight.dataWindow.startDate).toLocaleDateString()} &mdash; {new Date(insight.dataWindow.endDate).toLocaleDateString()} ({insight.dataWindow.recordsAnalyzed} records evaluated)
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
      )}

      {/* AI Kitchen Assistant Tab */}
      {activeTab === 'assistant' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <MessageSquare className="w-4 h-4 text-forest-700" />
                Ask FreshLoop AI Assistant
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {[
                  'Which ingredient has the highest recorded waste cost?',
                  'Which ingredients are running low?',
                  'Which ingredients show repeated waste?',
                  'What should I review before my next purchase?',
                  'Compare waste across different periods',
                  'What changed in my inventory this month?',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={asking}
                    onClick={() => handleAskQuestion(preset)}
                    className="text-xs px-3 py-1.5 rounded-full bg-forest-50 text-forest-800 border border-forest-200 hover:bg-forest-100 transition-colors"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAskQuestion();
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask a question about your restaurant's stock, waste cost, or upcoming reviews..."
                  className="flex-1 px-3 py-2 text-sm bg-white border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-forest-500"
                />
                <Button type="submit" variant="primary" size="sm" isLoading={asking}>
                  <Send className="w-4 h-4 mr-1.5" />
                  Ask
                </Button>
              </form>
            </CardContent>
          </Card>

          {qaHistory.map((qa, idx) => (
            <Card key={idx} className="border-forest-200">
              <CardContent className="space-y-3 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-charcoal-900">Q: {qa.question}</span>
                  <Badge variant="neutral" size="sm">{qa.modelVersion}</Badge>
                </div>
                <p className="text-sm text-charcoal-800 leading-relaxed bg-forest-50/50 p-3 rounded-lg border border-forest-100">
                  {qa.answer}
                </p>
                {qa.evidence && qa.evidence.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {qa.evidence.map((ev: any, i: number) => (
                      <div key={i} className="p-2.5 rounded-md bg-gray-50 border border-gray-100 text-xs">
                        <span className="text-[11px] font-semibold text-charcoal-500 block">{ev.label}</span>
                        <span className="font-mono font-bold text-forest-800 block">{ev.value}</span>
                        <span className="text-[10px] text-charcoal-500 block">{ev.context}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="text-[11px] text-amber-800 bg-amber-50/50 p-2 rounded border border-amber-100">
                  {qa.limitations?.join(' • ')}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Demand Forecasting Tab */}
      {activeTab === 'forecast' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 w-full">
                <div>
                  <CardTitle className="text-base">Ingredient Demand Forecast (Historical Usage)</CardTitle>
                  <p className="text-xs text-charcoal-500 mt-0.5">
                    Estimates future requirements with uncertainty ranges. Ingredients with fewer than 3 usage days are marked insufficient.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={horizonDays}
                    onChange={(e) => {
                      const d = Number(e.target.value);
                      setHorizonDays(d);
                      handleRunForecast(d);
                    }}
                    className="text-xs bg-white border border-gray-300 rounded-md px-2.5 py-2 font-medium"
                  >
                    <option value={7}>Next 7 Days</option>
                    <option value={14}>Next 14 Days</option>
                    <option value={30}>Next 30 Days</option>
                  </select>
                  <Button variant="primary" size="sm" onClick={() => handleRunForecast(horizonDays)} isLoading={forecasting}>
                    Recalculate
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {forecasting ? (
                <div className="py-10 text-center text-xs text-charcoal-500">Analyzing historical usage movements...</div>
              ) : !forecastResult || !forecastResult.forecasts?.length ? (
                <div className="py-10 text-center text-xs text-charcoal-500">No active ingredients found to forecast.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-charcoal-700">
                    <thead className="uppercase text-[11px] text-charcoal-500 bg-gray-50 border-b border-gray-100">
                      <tr>
                        <th className="py-2.5 px-3">Ingredient</th>
                        <th className="py-2.5 px-3">On Hand</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Projected ({forecastResult.horizonDays}d)</th>
                        <th className="py-2.5 px-3">Uncertainty Range</th>
                        <th className="py-2.5 px-3">Basis & Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {forecastResult.forecasts.map((f: any) => (
                        <tr key={f.ingredientId} className="hover:bg-gray-50/60">
                          <td className="py-3 px-3 font-semibold text-charcoal-900">{f.ingredientName}</td>
                          <td className="py-3 px-3 font-mono">{f.currentOnHand} {f.unit}</td>
                          <td className="py-3 px-3">
                            <Badge variant={f.status === 'forecast_ready' ? 'success' : 'neutral'} size="sm">
                              {f.status === 'forecast_ready' ? 'Forecast Ready' : 'Insufficient Data'}
                            </Badge>
                          </td>
                          <td className="py-3 px-3 font-mono font-bold text-forest-800">
                            {f.projectedDemand !== null ? `${f.projectedDemand} ${f.unit}` : '—'}
                          </td>
                          <td className="py-3 px-3 font-mono text-charcoal-600">
                            {f.lowEstimate !== null ? `${f.lowEstimate} – ${f.highEstimate} ${f.unit}` : '—'}
                          </td>
                          <td className="py-3 px-3 text-charcoal-600 max-w-xs">{f.explanation}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {forecastResult?.limitations && (
                <div className="mt-4 p-3 rounded-lg bg-amber-50/50 border border-amber-100 text-[11px] text-amber-800">
                  <strong>Human Review Required:</strong> {forecastResult.limitations.join(' ')}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
