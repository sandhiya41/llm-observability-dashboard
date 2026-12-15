import { useEffect, useState } from 'react'
import { NavLink, Outlet, Link, useNavigate, useLocation } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  Bell,
  Coins,
  Cpu,
  FileCode2,
  Gauge,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Waypoints,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { useToast } from '../context/ToastContext'
import { apiFetch, formatRelativeTime } from '../lib/api'
import { useTelemetrySocket } from '../hooks/useTelemetrySocket'
import ShareWebsiteButton from './ShareWebsiteButton'

const NAV_ITEMS = [
  { to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/app/monitoring', label: 'LLM Monitoring', icon: Activity },
  { to: '/app/tokens', label: 'Token Analytics', icon: Cpu },
  { to: '/app/costs', label: 'Cost Analytics', icon: Coins },
  { to: '/app/performance', label: 'Performance', icon: Gauge },
  { to: '/app/traces', label: 'Trace Explorer', icon: Waypoints },
  { to: '/app/prompts', label: 'Prompts', icon: FileCode2 },
  { to: '/app/evaluations', label: 'AI Evaluation', icon: Sparkles },
  { to: '/app/errors', label: 'Error Analysis', icon: ShieldAlert },
  { to: '/app/alerts', label: 'Alerts', icon: Bell },
  { to: '/app/settings', label: 'Settings', icon: Settings },
  { to: '/app/admin', label: 'Admin Panel', icon: ShieldCheck, adminOnly: true },
]

export default function DashboardLayout() {
  const { user, logout, isAdmin } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const { addToast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [recentAlerts, setRecentAlerts] = useState([])
  const [quickJump, setQuickJump] = useState('')

  const { status: wsStatus } = useTelemetrySocket({
    onEvent: (event) => {
      if (event?.type === 'alert_triggered' && event.alert) {
        setRecentAlerts((prev) => [event.alert, ...prev].slice(0, 8))
        addToast({
          type: event.alert.severity === 'critical' ? 'error' : 'warning',
          title: event.alert.title || 'Observability Alert',
          message: event.alert.message,
        })
      }
      window.dispatchEvent(new CustomEvent('aetherpulse:telemetry', { detail: event }))
    },
  })

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  useEffect(() => {
    apiFetch('/api/v1/alerts?limit=6')
      .then((res) => setRecentAlerts(res?.items || []))
      .catch(() => {})
  }, [])

  const unreadCount = recentAlerts.filter((a) => a.status === 'active').length

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin)

  const handleQuickJump = (e) => {
    e.preventDefault()
    const q = quickJump.trim().toLowerCase()
    if (!q) return
    const match = visibleNav.find((n) => n.label.toLowerCase().includes(q))
    if (match) {
      navigate(match.to)
      setQuickJump('')
    } else {
      navigate(`/app/traces?search=${encodeURIComponent(quickJump.trim())}`)
      setQuickJump('')
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-slate-200 dark:border-slate-800/90 bg-white dark:bg-slate-900/95 transition-all duration-200 lg:static ${
          mobileOpen ? 'translate-x-0 w-64' : '-translate-x-full lg:translate-x-0'
        } ${collapsed ? 'lg:w-20' : 'lg:w-64'}`}
      >
        {/* Brand */}
        <div className="flex h-16 items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4">
          <Link to="/" className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-blue-600 to-violet-600 text-white shadow-md shadow-indigo-500/25">
              <Activity className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="truncate">
                <span className="block text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                  AetherPulse
                </span>
                <span className="block text-[10px] font-medium uppercase tracking-wider text-indigo-500">
                  LLM Observability
                </span>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/20'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                  } ${collapsed ? 'justify-center px-2' : ''}`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
                {!collapsed && item.to === '/app/alerts' && unreadCount > 0 && (
                  <span className="ml-auto rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            )
          })}
        </nav>

        {/* User Footer */}
        <div className="border-t border-slate-200 dark:border-slate-800 p-3">
          <div
            className={`flex items-center gap-2.5 rounded-xl bg-slate-100/80 dark:bg-slate-800/60 p-2.5 ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white">
              {(user?.full_name || user?.email || 'U').slice(0, 2).toUpperCase()}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                  {user?.full_name || 'Engineer'}
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                  {user?.role || 'member'}
                </p>
              </div>
            )}
            {!collapsed && (
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                title="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col pb-16 lg:pb-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800/90 bg-white/85 dark:bg-slate-950/85 px-4 sm:px-6 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Quick Search / Jump */}
            <form onSubmit={handleQuickJump} className="hidden sm:flex relative max-w-md flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={quickJump}
                onChange={(e) => setQuickJump(e.target.value)}
                placeholder="Search traces, prompts, or jump to module..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 py-2 pl-9 pr-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
              />
            </form>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* WebSocket Status Pill */}
            <div
              className="hidden md:inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium"
              title="Real-time WebSocket telemetry stream"
            >
              <span
                className={`relative h-2 w-2 rounded-full ${
                  wsStatus === 'connected'
                    ? 'bg-emerald-500 text-emerald-500 live-dot'
                    : wsStatus === 'connecting'
                      ? 'bg-amber-500'
                      : 'bg-slate-400'
                }`}
              />
              <span className="text-slate-600 dark:text-slate-300">
                {wsStatus === 'connected'
                  ? 'Live Stream'
                  : wsStatus === 'connecting'
                    ? 'Connecting'
                    : 'Polling'}
              </span>
            </div>

            <ShareWebsiteButton variant="secondary" compact />

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Toggle theme"
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-2xl z-50">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Recent Alerts
                    </span>
                    <Link
                      to="/app/alerts"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs font-medium text-indigo-500 hover:text-indigo-400"
                    >
                      View all
                    </Link>
                  </div>
                  <div className="mt-2 max-h-64 overflow-y-auto space-y-2">
                    {recentAlerts.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-500">No recent alerts</p>
                    ) : (
                      recentAlerts.map((alert) => (
                        <div
                          key={alert.id}
                          className="flex items-start gap-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5"
                        >
                          <AlertTriangle
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              alert.severity === 'critical' ? 'text-rose-500' : 'text-amber-500'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {alert.title}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                              {alert.message}
                            </p>
                            <span className="mt-1 block text-[10px] text-slate-400">
                              {formatRelativeTime(alert.created_at)}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 sm:py-7">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Quick Nav (4G/5G touch friendly) */}
      <nav className="fixed bottom-0 inset-x-0 z-30 flex items-center justify-around border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 px-2 py-1.5 backdrop-blur-md lg:hidden">
        {[
          { to: '/app/dashboard', label: 'Overview', icon: LayoutDashboard },
          { to: '/app/monitoring', label: 'Monitor', icon: Activity },
          { to: '/app/traces', label: 'Traces', icon: Waypoints },
          { to: '/app/errors', label: 'Errors', icon: ShieldAlert },
          { to: '/app/alerts', label: 'Alerts', icon: Bell },
        ].map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 rounded-lg px-2.5 py-1 text-[10px] font-medium ${
                  isActive
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </NavLink>
          )
        })}
      </nav>
    </div>
  )
}
