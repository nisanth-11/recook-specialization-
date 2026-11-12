import { useEffect } from 'react'
import { X } from 'lucide-react'
import { daysLeft, urgencyLevel } from '../lib/ranker'

export function PageHeader({ title, subtitle, action }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-extrabold text-leaf-900 sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-soft">{subtitle}</p>}
      </div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </div>
  )
}

const STYLES = {
  expired: 'bg-ink/10 text-ink-soft',
  critical: 'bg-tomato-50 text-tomato-600',
  soon: 'bg-turmeric-50 text-turmeric-600',
  fresh: 'bg-leaf-50 text-leaf-700',
}

export function expiryText(left) {
  if (left < 0) return `Expired ${-left}d ago`
  if (left === 0) return 'Use today'
  if (left === 1) return '1 day left'
  return `${left} days left`
}

export function ExpiryBadge({ expiryDate }) {
  const left = daysLeft(expiryDate)
  const lvl = urgencyLevel(left)
  return (
    <span className={`chip whitespace-nowrap ${STYLES[lvl]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${lvl === 'critical' ? 'bg-tomato-500' : lvl === 'soon' ? 'bg-turmeric-500' : lvl === 'fresh' ? 'bg-leaf-500' : 'bg-ink-faint'}`} />
      {expiryText(left)}
    </span>
  )
}

export function UrgencyBar({ value }) {
  const pct = Math.round(value * 100)
  const color = value > 0.75 ? 'bg-tomato-500' : value > 0.45 ? 'bg-turmeric-500' : 'bg-leaf-500'
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-line" role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Shelf life used">
      <div className={`h-full ${color}`} style={{ width: `${Math.max(4, pct)}%` }} />
    </div>
  )
}

export function Modal({ open, onClose, title, children, wide = false }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`card max-h-[92vh] w-full overflow-y-auto rounded-b-none p-5 sm:rounded-2xl sm:p-6 ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-leaf-900">{title}</h2>
          <button className="btn-ghost -mr-2 p-2" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function EmptyState({ icon: Icon, title, body, action }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      {Icon && (
        <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-leaf-50 text-leaf-700">
          <Icon size={22} />
        </div>
      )}
      <h3 className="text-lg font-bold">{title}</h3>
      {body && <p className="mt-1 max-w-sm text-sm text-ink-soft">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Stat({ label, value, sub, tone = 'leaf', icon: Icon }) {
  const tones = { leaf: 'bg-leaf-50 text-leaf-700', tomato: 'bg-tomato-50 text-tomato-600', turmeric: 'bg-turmeric-50 text-turmeric-600', ink: 'bg-ink/5 text-ink' }
  return (
    <div className="card p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{label}</span>
        {Icon && (
          <span className={`grid h-8 w-8 place-items-center rounded-xl ${tones[tone]}`}>
            <Icon size={16} />
          </span>
        )}
      </div>
      <div className="mt-2 font-display text-2xl font-extrabold text-ink sm:text-3xl">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-ink-soft">{sub}</div>}
    </div>
  )
}

export function Toast({ message, onDone }) {
  useEffect(() => {
    if (!message) return
    const t = setTimeout(onDone, 2600)
    return () => clearTimeout(t)
  }, [message, onDone])
  if (!message) return null
  return (
    <div role="status" className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-leaf-900 px-4 py-2.5 text-sm font-medium text-cream shadow-lg lg:bottom-6">
      {message}
    </div>
  )
}
