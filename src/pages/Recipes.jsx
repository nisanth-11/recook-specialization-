import { useEffect, useMemo, useState } from 'react'
import { ChefHat, Info, Search } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { ALPHA, rankRecipes } from '../lib/ranker'
import { EmptyState, PageHeader } from '../components/ui'
import RecipeCard from '../components/RecipeCard'

const SORTS = [
  { id: 'score', label: 'Use it up first' },
  { id: 'match', label: 'Fewest missing' },
  { id: 'time', label: 'Quickest' },
  { id: 'fav', label: 'Favourites' },
]

export default function Recipes() {
  const { user } = useAuth()
  const [all, setAll] = useState([])
  const [inv, setInv] = useState([])
  const [favs, setFavs] = useState([])
  const [sort, setSort] = useState('score')
  const [q, setQ] = useState('')
  const [explain, setExplain] = useState(false)

  useEffect(() => {
    Promise.all([api.recipes(), api.inventory(), api.favourites()]).then(([r, i, f]) => {
      setAll(r)
      setInv(i)
      setFavs(f)
    })
  }, [])

  const ranked = useMemo(() => rankRecipes(all, inv, { prefs: user.prefs.diet }), [all, inv, user])

  let list = ranked.filter((r) => !q || r.title.toLowerCase().includes(q.toLowerCase()) || r.cuisine.toLowerCase().includes(q.toLowerCase()))
  if (sort === 'match') list = [...list].sort((a, b) => a.missing.length - b.missing.length || b.match - a.match)
  if (sort === 'time') list = [...list].sort((a, b) => a.time - b.time)
  if (sort === 'fav') list = list.filter((r) => favs.includes(r.id))

  return (
    <div>
      <PageHeader title="What can I cook?" subtitle={`${ranked.length} recipes you can make with what’s in your kitchen${user.prefs.diet.length ? `, filtered for ${user.prefs.diet.join(', ')}` : ''}.`} />

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative md:w-64">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input className="input pl-9" placeholder="Search recipes" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search recipes" />
        </div>
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
          {SORTS.map((s) => (
            <button key={s.id} onClick={() => setSort(s.id)} aria-pressed={sort === s.id} className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold transition ${sort === s.id ? 'bg-leaf-700 text-cream' : 'bg-paper text-ink-soft ring-1 ring-line hover:ring-leaf-300'}`}>
              {s.label}
            </button>
          ))}
        </div>
        <button className="btn-ghost text-xs md:ml-auto" onClick={() => setExplain(!explain)} aria-expanded={explain}>
          <Info size={14} /> How is this ranked?
        </button>
      </div>

      {explain && (
        <div className="card mb-5 grid gap-4 p-5 text-sm md:grid-cols-3">
          <div>
            <div className="font-bold">Match (M)</div>
            <p className="mt-1 text-ink-soft">Share of the recipe’s ingredients you already have. Salt, oil and basic spices are assumed.</p>
          </div>
          <div>
            <div className="font-bold">Urgency (U)</div>
            <p className="mt-1 text-ink-soft">How much of their shelf life the ingredients it uses have already gone through. Closer to expiry means higher.</p>
          </div>
          <div>
            <div className="font-bold">Score</div>
            <p className="mt-1 font-mono text-xs text-ink-soft">
              S = {ALPHA} × M + {(1 - ALPHA).toFixed(1)} × U
            </p>
            <p className="mt-1 text-ink-soft">So a recipe that rescues tomorrow’s spinach beats one that only uses rice.</p>
          </div>
        </div>
      )}

      {list.length === 0 ? (
        <EmptyState icon={ChefHat} title={sort === 'fav' ? 'No favourites yet' : 'No recipes found'} body={sort === 'fav' ? 'Tap the heart on a recipe to save it here.' : 'Add more items to your kitchen to unlock recipes.'} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((r) => (
            <RecipeCard key={r.id} r={r} fav={favs.includes(r.id)} onFav={async (id) => setFavs(await api.toggleFavourite(id))} />
          ))}
        </div>
      )}
    </div>
  )
}
