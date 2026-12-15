import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Coins,
  Cpu,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react'
import { Doughnut, Line } from 'react-chartjs-2'
import {
  apiFetch,
  formatCompactNumber,
  formatCurrency,
  formatLatency,
  formatNumber,
  formatRelativeTime,
} from '../lib/api'
import { useTheme } from '../context/ThemeContext'
import { baseChartOptions } from '../components/ChartSetup'
import {
  Card,
  DataSourceBadge,
  KpiCard,
  LoadingState,
  PageHeader,
  StatusBadge,
} from '../components/UI'

export default function DashboardPage() {
  const { isDark } = useTheme()
  const [sourceFilter, setSourceFilter] = useState('all')
  const [overview, setOverview] = useState(null)
  const [loading, setLoading] = useState(true)

  const loadOverview = useCallback(async () => {
    try {
      const data = await apiFetch(`/api/v1/analytics/overview?source=${sourceFilter}`)
      setOverview(data)
    } catch {
      // Handled gracefully
    } finally {
      setLoading(false)
    }
  }, [sourceFilter])

  useEffect(() => {
    setLoading(true)
    loadOverview()
  }, [loadOverview])

  useEffect(() => {
    const onLiveEvent = () => loadOverview()
    window.addEventListener('aetherpulse:telemetry', onLiveEvent)
    return () => window.removeEventListener('aetherpulse:telemetry', onLiveEvent)
  }, [loadOverview])

  if (loading && !overview) {
    return <LoadingState label="Loading global LLM telemetry overview..." />
  }

  const kpis = overview?.kpis || {}
  const series = overview?.timeseries || []
  const models = overview?.model_breakdown || []
  const recentTraces = overview?.recent_traces || []
  const activeAlerts = overview?.active_alerts || []

  const trafficChart = {
    labels: series.map((s) => s.label),
    datasets: [
      {
        label: 'Successful Requests',
        data: series.map((s) => s.success_count),
        borderColor: '#6366f1',
        backgroundColor: 'rgba(99, 102, 241, 0.16)',
        fill: true,
        tension: 0.35,
      },
      {
        label: 'Failed Requests',
        data: series.map((s) => s.failed_count),
        borderColor: '#f43f5e',
        backgroundColor: 'rgba(244, 63, 94, 0.14)',
        fill: true,
        tension: 0.35,
      },
    ],
  }

  const modelDoughnut = {
    labels: models.map((m) => m.model),
    datasets: [
      {
        data: models.map((m) => m.requests),
        backgroundColor: ['#6366f1', '#3b82f6', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b'],
        borderWidth: 0,
      },
    ],
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Observability Overview"
        description="Unified telemetry across live LLM requests, token spend, latency, and AI anomaly detection."
        sourceFilter={sourceFilter}
        onSourceFilterChange={setSourceFilter}
        actions={
          <button
            type="button"
            onClick={loadOverview}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        }
      />

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Total AI Requests"
          value={formatNumber(kpis.total_requests)}
          subtitle={`${formatNumber(kpis.successful_requests)} ok · ${formatNumber(kpis.failed_requests)} failed`}
          delta={`${kpis.success_rate ?? 0}% success`}
          deltaPositive={(kpis.success_rate ?? 0) >= 95}
          icon={Activity}
          accent="indigo"
        />
        <KpiCard
          title="Total Token Usage"
          value={formatCompactNumber(kpis.total_tokens)}
          subtitle={`${formatCompactNumber(kpis.input_tokens)} in · ${formatCompactNumber(kpis.output_tokens)} out`}
          icon={Cpu}
          accent="blue"
        />
        <KpiCard
          title="Avg Response Time"
          value={formatLatency(kpis.avg_latency_ms)}
          subtitle={`p95 ${formatLatency(kpis.p95_latency_ms)}`}
          icon={Clock}
          accent="violet"
        />
        <KpiCard
          title="Estimated AI Cost"
          value={formatCurrency(kpis.total_cost_usd)}
          subtitle={`${kpis.active_alerts_count ?? 0} active alerts`}
          delta={kpis.anomalies_count > 0 ? `${kpis.anomalies_count} anomalies` : 'Nominal'}
          deltaPositive={(kpis.anomalies_count ?? 0) === 0}
          icon={Coins}
          accent="emerald"
        />
      </div>

      {/* Charts Row */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Card
          title="Request Volume & Failure Trend"
          subtitle="Hourly/windowed distribution of successful vs failed LLM calls"
          className="lg:col-span-8"
        >
          <div className="h-72">
            <Line data={trafficChart} options={baseChartOptions(isDark)} />
          </div>
        </Card>

        <Card
          title="Traffic by Model"
          subtitle="Request share across active LLM providers"
          className="lg:col-span-4"
        >
          <div className="h-56">
            {models.length > 0 ? (
              <Doughnut
                data={modelDoughnut}
                options={baseChartOptions(isDark, { noScales: true })}
              />
            ) : (
              <p className="py-16 text-center text-xs text-slate-400">No model traffic yet</p>
            )}
          </div>
          <div className="mt-4 space-y-2">
            {models.slice(0, 4).map((m) => (
              <div key={m.model} className="flex items-center justify-between text-xs">
                <span className="font-mono font-medium truncate">{m.model}</span>
                <span className="text-slate-500 dark:text-slate-400">
                  {formatNumber(m.requests)} reqs · {formatCurrency(m.cost_usd)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Bottom Row: Recent Traces + Active Alerts */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Card
          title="Recent LLM Executions"
          subtitle="Click any trace in Trace Explorer for span-level debugging"
          action={
            <Link
              to="/app/traces"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-500 hover:text-indigo-400"
            >
              Trace Explorer <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          }
          className="lg:col-span-8"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="pb-2.5 font-medium">Model</th>
                  <th className="pb-2.5 font-medium">Source</th>
                  <th className="pb-2.5 font-medium">Status</th>
                  <th className="pb-2.5 font-medium">Tokens</th>
                  <th className="pb-2.5 font-medium">Latency</th>
                  <th className="pb-2.5 font-medium">Cost</th>
                  <th className="pb-2.5 font-medium">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {recentTraces.map((trace) => (
                  <tr key={trace.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3 font-mono font-medium">{trace.model}</td>
                    <td className="py-2.5 pr-3">
                      <DataSourceBadge source={trace.data_source} />
                    </td>
                    <td className="py-2.5 pr-3">
                      <StatusBadge status={trace.status} />
                    </td>
                    <td className="py-2.5 pr-3">{formatNumber(trace.total_tokens)}</td>
                    <td className="py-2.5 pr-3">{formatLatency(trace.latency_ms)}</td>
                    <td className="py-2.5 pr-3">{formatCurrency(trace.cost_usd)}</td>
                    <td className="py-2.5 text-slate-400">
                      {formatRelativeTime(trace.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card
          title="Intelligent Alerts"
          subtitle="Threshold & anomaly notifications"
          action={
            <Link
              to="/app/alerts"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-500 hover:text-indigo-400"
            >
              Manage <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          }
          className="lg:col-span-4"
        >
          {activeAlerts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <CheckCircle2 className="h-8 w-8 text-emerald-500 mb-2" />
              <p className="text-sm font-semibold">All Systems Healthy</p>
              <p className="text-xs text-slate-500 mt-1">
                No active error, cost, or latency threshold violations.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {activeAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {alert.severity === 'critical' ? (
                        <ShieldAlert className="h-4 w-4 text-rose-500 shrink-0" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                      )}
                      <span className="text-xs font-semibold">{alert.title}</span>
                    </div>
                    <StatusBadge status={alert.severity} />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                    {alert.message}
                  </p>
                  <span className="mt-1.5 block text-[11px] text-slate-400">
                    {formatRelativeTime(alert.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
