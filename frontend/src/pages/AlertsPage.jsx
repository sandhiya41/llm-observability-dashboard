import { useCallback, useEffect, useState } from 'react'
import { Bell, CheckCircle2, Mail, Save, Send } from 'lucide-react'
import { apiFetch, formatRelativeTime } from '../lib/api'
import { useToast } from '../context/ToastContext'
import { Card, LoadingState, PageHeader, StatusBadge } from '../components/UI'

export default function AlertsPage() {
  const { addToast } = useToast()
  const [alerts, setAlerts] = useState([])
  const [rules, setRules] = useState({
    error_rate_threshold_pct: 5,
    latency_threshold_ms: 2500,
    daily_cost_threshold_usd: 25,
    token_spike_threshold: 12000,
    email_notifications_enabled: false,
    notification_email: '',
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const loadAlerts = useCallback(async () => {
    try {
      const [alertsRes, rulesRes] = await Promise.all([
        apiFetch('/api/v1/alerts?limit=50'),
        apiFetch('/api/v1/alerts/rules'),
      ])
      setAlerts(alertsRes?.items || [])
      if (rulesRes) setRules(rulesRes)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAlerts()
  }, [loadAlerts])

  const saveRules = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      await apiFetch('/api/v1/alerts/rules', {
        method: 'PUT',
        body: JSON.stringify(rules),
      })
      addToast({ type: 'success', title: 'Alert thresholds saved' })
    } catch (err) {
      addToast({ type: 'error', title: 'Failed to update rules', message: err.message })
    } finally {
      setSaving(false)
    }
  }

  const updateAlertStatus = async (alertId, status) => {
    try {
      await apiFetch(`/api/v1/alerts/${alertId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      loadAlerts()
    } catch (err) {
      addToast({ type: 'error', title: 'Update failed', message: err.message })
    }
  }

  const sendTestAlert = async () => {
    try {
      const res = await apiFetch('/api/v1/alerts/test-email', { method: 'POST' })
      addToast({
        type: res.delivered ? 'success' : 'info',
        title: res.delivered ? 'Test email sent' : 'In-dashboard test alert created',
        message: res.message,
      })
      loadAlerts()
    } catch (err) {
      addToast({ type: 'error', title: 'Test failed', message: err.message })
    }
  }

  if (loading) return <LoadingState label="Loading alert thresholds & notifications..." />

  return (
    <div className="space-y-6">
      <PageHeader
        title="Alerts & Notification Center"
        description="Configure failure, latency, cost, token spike, and health thresholds with email and in-dashboard alerts."
        actions={
          <button
            type="button"
            onClick={sendTestAlert}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5 text-indigo-500" />
            Trigger Test Alert
          </button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Threshold Configuration */}
        <Card title="Alert Threshold Configuration" className="lg:col-span-5">
          <form onSubmit={saveRules} className="space-y-3.5 text-xs">
            <div>
              <label className="block font-semibold text-slate-500 mb-1">
                API Failure Rate Threshold (%)
              </label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="100"
                value={rules.error_rate_threshold_pct}
                onChange={(e) =>
                  setRules((r) => ({ ...r, error_rate_threshold_pct: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-500 mb-1">
                High Latency Alert Threshold (ms)
              </label>
              <input
                type="number"
                step="100"
                min="100"
                value={rules.latency_threshold_ms}
                onChange={(e) =>
                  setRules((r) => ({ ...r, latency_threshold_ms: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-500 mb-1">
                Daily Cost Alert Threshold (USD)
              </label>
              <input
                type="number"
                step="1"
                min="1"
                value={rules.daily_cost_threshold_usd}
                onChange={(e) =>
                  setRules((r) => ({ ...r, daily_cost_threshold_usd: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-500 mb-1">
                Single-Request Token Spike Threshold
              </label>
              <input
                type="number"
                step="500"
                min="500"
                value={rules.token_spike_threshold}
                onChange={(e) =>
                  setRules((r) => ({ ...r, token_spike_threshold: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2.5">
              <label className="flex items-center gap-2 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={rules.email_notifications_enabled}
                  onChange={(e) =>
                    setRules((r) => ({ ...r, email_notifications_enabled: e.target.checked }))
                  }
                  className="rounded border-slate-300 text-indigo-600"
                />
                <Mail className="h-4 w-4 text-indigo-500" />
                Enable Email Notifications (requires SMTP env vars)
              </label>

              <input
                type="email"
                value={rules.notification_email || ''}
                onChange={(e) => setRules((r) => ({ ...r, notification_email: e.target.value }))}
                placeholder="oncall-ai@company.com"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2.5 font-semibold text-white hover:bg-indigo-500 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Alert Rules'}
            </button>
          </form>
        </Card>

        {/* Alert History */}
        <Card
          title={`Notification Feed (${alerts.length})`}
          action={<Bell className="h-4 w-4 text-indigo-500" />}
          className="lg:col-span-7"
        >
          <div className="space-y-3 text-xs">
            {alerts.length === 0 ? (
              <div className="py-12 text-center text-slate-400">No alerts recorded yet.</div>
            ) : (
              alerts.map((alert) => (
                <div
                  key={alert.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{alert.title}</span>
                      <StatusBadge status={alert.severity} />
                      <StatusBadge status={alert.status} />
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{alert.message}</p>
                    <p className="text-[11px] text-slate-400">
                      Category: {alert.category} · {formatRelativeTime(alert.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {alert.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={() => updateAlertStatus(alert.id, 'resolved')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 font-medium text-emerald-500 hover:bg-emerald-500/25 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Resolve
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  )
}
