import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Bell, Check, LogOut, RotateCcw } from 'lucide-react'
import { api, USE_MOCK } from '../lib/api'
import { useAuth } from '../lib/auth'
import { DIET_OPTIONS } from '../lib/data'
import { PageHeader, Toast } from '../components/ui'

export default function Profile() {
  const { user, setUser, logout } = useAuth()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const welcome = params.get('welcome') === '1'
  const [name, setName] = useState(user.name)
  const [prefs, setPrefs] = useState(user.prefs)
  const [toast, setToast] = useState('')
  const notifSupported = typeof window !== 'undefined' && 'Notification' in window

  const toggleDiet = (id) => setPrefs((p) => ({ ...p, diet: p.diet.includes(id) ? p.diet.filter((d) => d !== id) : [...p.diet, id] }))

  async function save() {
    if (!name.trim()) return setToast('Please enter your name')
    await api.updateProfile({ name })
    const u = await api.updatePrefs(prefs)
    setUser(u)
    setToast('Preferences saved')
    if (welcome) nav('/app/scan')
  }

  async function enableNotifications(on) {
    if (on && notifSupported && Notification.permission !== 'granted') {
      const res = await Notification.requestPermission()
      if (res !== 'granted') {
        setToast('Notifications are blocked in your browser settings')
        return
      }
    }
    setPrefs((p) => ({ ...p, notifications: on }))
  }

  return (
    <div className="max-w-2xl">
      <PageHeader title={welcome ? `Welcome, ${user.name}!` : 'Profile & preferences'} subtitle={welcome ? 'Tell us how you eat so recipes fit you. You can change this anytime.' : user.email} />

      <div className="space-y-5">
        <section className="card p-5">
          <label className="label" htmlFor="name">Your name</label>
          <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </section>

        <section className="card p-5">
          <h2 className="font-bold">Diet</h2>
          <p className="mt-1 text-sm text-ink-soft">Recipes that don’t fit are hidden.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {DIET_OPTIONS.map((d) => {
              const on = prefs.diet.includes(d.id)
              return (
                <button key={d.id} onClick={() => toggleDiet(d.id)} aria-pressed={on} className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition ${on ? 'bg-leaf-700 text-cream' : 'bg-cream text-ink-soft ring-1 ring-line hover:ring-leaf-300'}`}>
                  {on && <Check size={14} strokeWidth={3} />} {d.label}
                </button>
              )
            })}
          </div>
        </section>

        <section className="card p-5">
          <h2 className="font-bold">Household</h2>
          <div className="mt-4 flex items-center gap-3">
            <button className="btn-secondary h-10 w-10 p-0" onClick={() => setPrefs((p) => ({ ...p, householdSize: Math.max(1, p.householdSize - 1) }))} aria-label="Fewer people">−</button>
            <span className="w-24 text-center text-lg font-bold">{prefs.householdSize} {prefs.householdSize === 1 ? 'person' : 'people'}</span>
            <button className="btn-secondary h-10 w-10 p-0" onClick={() => setPrefs((p) => ({ ...p, householdSize: Math.min(12, p.householdSize + 1) }))} aria-label="More people">+</button>
          </div>
        </section>

        <section className="card p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="flex items-center gap-2 font-bold"><Bell size={16} /> Expiry reminders</h2>
              <p className="mt-1 text-sm text-ink-soft">Get a browser notification when food is about to expire.</p>
            </div>
            <button
              role="switch"
              aria-checked={prefs.notifications}
              onClick={() => enableNotifications(!prefs.notifications)}
              disabled={!notifSupported}
              className={`relative h-7 w-12 shrink-0 rounded-full transition ${prefs.notifications ? 'bg-leaf-700' : 'bg-line'}`}
            >
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${prefs.notifications ? 'left-6' : 'left-1'}`} />
            </button>
          </div>
          <div className="mt-4">
            <label className="label" htmlFor="days">Remind me this many days before</label>
            <div className="flex items-center gap-3">
              <input id="days" type="range" min="1" max="5" value={prefs.alertDays} onChange={(e) => setPrefs((p) => ({ ...p, alertDays: Number(e.target.value) }))} className="flex-1 accent-leaf-700" />
              <span className="w-16 text-sm font-semibold">{prefs.alertDays} day{prefs.alertDays > 1 && 's'}</span>
            </div>
          </div>
        </section>

        <div className="flex flex-wrap gap-2">
          <button className="btn-primary px-6 py-3" onClick={save}>
            {welcome ? 'Save & scan my first groceries' : 'Save preferences'}
          </button>
        </div>

        {!welcome && user.email !== 'demo@recook.app' && <PasswordForm onSaved={() => setToast('Password changed')} />}

        <section className="border-t border-line pt-5">
          <div className="flex flex-wrap gap-2">
            {(USE_MOCK || user.email === 'demo@recook.app') && (
            <button
              className="btn-ghost text-xs"
              onClick={async () => {
                await api.resetDemo()
                await logout()
                nav('/login')
              }}
            >
              <RotateCcw size={14} /> Reset demo data
            </button>
            )}
            <button
              className="btn-ghost text-xs lg:hidden"
              onClick={async () => {
                await logout()
                nav('/')
              }}
            >
              <LogOut size={14} /> Log out
            </button>
          </div>
        </section>
      </div>
      <Toast message={toast} onDone={() => setToast('')} />
    </div>
  )
}

function PasswordForm({ onSaved }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setError('')
    try {
      await api.changePassword(current, next)
      setCurrent('')
      setNext('')
      onSaved()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <form className="card p-5" onSubmit={submit}>
      <h2 className="font-bold">Change password</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="pw-now">Current password</label>
          <input id="pw-now" type="password" className="input" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />
        </div>
        <div>
          <label className="label" htmlFor="pw-new">New password</label>
          <input id="pw-new" type="password" className="input" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" minLength={6} maxLength={72} required />
        </div>
      </div>
      {error && <p className="mt-3 rounded-lg bg-tomato-50 px-3 py-2 text-sm text-tomato-600">{error}</p>}
      <button className="btn-secondary mt-4">Change password</button>
    </form>
  )
}
