import { useCallback, useEffect, useState } from 'react'
import { Cpu, Layers, TrendingUp, Zap } from 'lucide-react'
import { Bar, Line } from 'react-chartjs-2'
import { apiFetch, formatCompactNumber, formatNumber } from '../lib/api'
import { useTheme } from '../context/ThemeContext'
import { baseChartOptions } from '../components/ChartSetup'
import { Card, KpiCard, LoadingState, PageHeader } from '../components/UI'

export default function TokensPage() {
  const { isDark } = useTheme()
  const [sourceFilter, setSourceFilter] = useState('all')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  const loadTokens = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/v1/analytics/tokens?source=${sourceFilter}`)
      setData(res)
    } finally {
      setLoading(false)
    }
  }, [sourceFilter])

  useEffect(() => {
    setLoading(true)
    loadTokens()
  }, [loadTokens])

  if (loading && !data) return <LoadingState label="Analyzing token consumption..." />

  const summary = data?.summary || {}
  const series = data?.timeseries || []
  const byModel = data?.by_model || []

  const tokenBarData = {
    labels: series.map((p) => p.label),
    datasets: [
      {
        label: 'Input Tokens',
        data: series.map((p) => p.input_tokens),
        backgroundColor: 'rgba(59, 130, 246, 0.8)',
        borderRadius: 6,
      },
      {
        label: 'Output Tokens',
        data: series.map((p) => p.output_tokens),
        backgroundColor: 'rgba(139, 92, 246, 0.8)',
        borderRadius: 6,
      },
    ],
  }

  const ratioLineData = {
    labels: series.map((p) => p.label),
    datasets: [
      {
        label: 'Total Tokens / Window',
        data: series.map((p) => p.total_tokens),
        borderColor: '#6366f1',
        backgroundColor: 'rgba(99, 102, 241, 0.15)',
        fill: true,
        tension: 0.35,
      },
    ],
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Token Analytics"
        description="Input vs output token velocity, prompt efficiency, and per-model consumption."
        sourceFilter={sourceFilter}
        onSourceFilterChange={setSourceFilter}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Total Tokens"
          value={formatCompactNumber(summary.total_tokens)}
          subtitle="Combined prompt + completion"
          icon={Cpu}
          accent="indigo"
        />
        <KpiCard
          title="Input Tokens"
          value={formatCompactNumber(summary.input_tokens)}
          subtitle={`${summary.input_share ?? 0}% of total`}
          icon={Layers}
          accent="blue"
        />
        <KpiCard
          title="Output Tokens"
          value={formatCompactNumber(summary.output_tokens)}
          subtitle={`${summary.output_share ?? 0}% of total`}
          icon={Zap}
          accent="violet"
        />
        <KpiCard
          title="Avg Tokens / Req"
          value={formatNumber(summary.avg_tokens_per_request)}
          subtitle={`Peak single trace: ${formatNumber(summary.max_tokens_single_trace)}`}
          icon={TrendingUp}
          accent="emerald"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Input vs Output Token Breakdown" subtitle="Stacked token consumption over time">
          <div className="h-72">
            <Bar
              data={tokenBarData}
              options={baseChartOptions(isDark, {
                x: { stacked: true },
                y: { stacked: true },
              })}
            />
          </div>
        </Card>

        <Card title="Cumulative Token Velocity" subtitle="Total token volume per window">
          <div className="h-72">
            <Line data={ratioLineData} options={baseChartOptions(isDark)} />
          </div>
        </Card>
      </div>

      <Card title="Token Consumption by Model" subtitle="Average prompt size vs completion length">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="pb-2.5 font-medium">Model</th>
                <th className="pb-2.5 font-medium">Requests</th>
                <th className="pb-2.5 font-medium">Input Tokens</th>
                <th className="pb-2.5 font-medium">Output Tokens</th>
                <th className="pb-2.5 font-medium">Total Tokens</th>
                <th className="pb-2.5 font-medium">Avg / Request</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {byModel.map((row) => (
                <tr key={row.model} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3 font-mono font-semibold">{row.model}</td>
                  <td className="py-2.5 pr-3">{formatNumber(row.requests)}</td>
                  <td className="py-2.5 pr-3">{formatNumber(row.input_tokens)}</td>
                  <td className="py-2.5 pr-3">{formatNumber(row.output_tokens)}</td>
                  <td className="py-2.5 pr-3 font-semibold">{formatNumber(row.total_tokens)}</td>
                  <td className="py-2.5">{formatNumber(row.avg_tokens)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
