import { useCallback, useEffect, useState } from 'react'
import { Activity, Play, RefreshCw, Sparkles, Terminal } from 'lucide-react'
import {
  apiFetch,
  formatCompactNumber,
  formatCurrency,
  formatLatency,
  formatNumber,
  formatRelativeTime,
} from '../lib/api'
import { useToast } from '../context/ToastContext'
import {
  Card,
  DataSourceBadge,
  KpiCard,
  LoadingState,
  PageHeader,
  StatusBadge,
} from '../components/UI'

export default function MonitoringPage() {
  const { addToast } = useToast()
  const [sourceFilter, setSourceFilter] = useState('all')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  // Live LLM Playground state
  const [prompt, setPrompt] = useState(
    'Summarize why semantic caching lowers LLM latency and token cost in 2 sentences.'
  )
  const [model, setModel] = useState('gpt-4o-mini')
  const [executionMode, setExecutionMode] = useState('auto')
  const [simulateFailure, setSimulateFailure] = useState(false)
  const [running, setRunning] = useState(false)
  const [lastResult, setLastResult] = useState(null)

  const loadMonitoring = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/v1/monitoring/live?source=${sourceFilter}`)
      setData(res)
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }, [sourceFilter])

  useEffect(() => {
    loadMonitoring()
    const handler = () => loadMonitoring()
    window.addEventListener('aetherpulse:telemetry', handler)
    return () => window.removeEventListener('aetherpulse:telemetry', handler)
  }, [loadMonitoring])

  const handleRunProbe = async (e) => {
    e.preventDefault()
    if (!prompt.trim()) return
    setRunning(true)
    try {
      const res = await apiFetch('/api/v1/llm/execute', {
        method: 'POST',
        body: JSON.stringify({
          prompt: prompt.trim(),
          model,
          mode: executionMode,
          simulate_failure: simulateFailure,
        }),
      })
      setLastResult(res)
      addToast({
        type: res.status === 'success' ? 'success' : 'warning',
        title: `Trace ${res.trace_id?.slice(0, 8)} recorded`,
        message: `Source: ${res.data_source} · ${formatLatency(res.latency_ms)}`,
      })
      loadMonitoring()
    } catch (err) {
      addToast({ type: 'error', title: 'Execution failed', message: err.message })
    } finally {
      setRunning(false)
    }
  }

  if (loading && !data) return <LoadingState label="Connecting to real-time LLM monitor..." />

  const summary = data?.summary || {}
  const models = data?.models || []
  const stream = data?.recent_requests || []

  return (
    <div className="space-y-6">
      <PageHeader
        title="Real-Time LLM Monitoring"
        description="Live request stream, model throughput, token consumption, and interactive LLM probe."
        sourceFilter={sourceFilter}
        onSourceFilterChange={setSourceFilter}
        actions={
          <button
            type="button"
            onClick={loadMonitoring}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        }
      />

      {/* Metrics Summary */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard title="Total Requests" value={formatNumber(summary.total_requests)} icon={Activity} />
        <KpiCard
          title="Successful"
          value={formatNumber(summary.successful_requests)}
          subtitle={`${summary.success_rate ?? 0}% rate`}
          accent="emerald"
        />
        <KpiCard
          title="Failed"
          value={formatNumber(summary.failed_requests)}
          subtitle="Tracked errors"
          accent="rose"
        />
        <KpiCard
          title="Avg Response"
          value={formatLatency(summary.avg_latency_ms)}
          subtitle="End-to-end"
          accent="violet"
        />
        <KpiCard
          title="Total Tokens"
          value={formatCompactNumber(summary.total_tokens)}
          subtitle={`${formatCompactNumber(summary.input_tokens)} in / ${formatCompactNumber(summary.output_tokens)} out`}
          accent="blue"
        />
      </div>

      {/* Live LLM Execution & Ingestion Probe */}
      <Card
        title="Live LLM Execution & Telemetry Probe"
        subtitle="Execute a real OpenAI request (if OPENAI_API_KEY is configured on backend) or generate a labeled simulated trace to test real-time WebSockets, cost tracking, and failure alerts."
      >
        <form onSubmit={handleRunProbe} className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Prompt Input</label>
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-sm outline-none focus:border-indigo-500"
            />
          </div>

          <div className="lg:col-span-5 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Model</label>
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-medium"
                >
                  <option value="gpt-4o-mini">gpt-4o-mini</option>
                  <option value="gpt-4o">gpt-4o</option>
                  <option value="gpt-4.1-mini">gpt-4.1-mini</option>
                  <option value="claude-3-5-sonnet">claude-3-5-sonnet</option>
                  <option value="gemini-2.5-flash">gemini-2.5-flash</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Mode</label>
                <select
                  value={executionMode}
                  onChange={(e) => setExecutionMode(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-medium"
                >
                  <option value="auto">Auto (OpenAI if key set)</option>
                  <option value="openai">Force Live OpenAI</option>
                  <option value="simulate">Simulated Demo Trace</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={simulateFailure}
                onChange={(e) => setSimulateFailure(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              Inject simulated API failure (tests Intelligent Failure Detection &amp; Alerts)
            </label>

            <button
              type="submit"
              disabled={running}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-md hover:from-indigo-500 hover:to-violet-500 disabled:opacity-60 cursor-pointer"
            >
              <Play className="h-4 w-4" />
              {running ? 'Executing & Tracing...' : 'Run & Record Telemetry'}
            </button>
          </div>
        </form>

        {lastResult && (
          <div className="mt-4 rounded-xl border border-indigo-500/25 bg-indigo-500/5 p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-500" />
                <span className="font-semibold">Latest Probe Result</span>
                <DataSourceBadge source={lastResult.data_source} />
                <StatusBadge status={lastResult.status} />
              </div>
              <span className="font-mono text-slate-500">
                {lastResult.total_tokens} tokens · {formatLatency(lastResult.latency_ms)} ·{' '}
                {formatCurrency(lastResult.cost_usd)}
              </span>
            </div>
            <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-200">
              {lastResult.response_text || lastResult.error_message}
            </p>
          </div>
        )}
      </Card>

      {/* Model Performance Breakdown */}
      <Card title="Model Performance Matrix" subtitle="Per-model usage, latency, and reliability">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="pb-2.5 font-medium">Model</th>
                <th className="pb-2.5 font-medium">Requests</th>
                <th className="pb-2.5 font-medium">Success Rate</th>
                <th className="pb-2.5 font-medium">Avg Latency</th>
                <th className="pb-2.5 font-medium">Input Tokens</th>
                <th className="pb-2.5 font-medium">Output Tokens</th>
                <th className="pb-2.5 font-medium">Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {models.map((m) => (
                <tr key={m.model} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3 font-mono font-semibold">{m.model}</td>
                  <td className="py-2.5 pr-3">{formatNumber(m.requests)}</td>
                  <td className="py-2.5 pr-3">
                    <span className={m.success_rate >= 95 ? 'text-emerald-500 font-semibold' : 'text-amber-500 font-semibold'}>
                      {m.success_rate}%
                    </span>
                  </td>
                  <td className="py-2.5 pr-3">{formatLatency(m.avg_latency_ms)}</td>
                  <td className="py-2.5 pr-3">{formatNumber(m.input_tokens)}</td>
                  <td className="py-2.5 pr-3">{formatNumber(m.output_tokens)}</td>
                  <td className="py-2.5">{formatCurrency(m.cost_usd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Live Stream Table */}
      <Card
        title="Live Request Feed"
        subtitle="Real-time timestamps and execution payloads"
        action={<Terminal className="h-4 w-4 text-slate-400" />}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="pb-2.5 font-medium">Trace ID</th>
                <th className="pb-2.5 font-medium">Model</th>
                <th className="pb-2.5 font-medium">Source</th>
                <th className="pb-2.5 font-medium">Status</th>
                <th className="pb-2.5 font-medium">In / Out</th>
                <th className="pb-2.5 font-medium">Latency</th>
                <th className="pb-2.5 font-medium">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {stream.map((req) => (
                <tr key={req.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3 font-mono text-indigo-500">{req.trace_id?.slice(0, 12)}</td>
                  <td className="py-2.5 pr-3 font-mono">{req.model}</td>
                  <td className="py-2.5 pr-3">
                    <DataSourceBadge source={req.data_source} />
                  </td>
                  <td className="py-2.5 pr-3">
                    <StatusBadge status={req.status} />
                  </td>
                  <td className="py-2.5 pr-3">
                    {formatNumber(req.input_tokens)} / {formatNumber(req.output_tokens)}
                  </td>
                  <td className="py-2.5 pr-3">{formatLatency(req.latency_ms)}</td>
                  <td className="py-2.5 text-slate-400">{formatRelativeTime(req.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
