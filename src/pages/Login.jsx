import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import AuthShell from './AuthShell'
import { useAuth } from '../lib/auth'

export default function Login() {
  const { login } = useAuth()
  const nav = useNavigate()
  const loc = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (loc.state?.demo) {
      setEmail('demo@recook.app')
      setPassword('demo123')
    }
  }, [loc.state])

  async function submit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const u = await login(email, password)
      nav(loc.state?.from || (u.role === 'admin' ? '/app/admin' : '/app'), { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to see what needs cooking today."
      footer={
        <>
          New to ReCook?{' '}
          <Link to="/register" className="font-semibold text-leaf-700 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </div>
        {error && <p className="rounded-lg bg-tomato-50 px-3 py-2 text-sm text-tomato-600">{error}</p>}
        <button className="btn-primary w-full py-3" disabled={busy}>
          {busy ? 'Logging in…' : 'Log in'}
        </button>
      </form>
      <div className="mt-6 rounded-xl border border-dashed border-line p-3 text-xs text-ink-soft">
        <div className="font-semibold text-ink">Demo accounts</div>
        <button type="button" className="mt-1 block hover:text-leaf-700" onClick={() => { setEmail('demo@recook.app'); setPassword('demo123') }}>
          User: demo@recook.app / demo123
        </button>
        <button type="button" className="block hover:text-leaf-700" onClick={() => { setEmail('admin@recook.app'); setPassword('admin123') }}>
          Admin: admin@recook.app / admin123
        </button>
      </div>
    </AuthShell>
  )
}
