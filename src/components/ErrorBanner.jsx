import { useEffect, useState } from 'react'
import { AlertTriangle, X } from 'lucide-react'

// Any API call that fails without its own error handling ends up here, so nothing fails silently.
export default function ErrorBanner() {
  const [message, setMessage] = useState('')

  useEffect(() => {
    const onReject = (e) => {
      if (!e.reason?.friendly) return
      e.preventDefault()
      setMessage(e.reason.message)
    }
    window.addEventListener('unhandledrejection', onReject)
    return () => window.removeEventListener('unhandledrejection', onReject)
  }, [])

  if (!message) return null
  return (
    <div role="alert" className="fixed inset-x-4 top-4 z-[60] mx-auto flex max-w-md items-center gap-3 rounded-xl border border-tomato-100 bg-tomato-50 px-4 py-3 text-sm text-tomato-600 shadow-lg">
      <AlertTriangle size={18} className="shrink-0" />
      <span className="min-w-0 flex-1">{message}</span>
      <button className="shrink-0 font-semibold hover:underline" onClick={() => window.location.reload()}>Reload</button>
      <button className="shrink-0 p-1" onClick={() => setMessage('')} aria-label="Dismiss"><X size={16} /></button>
    </div>
  )
}
