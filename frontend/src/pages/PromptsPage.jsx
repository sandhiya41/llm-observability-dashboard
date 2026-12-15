import { useCallback, useEffect, useState } from 'react'
import { FileCode2, GitCompare, Plus } from 'lucide-react'
import { apiFetch, formatCurrency, formatLatency, formatRelativeTime } from '../lib/api'
import { useToast } from '../context/ToastContext'
import { Card, LoadingState, PageHeader } from '../components/UI'

export default function PromptsPage() {
  const { addToast } = useToast()
  const [prompts, setPrompts] = useState([])
  const [loading, setLoading] = useState(true)
  const [leftId, setLeftId] = useState('')
  const [rightId, setRightId] = useState('')

  const [form, setForm] = useState({
    name: '',
    version: 'v1.0',
    model: 'gpt-4o-mini',
    template: '',
    notes: '',
  })
  const [creating, setCreating] = useState(false)

  const loadPrompts = useCallback(async () => {
    try {
      const res = await apiFetch('/api/v1/prompts')
      const items = res?.items || []
      setPrompts(items)
      if (items.length >= 2 && !leftId && !rightId) {
        setLeftId(String(items[0].id))
        setRightId(String(items[1].id))
      } else if (items.length === 1 && !leftId) {
        setLeftId(String(items[0].id))
      }
    } finally {
      setLoading(false)
    }
  }, [leftId, rightId])

  useEffect(() => {
    loadPrompts()
  }, [loadPrompts])

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!form.name.trim() || !form.template.trim()) return
    setCreating(true)
    try {
      await apiFetch('/api/v1/prompts', {
        method: 'POST',
        body: JSON.stringify(form),
      })
      addToast({ type: 'success', title: 'Prompt version saved' })
      setForm({ name: '', version: 'v1.1', model: 'gpt-4o-mini', template: '', notes: '' })
      loadPrompts()
    } catch (err) {
      addToast({ type: 'error', title: 'Failed to save prompt', message: err.message })
    } finally {
      setCreating(false)
    }
  }

  if (loading) return <LoadingState label="Loading prompt registry & versions..." />

  const leftPrompt = prompts.find((p) => String(p.id) === leftId)
  const rightPrompt = prompts.find((p) => String(p.id) === rightId)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Prompt Management & Version Comparison"
        description="Track prompt templates, compare versions side-by-side, and monitor latency & quality per version."
      />

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Create Prompt Version */}
        <Card title="Register Prompt Version" className="lg:col-span-5">
          <form onSubmit={handleCreate} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-500 mb-1">Prompt Name</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="support-triage"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-500 mb-1">Version</label>
                <input
                  type="text"
                  required
                  value={form.version}
                  onChange={(e) => setForm((f) => ({ ...f, version: e.target.value }))}
                  placeholder="v2.1"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-500 mb-1">Target Model</label>
              <select
                value={form.model}
                onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              >
                <option value="gpt-4o-mini">gpt-4o-mini</option>
                <option value="gpt-4o">gpt-4o</option>
                <option value="claude-3-5-sonnet">claude-3-5-sonnet</option>
                <option value="gemini-2.5-flash">gemini-2.5-flash</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-500 mb-1">System / Prompt Template</label>
              <textarea
                rows={4}
                required
                value={form.template}
                onChange={(e) => setForm((f) => ({ ...f, template: e.target.value }))}
                placeholder="You are a concise, factual assistant. Cite only provided context..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-500 mb-1">Change Notes</label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Tightened JSON schema constraints"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>

            <button
              type="submit"
              disabled={creating}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2.5 font-semibold text-white hover:bg-indigo-500 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {creating ? 'Saving...' : 'Save Prompt Version'}
            </button>
          </form>
        </Card>

        {/* Side-by-Side Version Comparison */}
        <Card
          title="Prompt Version Comparison"
          subtitle="Compare templates, quality scores, latency, and unit cost"
          action={<GitCompare className="h-4 w-4 text-indigo-500" />}
          className="lg:col-span-7"
        >
          <div className="grid gap-3 sm:grid-cols-2 mb-4">
            <select
              value={leftId}
              onChange={(e) => setLeftId(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-medium"
            >
              {prompts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.version})
                </option>
              ))}
            </select>
            <select
              value={rightId}
              onChange={(e) => setRightId(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-medium"
            >
              {prompts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.version})
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {[leftPrompt, rightPrompt].map((p, idx) =>
              p ? (
                <div
                  key={`${p.id}-${idx}`}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      {p.name} · <span className="text-indigo-500">{p.version}</span>
                    </span>
                    <span className="font-mono text-slate-400">{p.model}</span>
                  </div>
                  <pre className="max-h-40 overflow-auto rounded-lg bg-slate-900 p-2.5 text-[11px] text-slate-200 whitespace-pre-wrap">
                    {p.template}
                  </pre>
                  <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] text-slate-500">
                    <div>
                      <span className="block">Latency</span>
                      <strong className="text-slate-900 dark:text-white">
                        {formatLatency(p.avg_latency_ms)}
                      </strong>
                    </div>
                    <div>
                      <span className="block">Quality</span>
                      <strong className="text-emerald-500">{p.avg_quality_score}/100</strong>
                    </div>
                    <div>
                      <span className="block">Avg Cost</span>
                      <strong className="text-slate-900 dark:text-white">
                        {formatCurrency(p.avg_cost_usd)}
                      </strong>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  key={idx}
                  className="flex items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-xs text-slate-400"
                >
                  Select a prompt version
                </div>
              )
            )}
          </div>
        </Card>
      </div>

      <Card title="All Registered Prompt Versions" action={<FileCode2 className="h-4 w-4 text-slate-400" />}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="pb-2.5 font-medium">Name</th>
                <th className="pb-2.5 font-medium">Version</th>
                <th className="pb-2.5 font-medium">Model</th>
                <th className="pb-2.5 font-medium">Runs</th>
                <th className="pb-2.5 font-medium">Quality Est.</th>
                <th className="pb-2.5 font-medium">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {prompts.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 pr-3 font-semibold">{p.name}</td>
                  <td className="py-2.5 pr-3 font-mono text-indigo-500">{p.version}</td>
                  <td className="py-2.5 pr-3 font-mono">{p.model}</td>
                  <td className="py-2.5 pr-3">{p.usage_count}</td>
                  <td className="py-2.5 pr-3">{p.avg_quality_score}/100</td>
                  <td className="py-2.5 text-slate-400">{formatRelativeTime(p.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
