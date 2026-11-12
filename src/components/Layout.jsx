import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bell, ChefHat, Home, LayoutGrid, LogOut, Leaf, ScanLine, Shield, ShoppingBasket, User } from 'lucide-react'
import Logo from './Logo'
import { useAuth } from '../lib/auth'
import { api } from '../lib/api'
import { daysLeft } from '../lib/ranker'

const NAV = [
  { to: '/app', label: 'Home', icon: Home, end: true },
  { to: '/app/inventory', label: 'Kitchen', icon: LayoutGrid },
  { to: '/app/scan', label: 'Scan', icon: ScanLine },
  { to: '/app/recipes', label: 'Recipes', icon: ChefHat },
  { to: '/app/impact', label: 'Impact', icon: Leaf },
  { to: '/app/shopping', label: 'Shopping', icon: ShoppingBasket },
]
const MOBILE_NAV = ['/app', '/app/inventory', '/app/scan', '/app/recipes', '/app/impact']

export default function Layout() {
  const { user, logout } = useAuth()
  const nav = useNavigate()
  const loc = useLocation()
  const [alerts, setAlerts] = useState([])

  // Expiry reminders (FR4.3). The backend scheduler will send web-push; for now we check on load.
  useEffect(() => {
    api.inventory().then((items) => {
      const alertWindow = user?.prefs?.alertDays ?? 2
      const due = items.filter((i) => {
        const l = daysLeft(i.expiryDate)
        return l >= 0 && l <= alertWindow
      })
      setAlerts(due)
      if (due.length && user?.prefs?.notifications && 'Notification' in window && Notification.permission === 'granted') {
        try {
          const key = 'recook.notified.' + new Date().toDateString()
          if (!sessionStorage.getItem(key)) {
            new Notification('ReCook: use these soon', { body: due.slice(0, 4).map((i) => i.name).join(', '), icon: '/favicon.svg' })
            sessionStorage.setItem(key, '1')
          }
        } catch {
          /* notifications unavailable */
        }
      }
    })
  }, [loc.pathname, user])

  const link = ({ isActive }) =>
    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${isActive ? 'bg-leaf-700 text-cream' : 'text-ink-soft hover:bg-leaf-50 hover:text-ink'}`

  return (
    <div className="min-h-screen lg:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-paper px-4 py-6 lg:flex">
        <button onClick={() => nav('/app')} className="mb-8 px-2 text-left">
          <Logo />
        </button>
        <nav className="flex flex-1 flex-col gap-1" aria-label="Main">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={link}>
              <n.icon size={18} />
              {n.label}
              {n.to === '/app/inventory' && alerts.length > 0 && (
                <span className="ml-auto rounded-full bg-tomato-500 px-1.5 text-[11px] font-bold text-white">{alerts.length}</span>
              )}
            </NavLink>
          ))}
          {user?.role === 'admin' && (
            <NavLink to="/app/admin" className={link}>
              <Shield size={18} />
              Admin
            </NavLink>
          )}
        </nav>
        <div className="border-t border-line pt-4">
          <NavLink to="/app/profile" className={link}>
            <span className="grid h-7 w-7 place-items-center rounded-full bg-leaf-100 text-xs font-bold text-leaf-900">{user?.name?.[0]?.toUpperCase()}</span>
            <span className="truncate">{user?.name}</span>
          </NavLink>
          <button
            onClick={async () => {
              await logout()
              nav('/')
            }}
            className="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-soft hover:bg-tomato-50 hover:text-tomato-600"
          >
            <LogOut size={18} />
            Log out
          </button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-cream/90 px-4 py-3 backdrop-blur lg:hidden">
        <Logo className="text-lg" />
        <div className="flex items-center gap-1">
          <NavLink to="/app/inventory" className="btn-ghost relative p-2" aria-label={`${alerts.length} items expiring soon`}>
            <Bell size={20} />
            {alerts.length > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-tomato-500" />}
          </NavLink>
          <NavLink to="/app/shopping" className="btn-ghost p-2" aria-label="Shopping list">
            <ShoppingBasket size={20} />
          </NavLink>
          <NavLink to="/app/profile" className="btn-ghost p-2" aria-label="Profile">
            <User size={20} />
          </NavLink>
        </div>
      </header>

      <main className="min-w-0 flex-1 px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-10">
        <div className="mx-auto max-w-6xl">
          <Outlet context={{ alerts }} />
        </div>
      </main>

      {/* Mobile bottom tabs */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Main">
        {NAV.filter((n) => MOBILE_NAV.includes(n.to)).map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) => `flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold ${isActive ? 'text-leaf-700' : 'text-ink-faint'}`}
          >
            {n.to === '/app/scan' ? (
              <span className="-mt-6 grid h-12 w-12 place-items-center rounded-2xl bg-leaf-700 text-cream shadow-lg">
                <n.icon size={22} />
              </span>
            ) : (
              <n.icon size={20} />
            )}
            {n.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
