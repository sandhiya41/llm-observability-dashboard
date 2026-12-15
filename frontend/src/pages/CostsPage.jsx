import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Coins, Lightbulb, TrendingUp } from 'lucide-react'
import { Bar, Line } from 'react-chartjs-2'
import { apiFetch, formatCurrency } from '../lib/api'
import { useTheme } from '../context/ThemeContext'
import { baseChartOptions } from '../components/ChartSetup'
import { Card, KpiCard, LoadingState, PageHeader, StatusBadge } from '../components/UI'

export default function CostsPage() {
  const { isDark } = useTheme()
  const [sourceFilter, setSourceFilter] = useState('all')
  const [granularity, setGranularity] = useState('daily')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  const loadCosts = useCallback(async () => {
    try {
      const res = await apiFetch(
        `/api/v1/analytics/costs?source=${sourceFilter}&granularity=${granularity}`
      )
      setData(res)
    } finally {
      setLoading(false)
    }
  }, [sourceFilter, granularity])

  useEffect(() => {
    setLoading(true)
    loadCosts()
  }, [loadCosts])

  if (loading && !data) return <LoadingState label="Calculating API expenditure & forecasts..." />

  const summary = data?.summary || {}
  const spendSeries = data?.spend_series || []
  const modelComparison = data?.model_comparison || []
  const forecast = data?.forecast_series || []
  const recommendations = data?.recommendations || []
  const spikes = data?.cost_spikes || []

  const spendChart = {
    labels: spendSeries.map((s) => s.label),
    datasets: [
      {
        label: 'API Spend (USD)',
        data: spendSeries.map((s) => s.cost_usd),
        backgroundColor: 'rgba(99, 102, 241, 0.8)',
        borderRadius: 6,
      },
    ],
  }

  const forecastChart = {
    labels: forecast.map((f) => f.label),
    datasets: [
      {
        label: 'Actual / Historical (USD)',
        data: forecast.map((f) => f.actual_usd),
        borderColor: '#3b82f6',
        backgroundColor: 'rgba(59, 130, 246, 0.12)',
        fill: true,
        tension: 0.3,
      },
      {
        label: 'Predicted Spend (Linear Trend)',
        data: forecast.map((f) => f.predicted_usd),
        borderColor: '#8b5cf6',
        borderDash: [6, 5],
        fill: false,
        tension: 0.3,
      },
    ],
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Cost Analytics & Forecasting"
        description="Daily, weekly, and monthly API expenditure, model cost comparison, spike detection, and predictive analytics."
        sourceFilter={sourceFilter}
        onSourceFilterChange={setSourceFilter}
        actions={
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 text-xs">
            {['daily', 'weekly', 'monthly'].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGranularity(g)}
                className={`rounded-lg px-2.5 py-1.5 font-medium capitalize cursor-pointer ${
                  granularity === g
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Daily Spend"
          value={formatCurrency(summary.daily_cost_usd)}
          subtitle="Last 24 hours"
          icon={Coins}
          accent="indigo"
        />
        <KpiCard
          title="Weekly Spend"
          value={formatCurrency(summary.weekly_cost_usd)}
          subtitle="Last 7 days"
          icon={Coins}
          accent="blue"
        />
        <KpiCard
          title="Monthly Spend"
          value={formatCurrency(summary.monthly_cost_usd)}
          subtitle="Last 30 days"
          icon={Coins}
          accent="violet"
        />
        <KpiCard
          title="Projected 30d Run-Rate"
          value={formatCurrency(summary.projected_monthly_usd)}
          subtitle="Regression forecast"
          icon={TrendingUp}
          accent="emerald"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title={`API Expenditure (${granularity})`} subtitle="Calculated from model token pricing">
          <div className="h-72">
            <Bar data={spendChart} options={baseChartOptions(isDark)} />
          </div>
        </Card>

        <Card
          title="Predictive Cost Analytics"
          subtitle="Statistical trend projection for next 7 periods"
        >
          <div className="h-72">
            <Line data={forecastChart} options={baseChartOptions(isDark)} />
          </div>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <Card
          title="Model Cost Comparison"
          subtitle="Cost per 1K tokens and total spend share"
          className="lg:col-span-6"
        >
          <div className="space-y-3">
            {modelComparison.map((m) => (
              <div key={m.model} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold">{m.model}</span>
                  <span className="text-slate-500">
                    {formatCurrency(m.cost_usd)} ({m.share_pct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500"
                    style={{ width: `${Math.min(100, Math.max(4, m.share_pct))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card
          title="Cost Spikes & Optimization Recommendations"
          subtitle="Automated savings opportunities and anomaly flags"
          className="lg:col-span-6"
        >
          <div className="space-y-3">
            {spikes.map((spike, idx) => (
              <div
                key={`spike-${idx}`}
                className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Unexpected Cost Spike: {spike.model}</span>
                    <StatusBadge status="warning" />
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">{spike.description}</p>
                </div>
              </div>
            ))}

            {recommendations.map((rec, idx) => (
              <div
                key={`rec-${idx}`}
                className="flex items-start gap-2.5 rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-3 text-xs"
              >
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">{rec.title}</p>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">{rec.detail}</p>
                  {rec.estimated_savings && (
                    <span className="mt-1 inline-block font-semibold text-emerald-500">
                      Est. savings: {rec.estimated_savings}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
