import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import {
  apiFetch,
  clearStoredAuth,
  getStoredToken,
  getStoredUser,
  setStoredAuth,
} from '../lib/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredUser())
  const [token, setToken] = useState(() => getStoredToken())
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()))

  const refreshUser = useCallback(async () => {
    const activeToken = getStoredToken()
    if (!activeToken) {
      setUser(null)
      setToken(null)
      setLoading(false)
      return null
    }
    try {
      const profile = await apiFetch('/api/v1/auth/me')
      setUser(profile)
      setToken(activeToken)
      setStoredAuth(activeToken, profile)
      return profile
    } catch {
      clearStoredAuth()
      setUser(null)
      setToken(null)
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshUser()
    const handleUnauth = () => {
      setUser(null)
      setToken(null)
    }
    window.addEventListener('aetherpulse:unauthorized', handleUnauth)
    return () => window.removeEventListener('aetherpulse:unauthorized', handleUnauth)
  }, [refreshUser])

  const login = async (email, password) => {
    const data = await apiFetch('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuthReset: true,
    })
    setStoredAuth(data.access_token, data.user)
    setToken(data.access_token)
    setUser(data.user)
    return data.user
  }

  const register = async ({ full_name, email, password, organization }) => {
    const data = await apiFetch('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ full_name, email, password, organization }),
      skipAuthReset: true,
    })
    setStoredAuth(data.access_token, data.user)
    setToken(data.access_token)
    setUser(data.user)
    return data.user
  }

  const logout = async () => {
    try {
      if (getStoredToken()) {
        await apiFetch('/api/v1/auth/logout', { method: 'POST' })
      }
    } catch {
      // Ignore network errors on logout
    } finally {
      clearStoredAuth()
      setUser(null)
      setToken(null)
    }
  }

  const updateUserLocal = (updated) => {
    setUser(updated)
    setStoredAuth(getStoredToken(), updated)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(user && token),
        isAdmin: user?.role === 'admin',
        login,
        register,
        logout,
        refreshUser,
        updateUserLocal,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
