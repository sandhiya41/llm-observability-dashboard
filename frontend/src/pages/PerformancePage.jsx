import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Gauge, ShieldCheck, Zap } from 'lucide-react'
import { Bar, Line } from 'react-chartjs-2'
import { apiFetch, formatLatency, formatNumber } from '../lib/api'
import { useTheme } from '../context/ThemeContext'
import { baseChartOptions } from '../components/ChartSetup'
import { Card, KpiCard, LoadingState, PageHeader } from '../components/UI'

export default function PerformancePage() {
  const { isDark } = useTheme()
  const [sourceFilter, setSourceFilter] = useState('all')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  const loadPerf = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/v1/analytics/performance?source=${sourceFilter}`)
      setData(res)
    } finally {
      setLoading(false)
    }
  }, [sourceFilter])

  useEffect(() => {
    setLoading(true)
    loadPerf()
  }, [loadPerf])

  if (loading && !data) return <LoadingState label="Computing latency percentiles & SLA metrics..." />

  const summary = data?.summary || {}
  const series = data?.timeseries || []
  const models = data?.model_performance || []
  const recommendations = data?.recommendations || []

  const latencyChart = {
    labels: series.map((s) => s.label),
    datasets: [
      {
        label: 'p50 Latency (ms)',
        data: series.map((s) => s.p50_ms),
        borderColor: '#3b82f6',
        tension: 0.35,
      },
      {
        label: 'p95 Latency (ms)',
        data: series.map((s) => s.p95_ms),
        borderColor: '#8b5cf6',
        tension: 0.35,
      },
    ],
  }

  const throughputChart = {
    labels: series.map((s) => s.label),
    datasets: [
      {
        label: 'Requests / Window',
        data: series.map((s) => s.requests),
        backgroundColor: 'rgba(16, 185, 129, 0.75)',
        borderRadius: 6,
      },
      {
        label: 'Errors',
        data: series.map((s) => s.errors),
        backgroundColor: 'rgba(244, 63, 94, 0.8)',
        borderRadius: 6,
      },
    ],
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="LLM Performance Analysis"
        description="Latency percentiles, throughput, API availability, error frequency, and automated optimization advice."
        sourceFilter={sourceFilter}
        onSourceFilterChange={setSourceFilter}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="p50 / p95 Latency"
          value={`${formatLatency(summary.p50_latency_ms)} / ${formatLatency(summary.p95_latency_ms)}`}
          subtitle={`p99: ${formatLatency(summary.p99_latency_ms)}`}
          icon={Gauge}
          accent="indigo"
        />
        <KpiCard
          title="API Availability"
          value={`${summary.availability_pct ?? 100}%`}
          subtitle={`${summary.success_rate ?? 0}% request success`}
          icon={ShieldCheck}
          accent="emerald"
        />
        <KpiCard
          title="Throughput"
          value={`${summary.requests_per_minute ?? 0} RPM`}
          subtitle={`${formatNumber(summary.tokens_per_minute)} TPM`}
          icon={Zap}
          accent="blue"
        />
        <KpiCard
          title="Error Frequency"
          value={`${summary.error_rate_pct ?? 0}%`}
          subtitle={`${formatNumber(summary.error_count)} failed calls`}
          accent="rose"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Latency Percentiles (p50 vs p95)" subtitle="End-to-end LLM response times">
          <div className="h-72">
            <Line data={latencyChart} options={baseChartOptions(isDark)} />
          </div>
        </Card>

        <Card title="Throughput & Error Frequency" subtitle="Requests processed vs failures">
          <div className="h-72">
            <Bar data={throughputChart} options={baseChartOptions(isDark)} />
          </div>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <Card title="Model Response Comparison" className="lg:col-span-7">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="pb-2.5 font-medium">Model</th>
                  <th className="pb-2.5 font-medium">Avg Latency</th>
                  <th className="pb-2.5 font-medium">p95 Latency</th>
                  <th className="pb-2.5 font-medium">Success Rate</th>
                  <th className="pb-2.5 font-medium">Tokens / Sec</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {models.map((m) => (
                  <tr key={m.model}>
                    <td className="py-2.5 pr-3 font-mono font-semibold">{m.model}</td>
                    <td className="py-2.5 pr-3">{formatLatency(m.avg_latency_ms)}</td>
                    <td className="py-2.5 pr-3">{formatLatency(m.p95_latency_ms)}</td>
                    <td className="py-2.5 pr-3 text-emerald-500 font-semibold">{m.success_rate}%</td>
                    <td className="py-2.5">{m.tokens_per_sec} tok/s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="Automated Performance Recommendations" className="lg:col-span-5">
          <div className="space-y-3">
            {recommendations.map((rec, i) => (
              <div
                key={i}
                className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 text-xs"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
                <div>
                  <p className="font-semibold">{rec.title}</p>
                  <p className="mt-1 text-slate-500 dark:text-slate-400">{rec.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
