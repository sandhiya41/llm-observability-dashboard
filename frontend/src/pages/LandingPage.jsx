import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Coins,
  Cpu,
  Globe2,
  Lock,
  Moon,
  ShieldAlert,
  Sparkles,
  Sun,
  Waypoints,
  Zap,
  Smartphone,
} from 'lucide-react'
import { Line } from 'react-chartjs-2'
import { useTheme } from '../context/ThemeContext'
import { useAuth } from '../context/AuthContext'
import { apiFetch, formatCompactNumber, formatCurrency, formatLatency } from '../lib/api'
import ShareWebsiteButton from '../components/ShareWebsiteButton'
import { DataSourceBadge } from '../components/UI'
import { baseChartOptions } from '../components/ChartSetup'

export default function LandingPage() {
  const { isDark, toggleTheme } = useTheme()
  const { isAuthenticated } = useAuth()
  const [publicOverview, setPublicOverview] = useState(null)
  const [backendStatus, setBackendStatus] = useState('checking')

  useEffect(() => {
    apiFetch('/api/v1/health', { skipAuthReset: true })
      .then((res) => {
        setBackendStatus(res?.status === 'ok' ? 'online' : 'degraded')
      })
      .catch(() => setBackendStatus('offline'))

    apiFetch('/api/v1/public/overview', { skipAuthReset: true })
      .then((res) => setPublicOverview(res))
      .catch(() => {})
  }, [])

  const chartData = {
    labels: publicOverview?.timeseries?.map((p) => p.label) || [
      '00:00',
      '04:00',
      '08:00',
      '12:00',
      '16:00',
      '20:00',
    ],
    datasets: [
      {
        label: 'Requests / Window',
        data: publicOverview?.timeseries?.map((p) => p.requests) || [42, 38, 95, 164, 148, 120],
        borderColor: '#6366f1',
        backgroundColor: 'rgba(99, 102, 241, 0.16)',
        fill: true,
        tension: 0.4,
      },
      {
        label: 'Avg Latency (ms)',
        data: publicOverview?.timeseries?.map((p) => p.avg_latency_ms) || [
          410, 390, 520, 610, 480, 440,
        ],
        borderColor: '#8b5cf6',
        backgroundColor: 'rgba(139, 92, 246, 0.08)',
        fill: false,
        tension: 0.4,
      },
    ],
  }

  const features = [
    {
      icon: Activity,
      title: 'Real-Time LLM Telemetry',
      desc: 'Stream request counts, input/output tokens, latency percentiles, and model health over WebSockets.',
    },
    {
      icon: Coins,
      title: 'AI Cost & Spend Forecasting',
      desc: 'Track daily, weekly, and monthly API expenditure by model with spike alerts and predictive forecasting.',
    },
    {
      icon: Waypoints,
      title: 'OpenTelemetry & Langfuse Tracing',
      desc: 'Inspect multi-step LLM execution spans, prompt versions, model responses, and failed pipeline stages.',
    },
    {
      icon: ShieldAlert,
      title: 'Intelligent Failure Detection',
      desc: 'Python ML anomaly detection spots token surges, abnormal delays, and repeated errors with root-cause diagnostics.',
    },
    {
      icon: Sparkles,
      title: 'Response Quality & Hallucination Risk',
      desc: 'Separate automated heuristic/AI quality estimates from verified human factual checks with side-by-side diffs.',
    },
    {
      icon: Globe2,
      title: 'Global HTTPS & Mobile PWA',
      desc: 'Responsive across 4G/5G smartphones and desktops, installable as a PWA, and shareable with one click.',
    },
  ]

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6">
          <Link to="/" className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-blue-600 to-violet-600 text-white shadow-md shadow-indigo-500/25">
              <Activity className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <span className="block truncate text-sm sm:text-base font-bold tracking-tight">
                AetherPulse
              </span>
              <span className="hidden sm:block text-[10px] font-medium uppercase tracking-wider text-indigo-500">
                Global LLM Observability
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <div className="hidden md:inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-800 px-3 py-1 text-xs">
              <span
                className={`h-2 w-2 rounded-full ${
                  backendStatus === 'online'
                    ? 'bg-emerald-500'
                    : backendStatus === 'checking'
                      ? 'bg-amber-500'
                      : 'bg-rose-500'
                }`}
              />
              <span className="text-slate-600 dark:text-slate-300">
                API {backendStatus === 'online' ? 'Operational' : backendStatus}
              </span>
            </div>

            <ShareWebsiteButton variant="secondary" compact />

            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl border border-slate-200 dark:border-slate-800 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Toggle color theme"
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>

            {isAuthenticated ? (
              <Link
                to="/app/dashboard"
                className="inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 hover:from-indigo-500 hover:to-violet-500"
              >
                <span className="sm:hidden">Dashboard</span>
                <span className="hidden sm:inline">Open Dashboard</span>
                <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="whitespace-nowrap rounded-xl px-2 sm:px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Log in
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 hover:from-indigo-500 hover:to-violet-500"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200/70 dark:border-slate-800/70">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-500/15 via-transparent to-transparent" />
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-1 text-xs font-semibold text-indigo-600 dark:text-indigo-300">
                <Zap className="h-3.5 w-3.5" />
                OpenTelemetry + Langfuse-Compatible AI Monitoring
              </div>

              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
                Monitor Every Prompt, Token, Cost &amp;{' '}
                <span className="bg-gradient-to-r from-indigo-500 via-blue-500 to-violet-500 bg-clip-text text-transparent">
                  AI Failure Globally
                </span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-xl">
                AetherPulse gives AI teams a 24/7 cloud observability control plane — tracking live
                LLM latency, token spend, hallucination risk, and ML-powered root-cause analysis from
                any smartphone or desktop.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to={isAuthenticated ? '/app/dashboard' : '/register'}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3 text-sm font-semibold text-white shadow-xl shadow-indigo-500/25 hover:from-indigo-500 hover:to-violet-500"
                >
                  {isAuthenticated ? 'Go to Dashboard' : 'Create Free Workspace'}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Sign In / Explore Demo
                </Link>
                <ShareWebsiteButton variant="secondary" />
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  No localhost dependency
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Smartphone className="h-4 w-4 text-indigo-500" />
                  Installable Mobile PWA
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-4 w-4 text-violet-500" />
                  JWT + RBAC + Rate Limiting
                </span>
              </div>
            </div>

            {/* Public Live / Demo Preview Card */}
            <div className="lg:col-span-6">
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/90 p-5 sm:p-6 shadow-2xl">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Public Telemetry Preview
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Live platform preview fetched from FastAPI backend
                    </p>
                  </div>
                  <DataSourceBadge source={publicOverview?.source || 'simulated_demo'} />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Requests</p>
                    <p className="mt-1 text-lg font-bold">
                      {formatCompactNumber(publicOverview?.total_requests ?? 607)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Success Rate</p>
                    <p className="mt-1 text-lg font-bold text-emerald-500">
                      {publicOverview?.success_rate ?? 98.4}%
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Avg Latency</p>
                    <p className="mt-1 text-lg font-bold">
                      {formatLatency(publicOverview?.avg_latency_ms ?? 475)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Est. Spend</p>
                    <p className="mt-1 text-lg font-bold text-indigo-500">
                      {formatCurrency(publicOverview?.total_cost_usd ?? 4.82)}
                    </p>
                  </div>
                </div>

                <div className="h-52">
                  <Line data={chartData} options={baseChartOptions(isDark)} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="mb-10 max-w-2xl">
          <span className="text-xs font-semibold uppercase tracking-widest text-indigo-500">
            15-Module Observability Suite
          </span>
          <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight">
            Built for Production AI Engineers &amp; Global Teams
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Every metric clearly separates live OpenAI/SDK telemetry from simulated demonstration
            workloads so you always know what is real.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feat) => {
            const Icon = feat.icon
            return (
              <div
                key={feat.title}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 shadow-sm hover:border-indigo-500/40 transition-all"
              >
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-500">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-base font-semibold">{feat.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">{feat.desc}</p>
              </div>
            )
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/40 py-8">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-4 px-4 sm:px-6 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-indigo-500" />
            <span>AetherPulse Global LLM Observability Platform</span>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/login" className="hover:text-indigo-500">
              Sign In
            </Link>
            <Link to="/register" className="hover:text-indigo-500">
              Register
            </Link>
            <ShareWebsiteButton variant="secondary" compact />
          </div>
        </div>
      </footer>
    </div>
  )
}
