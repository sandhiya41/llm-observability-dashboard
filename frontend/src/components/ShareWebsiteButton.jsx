import { useState } from 'react'
import { Check, Copy, Share2, ExternalLink } from 'lucide-react'
import { useToast } from '../context/ToastContext'

export default function ShareWebsiteButton({
  variant = 'primary',
  className = '',
  compact = false,
}) {
  const { addToast } = useToast()
  const [copied, setCopied] = useState(false)
  const [showPopover, setShowPopover] = useState(false)

  const shareUrl = typeof window !== 'undefined' ? window.location.origin : ''
  const shareTitle = 'AetherPulse — Global LLM Observability Dashboard'
  const shareText =
    'Monitor AI latency, token costs, hallucination risk, and OpenTelemetry traces in real time.'

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      addToast({
        type: 'success',
        title: 'Share link copied',
        message: shareUrl,
      })
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setShowPopover(true)
    }
  }

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        })
        addToast({
          type: 'success',
          title: 'Shared successfully',
          message: 'Website link shared via device share sheet.',
        })
        return
      } catch (err) {
        if (err?.name === 'AbortError') return
      }
    }
    setShowPopover((prev) => !prev)
  }

  const baseStyles =
    variant === 'primary'
      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white hover:from-indigo-500 hover:to-violet-500 shadow-lg shadow-indigo-500/20'
      : 'border border-slate-200 dark:border-slate-700/80 bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'

  return (
    <div className="relative inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={handleShare}
        className={`inline-flex items-center gap-2 rounded-xl ${compact ? 'px-2.5 sm:px-3.5' : 'px-3.5'} py-2 text-xs sm:text-sm font-medium transition-all cursor-pointer ${baseStyles} ${className}`}
        title="Share public website link"
      >
        <Share2 className="h-4 w-4 shrink-0" />
        {!compact && <span>Share Website</span>}
      </button>

      <button
        type="button"
        onClick={copyLink}
        className={`${compact ? 'hidden sm:inline-flex' : 'inline-flex'} items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white/80 dark:bg-slate-800/80 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer`}
        title="Copy shareable website URL"
      >
        {copied ? (
          <>
            <Check className="h-4 w-4 text-emerald-500" />
            {!compact && <span className="text-emerald-500">Copied</span>}
          </>
        ) : (
          <>
            <Copy className="h-4 w-4" />
            {!compact && <span className="hidden sm:inline">Copy Link</span>}
          </>
        )}
      </button>

      {showPopover && (
        <div className="absolute right-0 top-full z-40 mt-2 w-72 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-2xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-500">
              Shareable Public Link
            </span>
            <button
              type="button"
              onClick={() => setShowPopover(false)}
              className="text-xs text-slate-400 hover:text-slate-200"
            >
              Close
            </button>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Anyone with this link can access the public homepage from mobile or desktop.
          </p>
          <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              onFocus={(e) => e.target.select()}
              className="w-full bg-transparent text-xs font-mono text-slate-700 dark:text-slate-200 outline-none"
            />
            <button
              type="button"
              onClick={copyLink}
              className="rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-500"
            >
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          {shareUrl.includes('localhost') && (
            <p className="mt-2 flex items-center gap-1 text-[11px] text-amber-500">
              <ExternalLink className="h-3 w-3 shrink-0" />
              Running locally right now — deploy to Vercel/Render for a global public URL.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
