import { useCallback, useEffect, useState } from 'react'
import { AlertOctagon, BrainCircuit, CheckCircle2, RefreshCw, ShieldAlert, Wrench } from 'lucide-react'
import { apiFetch, formatRelativeTime } from '../lib/api'
import { useToast } from '../context/ToastContext'
import { Card, DataSourceBadge, LoadingState, PageHeader, StatusBadge } from '../components/UI'

export default function ErrorsPage() {
  const { addToast } = useToast()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [scanning, setScanning] = useState(false)

  const loadDiagnostics = useCallback(async () => {
    try {
      const res = await apiFetch('/api/v1/diagnostics/errors')
      setData(res)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDiagnostics()
  }, [loadDiagnostics])

  const runAnomalyScan = async () => {
    setScanning(true)
    try {
      const res = await apiFetch('/api/v1/diagnostics/scan', { method: 'POST' })
      addToast({
        type: 'info',
        title: 'ML Anomaly Scan Complete',
        message: `Detected ${res.new_anomalies_found} new anomaly findings across recent telemetry.`,
      })
      loadDiagnostics()
    } catch (err) {
      addToast({ type: 'error', title: 'Scan failed', message: err.message })
    } finally {
      setScanning(false)
    }
  }

  if (loading && !data) return <LoadingState label="Running intelligent failure & anomaly analysis..." />

  const clusters = data?.error_clusters || []
  const anomalies = data?.anomalies || []
  const suspicious = data?.suspicious_usage || []

  return (
    <div className="space-y-6">
      <PageHeader
        title="Intelligent Failure Detection & Root-Cause Analysis"
        description="ML anomaly detection for API failures, token spikes, abnormal delays, suspicious usage, and AI root-cause diagnostics."
        actions={
          <button
            type="button"
            onClick={runAnomalyScan}
            disabled={scanning}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-md hover:from-indigo-500 hover:to-violet-500 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
            {scanning ? 'Scanning Telemetry...' : 'Run ML Anomaly Scan'}
          </button>
        }
      />

      {/* Anomaly Findings */}
      <Card
        title={`ML Anomaly & Diagnostic Reports (${anomalies.length})`}
        subtitle="Z-score & Isolation-style statistical checks on latency, token bursts, and error rates"
        action={<BrainCircuit className="h-5 w-5 text-indigo-500" />}
      >
        {anomalies.length === 0 ? (
          <div className="flex flex-col items-center py-8 text-center">
            <CheckCircle2 className="h-8 w-8 text-emerald-500 mb-2" />
            <p className="text-sm font-semibold">No active anomalies detected</p>
          </div>
        ) : (
          <div className="space-y-3">
            {anomalies.map((anom) => (
              <div
                key={anom.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 p-4 text-xs space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldAlert
                      className={`h-4 w-4 ${
                        anom.severity === 'critical' ? 'text-rose-500' : 'text-amber-500'
                      }`}
                    />
                    <span className="text-sm font-bold">{anom.title}</span>
                    <StatusBadge status={anom.severity} />
                    <DataSourceBadge source={anom.data_source} />
                  </div>
                  <span className="text-slate-400">{formatRelativeTime(anom.created_at)}</span>
                </div>

                <p className="text-slate-600 dark:text-slate-300">{anom.summary}</p>

                <div className="grid gap-3 md:grid-cols-2 pt-1">
                  <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3">
                    <p className="font-semibold text-rose-500 mb-1 flex items-center gap-1">
                      <AlertOctagon className="h-3.5 w-3.5" />
                      Root-Cause Diagnosis ({anom.analysis_source})
                    </p>
                    <p className="text-slate-700 dark:text-slate-200">{anom.root_cause}</p>
                  </div>
                  <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
                    <p className="font-semibold text-emerald-500 mb-1 flex items-center gap-1">
                      <Wrench className="h-3.5 w-3.5" />
                      Recommended Mitigation
                    </p>
                    <p className="text-slate-700 dark:text-slate-200">{anom.recommended_fix}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Intelligent Error Classification */}
        <Card title="Intelligent Error Classification" subtitle="Repeated failures grouped by category">
          <div className="space-y-2.5 text-xs">
            {clusters.map((c, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 p-3"
              >
                <div>
                  <p className="font-semibold text-rose-500">{c.error_category}</p>
                  <p className="text-slate-500 mt-0.5 font-mono">{c.sample_message}</p>
                </div>
                <span className="rounded-full bg-rose-500/10 px-2.5 py-1 font-bold text-rose-500">
                  {c.count}x
                </span>
              </div>
            ))}
          </div>
        </Card>

        {/* Suspicious Usage Detection */}
        <Card
          title="Suspicious Usage & Security Guardrails"
          subtitle="Prompt injection patterns, runaway token loops, and rate spikes"
        >
          <div className="space-y-2.5 text-xs">
            {suspicious.length === 0 ? (
              <p className="py-6 text-center text-slate-400">
                No suspicious prompt bursts or injection signatures flagged.
              </p>
            ) : (
              suspicious.map((s, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3"
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span>{s.pattern}</span>
                    <StatusBadge status="warning" />
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">{s.detail}</p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  )
}
