import { useCallback, useEffect, useState } from 'react'
import { Copy, KeyRound, Plus, Save, Trash2, User } from 'lucide-react'
import { API_BASE_URL, apiFetch, formatRelativeTime } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { Card, PageHeader } from '../components/UI'

export default function SettingsPage() {
  const { user, updateUserLocal } = useAuth()
  const { addToast } = useToast()

  const [profile, setProfile] = useState({
    full_name: user?.full_name || '',
    organization: user?.organization || '',
  })
  const [savingProfile, setSavingProfile] = useState(false)

  const [apiKeys, setApiKeys] = useState([])
  const [newKeyName, setNewKeyName] = useState('')
  const [justCreatedKey, setJustCreatedKey] = useState(null)

  const loadKeys = useCallback(async () => {
    try {
      const res = await apiFetch('/api/v1/keys')
      setApiKeys(res?.items || [])
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    loadKeys()
  }, [loadKeys])

  const saveProfile = async (e) => {
    e.preventDefault()
    setSavingProfile(true)
    try {
      const updated = await apiFetch('/api/v1/auth/me', {
        method: 'PUT',
        body: JSON.stringify(profile),
      })
      updateUserLocal(updated)
      addToast({ type: 'success', title: 'Profile updated' })
    } catch (err) {
      addToast({ type: 'error', title: 'Update failed', message: err.message })
    } finally {
      setSavingProfile(false)
    }
  }

  const createKey = async (e) => {
    e.preventDefault()
    if (!newKeyName.trim()) return
    try {
      const res = await apiFetch('/api/v1/keys', {
        method: 'POST',
        body: JSON.stringify({ name: newKeyName.trim() }),
      })
      setJustCreatedKey(res.raw_key)
      setNewKeyName('')
      addToast({
        type: 'success',
        title: 'API Ingestion Key Created',
        message: 'Copy your key now — it is only displayed once.',
      })
      loadKeys()
    } catch (err) {
      addToast({ type: 'error', title: 'Could not create key', message: err.message })
    }
  }

  const revokeKey = async (id) => {
    try {
      await apiFetch(`/api/v1/keys/${id}`, { method: 'DELETE' })
      addToast({ type: 'info', title: 'API key revoked' })
      loadKeys()
    } catch (err) {
      addToast({ type: 'error', title: 'Revoke failed', message: err.message })
    }
  }

  const copyText = (text) => {
    navigator.clipboard.writeText(text)
    addToast({ type: 'success', title: 'Copied to clipboard' })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Settings & SDK API Keys"
        description="Manage your profile and generate protected ingestion keys for external LLM applications."
      />

      <div className="grid gap-5 lg:grid-cols-12">
        <Card title="Profile Management" action={<User className="h-4 w-4 text-indigo-500" />} className="lg:col-span-5">
          <form onSubmit={saveProfile} className="space-y-3.5 text-xs">
            <div>
              <label className="block font-semibold text-slate-500 mb-1">Email</label>
              <input
                type="email"
                disabled
                value={user?.email || ''}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 px-3 py-2 text-slate-400"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-500 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={profile.full_name}
                onChange={(e) => setProfile((p) => ({ ...p, full_name: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-500 mb-1">Organization</label>
              <input
                type="text"
                value={profile.organization}
                onChange={(e) => setProfile((p) => ({ ...p, organization: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2.5 font-semibold text-white hover:bg-indigo-500 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {savingProfile ? 'Saving...' : 'Update Profile'}
            </button>
          </form>
        </Card>

        <Card
          title="Ingestion API Keys (OpenTelemetry / Langfuse-Compatible)"
          subtitle="Send real production LLM traces from Python, Node.js, or cURL"
          action={<KeyRound className="h-4 w-4 text-indigo-500" />}
          className="lg:col-span-7"
        >
          <form onSubmit={createKey} className="flex gap-2 text-xs mb-4">
            <input
              type="text"
              required
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              placeholder="e.g. production-chatbot-service"
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-500 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Generate Key
            </button>
          </form>

          {justCreatedKey && (
            <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
              <p className="font-semibold text-emerald-500 mb-1">
                New Secret Key (copy now — shown once):
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 truncate font-mono text-slate-900 dark:text-white">
                  {justCreatedKey}
                </code>
                <button
                  type="button"
                  onClick={() => copyText(justCreatedKey)}
                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-white font-medium"
                >
                  Copy
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2 text-xs mb-5">
            {apiKeys.map((k) => (
              <div
                key={k.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5"
              >
                <div>
                  <p className="font-semibold">{k.name}</p>
                  <p className="font-mono text-[11px] text-slate-400">
                    {k.key_prefix}•••••••• · Created {formatRelativeTime(k.created_at)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => revokeKey(k.id)}
                  className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  title="Revoke API Key"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="rounded-xl bg-slate-950 p-3.5 text-[11px] text-slate-200">
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-semibold text-indigo-400">Quick Ingest Snippet (cURL)</span>
              <button
                type="button"
                onClick={() =>
                  copyText(
                    `curl -X POST ${API_BASE_URL}/api/v1/ingest/trace -H "X-API-Key: YOUR_INGEST_KEY" -H "Content-Type: application/json" -d '{"model":"gpt-4o-mini","prompt_text":"Hello","response_text":"Hi!","input_tokens":12,"output_tokens":8,"latency_ms":340,"status":"success"}'`
                  )
                }
                className="inline-flex items-center gap-1 text-slate-400 hover:text-white"
              >
                <Copy className="h-3 w-3" /> Copy
              </button>
            </div>
            <pre className="overflow-x-auto font-mono">
{`curl -X POST ${API_BASE_URL}/api/v1/ingest/trace \\
  -H "X-API-Key: YOUR_INGEST_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"gpt-4o-mini","prompt_text":"Hello","response_text":"Hi!","input_tokens":12,"output_tokens":8,"latency_ms":340,"status":"success"}'`}
            </pre>
          </div>
        </Card>
      </div>
    </div>
  )
}
