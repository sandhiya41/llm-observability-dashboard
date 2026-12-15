import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search, Waypoints, X, AlertCircle, CheckCircle2, Clock } from 'lucide-react'
import {
  apiFetch,
  formatCurrency,
  formatLatency,
  formatNumber,
  formatRelativeTime,
} from '../lib/api'
import {
  Card,
  DataSourceBadge,
  LoadingState,
  PageHeader,
  StatusBadge,
} from '../components/UI'

export default function TracesPage() {
  const [searchParams] = useSearchParams()
  const [sourceFilter, setSourceFilter] = useState('all')
  const [search, setSearch] = useState(searchParams.get('search') || '')
  const [statusFilter, setStatusFilter] = useState('all')
  const [traces, setTraces] = useState([])
  const [selectedTrace, setSelectedTrace] = useState(null)
  const [loading, setLoading] = useState(true)

  const loadTraces = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        source: sourceFilter,
        status: statusFilter,
        search: search.trim(),
        limit: '50',
      })
      const res = await apiFetch(`/api/v1/traces?${qs.toString()}`)
      setTraces(res?.items || [])
    } finally {
      setLoading(false)
    }
  }, [sourceFilter, statusFilter, search])

  useEffect(() => {
    setLoading(true)
    loadTraces()
  }, [loadTraces])

  const openDetail = async (traceId) => {
    try {
      const detail = await apiFetch(`/api/v1/traces/${traceId}`)
      setSelectedTrace(detail)
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Trace Explorer"
        description="OpenTelemetry & Langfuse-compatible execution traces, prompt versions, spans, and stage-level debugging."
        sourceFilter={sourceFilter}
        onSourceFilterChange={setSourceFilter}
      />

      {/* Search & Filters */}
      <Card>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by trace ID, model, prompt text, or error..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2 pl-9 pr-3 text-xs sm:text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-medium"
          >
            <option value="all">All Statuses</option>
            <option value="success">Success Only</option>
            <option value="error">Errors Only</option>
          </select>
        </div>
      </Card>

      {loading ? (
        <LoadingState label="Loading execution traces..." />
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          <Card
            title={`Execution Traces (${traces.length})`}
            subtitle="Select any row to inspect OpenTelemetry span waterfall"
            className={selectedTrace ? 'lg:col-span-7' : 'lg:col-span-12'}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="pb-2.5 font-medium">Trace ID</th>
                    <th className="pb-2.5 font-medium">Model</th>
                    <th className="pb-2.5 font-medium">Prompt Ver.</th>
                    <th className="pb-2.5 font-medium">Source</th>
                    <th className="pb-2.5 font-medium">Status</th>
                    <th className="pb-2.5 font-medium">Tokens</th>
                    <th className="pb-2.5 font-medium">Latency</th>
                    <th className="pb-2.5 font-medium">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {traces.map((t) => (
                    <tr
                      key={t.id}
                      onClick={() => openDetail(t.id)}
                      className={`cursor-pointer transition-colors hover:bg-indigo-500/5 ${
                        selectedTrace?.id === t.id ? 'bg-indigo-500/10' : ''
                      }`}
                    >
                      <td className="py-2.5 pr-3 font-mono text-indigo-500">
                        {t.trace_id?.slice(0, 14)}
                      </td>
                      <td className="py-2.5 pr-3 font-mono">{t.model}</td>
                      <td className="py-2.5 pr-3 text-slate-500">{t.prompt_version || 'v1'}</td>
                      <td className="py-2.5 pr-3">
                        <DataSourceBadge source={t.data_source} />
                      </td>
                      <td className="py-2.5 pr-3">
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="py-2.5 pr-3">{formatNumber(t.total_tokens)}</td>
                      <td className="py-2.5 pr-3">{formatLatency(t.latency_ms)}</td>
                      <td className="py-2.5 text-slate-400">{formatRelativeTime(t.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {selectedTrace && (
            <Card
              title="Span & Stage Debugger"
              subtitle={`Trace ${selectedTrace.trace_id}`}
              action={
                <button
                  type="button"
                  onClick={() => setSelectedTrace(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              }
              className="lg:col-span-5"
            >
              <div className="space-y-4 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={selectedTrace.status} />
                  <DataSourceBadge source={selectedTrace.data_source} />
                  <span className="font-mono text-slate-500">
                    {formatLatency(selectedTrace.latency_ms)} ·{' '}
                    {formatCurrency(selectedTrace.cost_usd)}
                  </span>
                </div>

                {/* Execution Spans Waterfall */}
                <div>
                  <h3 className="mb-2 flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                    <Waypoints className="h-4 w-4 text-indigo-500" />
                    Execution Stages ({selectedTrace.spans?.length || 0})
                  </h3>
                  <div className="space-y-2">
                    {(selectedTrace.spans || []).map((span) => (
                      <div
                        key={span.id}
                        className={`rounded-xl border p-2.5 ${
                          span.status === 'error'
                            ? 'border-rose-500/40 bg-rose-500/10'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 font-semibold">
                            {span.status === 'error' ? (
                              <AlertCircle className="h-3.5 w-3.5 text-rose-500" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                            )}
                            {span.name}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-slate-500">
                            <Clock className="h-3 w-3" />
                            {formatLatency(span.duration_ms)}
                          </span>
                        </div>
                        {span.error_message && (
                          <p className="mt-1 text-rose-500 font-mono">{span.error_message}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="font-semibold text-slate-500 mb-1">Prompt Input</h4>
                  <pre className="max-h-36 overflow-auto rounded-xl bg-slate-950 p-3 text-[11px] text-slate-200 whitespace-pre-wrap">
                    {selectedTrace.prompt_text}
                  </pre>
                </div>

                <div>
                  <h4 className="font-semibold text-slate-500 mb-1">
                    {selectedTrace.status === 'error' ? 'Error Output' : 'Model Response'}
                  </h4>
                  <pre className="max-h-40 overflow-auto rounded-xl bg-slate-950 p-3 text-[11px] text-slate-200 whitespace-pre-wrap">
                    {selectedTrace.error_message || selectedTrace.response_text || '—'}
                  </pre>
                </div>
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  )
}
