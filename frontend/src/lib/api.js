export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'
).replace(/\/+$/, '')

export function getWsUrl(path = '/ws/telemetry') {
  const configured = import.meta.env.VITE_WS_BASE_URL
  let base = configured ? configured.replace(/\/+$/, '') : API_BASE_URL
  if (base.startsWith('https://')) {
    base = 'wss://' + base.slice('https://'.length)
  } else if (base.startsWith('http://')) {
    base = 'ws://' + base.slice('http://'.length)
  }
  return `${base}${path}`
}

const TOKEN_KEY = 'aetherpulse_access_token'
const USER_KEY = 'aetherpulse_user'

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setStoredAuth(token, user) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function clearStoredAuth() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

export async function apiFetch(path, options = {}) {
  const token = getStoredToken()
  const headers = new Headers(options.headers || {})

  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  })

  let payload = null
  const contentType = response.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    payload = await response.json().catch(() => null)
  } else {
    const text = await response.text().catch(() => '')
    payload = text ? { detail: text } : null
  }

  if (!response.ok) {
    if (response.status === 401 && !options.skipAuthReset) {
      clearStoredAuth()
      window.dispatchEvent(new CustomEvent('aetherpulse:unauthorized'))
    }
    const detail =
      payload?.detail ||
      payload?.message ||
      `Request failed with status ${response.status}`
    throw new ApiError(
      typeof detail === 'string' ? detail : JSON.stringify(detail),
      response.status,
      payload
    )
  }

  return payload
}

export function formatCurrency(value) {
  const num = Number(value || 0)
  if (num > 0 && num < 0.01) return `$${num.toFixed(5)}`
  if (num < 1) return `$${num.toFixed(4)}`
  return `$${num.toFixed(2)}`
}

export function formatNumber(value) {
  return new Intl.NumberFormat('en-US').format(Math.round(Number(value || 0)))
}

export function formatCompactNumber(value) {
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(Number(value || 0))
}

export function formatLatency(ms) {
  const num = Number(ms || 0)
  if (num >= 1000) return `${(num / 1000).toFixed(2)}s`
  return `${Math.round(num)}ms`
}

export function formatRelativeTime(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000)
  if (diffSec < 5) return 'just now'
  if (diffSec < 60) return `${diffSec}s ago`
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`
  return date.toLocaleDateString()
}
