import { useEffect, useRef, useState } from 'react'
import { getStoredToken, getWsUrl } from '../lib/api'

export function useTelemetrySocket({ onEvent, enabled = true } = {}) {
  const [status, setStatus] = useState('connecting')
  const [lastEventAt, setLastEventAt] = useState(null)
  const onEventRef = useRef(onEvent)
  onEventRef.current = onEvent

  useEffect(() => {
    if (!enabled) {
      setStatus('offline')
      return
    }

    let ws = null
    let closedByCleanup = false
    let reconnectTimer = null
    let attempt = 0

    const connect = () => {
      if (closedByCleanup) return
      setStatus('connecting')
      const token = getStoredToken()
      const url = token
        ? `${getWsUrl('/ws/telemetry')}?token=${encodeURIComponent(token)}`
        : getWsUrl('/ws/telemetry')

      try {
        ws = new WebSocket(url)
      } catch {
        setStatus('offline')
        return
      }

      ws.onopen = () => {
        attempt = 0
        setStatus('connected')
      }

      ws.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(msg.data)
          setLastEventAt(new Date().toISOString())
          if (onEventRef.current) {
            onEventRef.current(parsed)
          }
        } catch {
          // Ignore malformed heartbeat frames
        }
      }

      ws.onerror = () => {
        setStatus('degraded')
      }

      ws.onclose = () => {
        if (closedByCleanup) return
        setStatus('offline')
        attempt += 1
        const delay = Math.min(15000, 1500 * Math.pow(1.5, attempt))
        reconnectTimer = setTimeout(connect, delay)
      }
    }

    connect()

    const pingInterval = setInterval(() => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'ping' }))
      }
    }, 25000)

    return () => {
      closedByCleanup = true
      clearTimeout(reconnectTimer)
      clearInterval(pingInterval)
      if (ws) ws.close()
    }
  }, [enabled])

  return { status, lastEventAt }
}
