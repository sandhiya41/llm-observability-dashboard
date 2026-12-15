import { Sparkles, Radio, FlaskConical, Loader2 } from 'lucide-react'

export function KpiCard({
  title,
  value,
  subtitle,
  delta,
  deltaPositive = true,
  icon: Icon,
  accent = 'indigo',
  badge,
}) {
  const accentMap = {
    indigo: 'from-indigo-500/15 to-violet-500/10 text-indigo-500 dark:text-indigo-400 border-indigo-500/20',
    blue: 'from-blue-500/15 to-cyan-500/10 text-blue-500 dark:text-blue-400 border-blue-500/20',
    emerald: 'from-emerald-500/15 to-teal-500/10 text-emerald-500 dark:text-emerald-400 border-emerald-500/20',
    amber: 'from-amber-500/15 to-orange-500/10 text-amber-500 dark:text-amber-400 border-amber-500/20',
    rose: 'from-rose-500/15 to-pink-500/10 text-rose-500 dark:text-rose-400 border-rose-500/20',
    violet: 'from-violet-500/15 to-purple-500/10 text-violet-500 dark:text-violet-400 border-violet-500/20',
  }

  return (
    <div className="group relative overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 p-4 sm:p-5 shadow-sm transition-all hover:border-indigo-500/40 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {title}
          </p>
          <p className="mt-2 truncate text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {value}
          </p>
        </div>
        {Icon && (
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-gradient-to-br ${accentMap[accent] || accentMap.indigo}`}
          >
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-slate-500 dark:text-slate-400">{subtitle}</span>
        <div className="flex items-center gap-1.5">
          {badge}
          {delta && (
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 font-medium ${
                deltaPositive
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
              }`}
            >
              {delta}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

export function DataSourceBadge({ source = 'simulated_demo' }) {
  const isSimulated = source === 'simulated_demo'
  const isOpenAI = source === 'openai_live'

  if (isSimulated) {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300"
        title="Simulated demonstration data — clearly separated from real API telemetry"
      >
        <FlaskConical className="h-3 w-3" />
        Simulated Demo
      </span>
    )
  }

  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
      title="Real telemetry captured from API execution or OTel/Langfuse ingestion"
    >
      {isOpenAI ? <Sparkles className="h-3 w-3" /> : <Radio className="h-3 w-3" />}
      {isOpenAI ? 'OpenAI Live' : 'Live Ingest'}
    </span>
  )
}

export function StatusBadge({ status }) {
  const normalized = String(status || '').toLowerCase()
  const styles = {
    success: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    healthy: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    resolved: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    active: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    error: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
    failed: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
    critical: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
    warning: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
    degraded: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
    acknowledged: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
        styles[normalized] ||
        'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20'
      }`}
    >
      {status || 'unknown'}
    </span>
  )
}

export function PageHeader({
  title,
  description,
  actions,
  sourceFilter,
  onSourceFilterChange,
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{description}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {onSourceFilterChange && (
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 text-xs">
            {[
              { id: 'all', label: 'All Telemetry' },
              { id: 'live', label: 'Live Only' },
              { id: 'simulated_demo', label: 'Demo Only' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSourceFilterChange(opt.id)}
                className={`rounded-lg px-2.5 py-1.5 font-medium transition-colors cursor-pointer ${
                  sourceFilter === opt.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
        {actions}
      </div>
    </div>
  )
}

export function Card({ title, subtitle, action, children, className = '' }) {
  return (
    <section
      className={`rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 p-4 sm:p-5 shadow-sm ${className}`}
    >
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            {title && (
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h2>
            )}
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
            )}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function LoadingState({ label = 'Loading telemetry...' }) {
  return (
    <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white/40 dark:bg-slate-900/40 p-8 text-center">
      <Loader2 className="h-7 w-7 animate-spin text-indigo-500" />
      <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
    </div>
  )
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-8 text-center">
      {Icon && (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-500">
          <Icon className="h-6 w-6" />
        </div>
      )}
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
      {description && (
        <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
