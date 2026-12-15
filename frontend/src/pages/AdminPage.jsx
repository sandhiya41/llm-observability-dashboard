import { useCallback, useEffect, useState } from 'react'
import { Database, Server, ShieldCheck, Users } from 'lucide-react'
import { apiFetch, formatNumber, formatRelativeTime } from '../lib/api'
import { useToast } from '../context/ToastContext'
import { Card, KpiCard, LoadingState, PageHeader, StatusBadge } from '../components/UI'

export default function AdminPage() {
  const { addToast } = useToast()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  const loadAdmin = useCallback(async () => {
    try {
      const res = await apiFetch('/api/v1/admin/overview')
      setData(res)
    } catch (err) {
      addToast({ type: 'error', title: 'Admin access required', message: err.message })
    } finally {
      setLoading(false)
    }
  }, [addToast])

  useEffect(() => {
    loadAdmin()
  }, [loadAdmin])

  const toggleRole = async (userId, currentRole) => {
    const nextRole = currentRole === 'admin' ? 'member' : 'admin'
    try {
      await apiFetch(`/api/v1/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      })
      addToast({ type: 'success', title: `Updated user role to ${nextRole}` })
      loadAdmin()
    } catch (err) {
      addToast({ type: 'error', title: 'Update failed', message: err.message })
    }
  }

  if (loading) return <LoadingState label="Loading admin control plane..." />

  const sys = data?.system || {}
  const users = data?.users || []

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Control Panel"
        description="Role-based user management, database diagnostics, and global service health."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard title="Registered Users" value={formatNumber(users.length)} icon={Users} accent="indigo" />
        <KpiCard
          title="Database Engine"
          value={sys.database_dialect || 'PostgreSQL'}
          subtitle={sys.database_status || 'connected'}
          icon={Database}
          accent="emerald"
        />
        <KpiCard
          title="OpenAI Integration"
          value={sys.openai_configured ? 'Configured' : 'Standby'}
          subtitle={sys.openai_configured ? 'Live calls ready' : 'Set OPENAI_API_KEY'}
          icon={Server}
          accent="blue"
        />
        <KpiCard
          title="Security Posture"
          value="JWT + RBAC"
          subtitle={`Rate limit: ${sys.rate_limit || '120/min'}`}
          icon={ShieldCheck}
          accent="violet"
        />
      </div>

      <Card title="User Accounts & Role Management" subtitle="Promote or demote admin privileges">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="pb-2.5 font-medium">Name</th>
                <th className="pb-2.5 font-medium">Email</th>
                <th className="pb-2.5 font-medium">Organization</th>
                <th className="pb-2.5 font-medium">Role</th>
                <th className="pb-2.5 font-medium">Status</th>
                <th className="pb-2.5 font-medium">Joined</th>
                <th className="pb-2.5 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 pr-3 font-semibold">{u.full_name}</td>
                  <td className="py-2.5 pr-3 font-mono">{u.email}</td>
                  <td className="py-2.5 pr-3">{u.organization}</td>
                  <td className="py-2.5 pr-3 capitalize font-semibold text-indigo-500">{u.role}</td>
                  <td className="py-2.5 pr-3">
                    <StatusBadge status={u.is_active ? 'active' : 'error'} />
                  </td>
                  <td className="py-2.5 pr-3 text-slate-400">{formatRelativeTime(u.created_at)}</td>
                  <td className="py-2.5">
                    <button
                      type="button"
                      onClick={() => toggleRole(u.id, u.role)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Make {u.role === 'admin' ? 'Member' : 'Admin'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
