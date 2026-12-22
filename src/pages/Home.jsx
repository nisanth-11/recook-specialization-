import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Leaf, Plus, ScanLine, Trash2, Utensils } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { daysLeft, rankRecipes, unitLabel } from '../lib/ranker'
import { ExpiryBadge, Stat } from '../components/ui'
import RecipeCard from '../components/RecipeCard'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export default function Home() {
  const { user } = useAuth()
  const [items, setItems] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [recipes, setRecipes] = useState([])
  const [favs, setFavs] = useState([])
  const [month, setMonth] = useState({ cooked: 0, wasted: 0 })

  useEffect(() => {
    Promise.all([api.inventory(), api.recipes(), api.favourites(), api.logs()]).then(([inv, rec, f, logs]) => {
      setItems(inv)
      setLoaded(true)
      setRecipes(rankRecipes(rec, inv, { prefs: user.prefs.diet }))
      setFavs(f)
      const since = Date.now() - 30 * 864e5
      const recent = logs.filter((l) => new Date(l.at).getTime() >= since)
      setMonth({
        cooked: recent.filter((l) => l.action === 'cooked').reduce((s, l) => s + l.quantityKg, 0),
        wasted: recent.filter((l) => l.action === 'discarded').reduce((s, l) => s + l.quantityKg, 0),
      })
    })
  }, [user])

  const soon = items.filter((i) => daysLeft(i.expiryDate) >= 0 && daysLeft(i.expiryDate) <= 3)
  const expired = items.filter((i) => daysLeft(i.expiryDate) < 0)
  const rate = month.cooked + month.wasted > 0 ? Math.round((month.cooked / (month.cooked + month.wasted)) * 100) : 0

  if (!loaded) return <div className="card h-96 animate-pulse" />

  return (
    <div>
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-ink-soft">{greeting()}, {user.name}</p>
          <h1 className="mt-1 text-3xl font-extrabold text-leaf-900 sm:text-4xl">
            {items.length === 0 ? (
              'Let’s fill your kitchen'
            ) : soon.length > 0 ? (
              <>
                {soon.length} {soon.length === 1 ? 'thing needs' : 'things need'} cooking <span className="text-tomato-500">soon</span>
              </>
            ) : (
              'Your kitchen is in good shape'
            )}
          </h1>
        </div>
        <div className="flex gap-2">
          <Link to="/app/scan" className="btn-primary">
            <ScanLine size={16} /> Scan groceries
          </Link>
          <Link to="/app/inventory?add=1" className="btn-secondary">
            <Plus size={16} /> Add
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="In your kitchen" value={items.length} sub="items tracked" icon={Utensils} tone="ink" />
        <Stat label="Expiring ≤ 3 days" value={soon.length} sub={expired.length ? `${expired.length} already past date` : 'none past date'} icon={Trash2} tone="tomato" />
        <Stat label="Used, last 30 days" value={`${month.cooked.toFixed(1)} kg`} sub={`${month.wasted.toFixed(1)} kg thrown away`} icon={Leaf} tone="leaf" />
        <Stat label="Use rate" value={`${rate}%`} sub="of food logged was eaten" icon={Leaf} tone="turmeric" />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">Use these first</h2>
            <Link to="/app/inventory" className="text-sm font-semibold text-leaf-700 hover:underline">
              All items
            </Link>
          </div>
          {soon.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-soft">Nothing expires in the next 3 days.</p>
          ) : (
            <ul className="divide-y divide-line">
              {soon.map((i) => (
                <li key={i.id} className="flex items-center gap-3 py-2.5">
                  <span className="text-xl" aria-hidden="true">{i.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{i.name}</div>
                    <div className="text-xs text-ink-faint">
                      {i.quantity} {unitLabel(i.quantity, i.unit)} · {i.storage}
                    </div>
                  </div>
                  <ExpiryBadge expiryDate={i.expiryDate} />
                </li>
              ))}
            </ul>
          )}
          {expired.length > 0 && (
            <Link to="/app/inventory?filter=expired" className="mt-3 block rounded-xl bg-ink/5 px-3 py-2 text-xs font-semibold text-ink-soft hover:bg-ink/10">
              {expired.length} item{expired.length > 1 ? 's' : ''} past date. Check them →
            </Link>
          )}
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">Cook tonight</h2>
            <Link to="/app/recipes" className="inline-flex items-center gap-1 text-sm font-semibold text-leaf-700 hover:underline">
              More recipes <ArrowRight size={14} />
            </Link>
          </div>
          {recipes.length === 0 && (
            <p className="card p-5 text-sm text-ink-soft">Add a few things you have at home and we’ll suggest what to cook with them.</p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {recipes.slice(0, 4).map((r) => (
              <RecipeCard key={r.id} r={r} compact fav={favs.includes(r.id)} onFav={async (id) => setFavs(await api.toggleFavourite(id))} />
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
