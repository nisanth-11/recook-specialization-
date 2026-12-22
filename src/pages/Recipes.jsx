import { useEffect, useMemo, useState } from 'react'
import { ChefHat, Info, RefreshCw, Search, Sparkles } from 'lucide-react'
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
  const [ai, setAi] = useState({ status: 'loading', recipes: [] })

  const [saved, setSaved] = useState([]) // favourites that are in neither list (older AI ideas)

  const loadAi = (force = false) => {
    setAi((a) => ({ ...a, status: 'loading' }))
    api
      .generateRecipes({ force })
      .then((res) => setAi({ status: 'ready', recipes: res.recipes }))
      .catch(() => setAi({ status: 'error', recipes: [] }))
  }

  useEffect(() => {
    Promise.all([api.recipes(), api.inventory(), api.favourites()]).then(([r, i, f]) => {
      setAll(r)
      setInv(i)
      setFavs(f)
    })
    loadAi() // AI ideas load on their own — no button needed
  }, [])

  const ranked = useMemo(() => rankRecipes(all, inv, { prefs: user.prefs.diet }), [all, inv, user])
  const aiRanked = useMemo(() => rankRecipes(ai.recipes, inv, { prefs: user.prefs.diet }), [ai.recipes, inv, user])
  useEffect(() => {
    if (ai.status === 'loading' || !all.length) return
    const known = new Set([...all, ...ai.recipes].map((r) => r.id))
    Promise.all(favs.filter((id) => !known.has(id)).map((id) => api.recipe(id))).then((rs) => setSaved(rs.filter(Boolean)))
  }, [favs, all, ai])
  const favList = useMemo(
    () => rankRecipes([...ai.recipes, ...all, ...saved].filter((r, i, a) => favs.includes(r.id) && a.findIndex((x) => x.id === r.id) === i), inv, { prefs: user.prefs.diet, includeUnmatched: true }),
    [ai.recipes, all, saved, favs, inv, user]
  )
  const matchesQ = (r) => !q || r.title.toLowerCase().includes(q.toLowerCase()) || r.cuisine.toLowerCase().includes(q.toLowerCase())
  const aiList = aiRanked.filter(matchesQ)

  let list = ranked.filter(matchesQ)
  if (sort === 'match') list = [...list].sort((a, b) => a.missing.length - b.missing.length || b.match - a.match)
  if (sort === 'time') list = [...list].sort((a, b) => a.time - b.time)
  if (sort === 'fav') list = favList.filter(matchesQ)

  return (
    <div>
      <PageHeader title="What can I cook?" subtitle={`${ranked.length} recipes you can make with what’s in your kitchen${user.prefs.diet.length ? `, filtered for ${user.prefs.diet.join(', ')}` : ''}.`} />

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative md:w-64">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input className="input pl-9" placeholder="Search recipes" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search recipes" />
        </div>
        <div className="-mx-4 no-scrollbar flex gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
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

      {sort !== 'fav' && (
        <section className="mb-6" aria-live="polite">
          <div className="mb-3 flex items-center gap-2">
            <Sparkles size={18} className="text-leaf-600" />
            <h2 className="text-lg font-bold">Made for your kitchen</h2>
            <span className="chip bg-leaf-50 text-leaf-700">AI</span>
            <button className="btn-ghost ml-auto text-xs" onClick={() => loadAi(true)} disabled={ai.status === 'loading'}>
              <RefreshCw size={14} className={ai.status === 'loading' ? 'animate-spin' : ''} /> New ideas
            </button>
          </div>
          {ai.status === 'loading' ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((k) => (
                <div key={k} className="card h-44 animate-pulse p-5">
                  {k === 0 && <p className="text-sm text-ink-faint">Cooking up ideas from what’s in your kitchen…</p>}
                </div>
              ))}
            </div>
          ) : ai.status === 'error' ? (
            <div className="card flex items-center gap-3 p-4 text-sm text-ink-soft">
              Couldn’t load AI ideas right now.
              <button className="btn-secondary ml-auto text-xs" onClick={() => loadAi()}>Try again</button>
            </div>
          ) : aiList.length === 0 ? (
            <p className="card p-4 text-sm text-ink-soft">Add a few items to your kitchen and we’ll suggest recipes made just for them.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {aiList.map((r) => (
                <RecipeCard key={r.id} r={r} fav={favs.includes(r.id)} onFav={async (id) => setFavs(await api.toggleFavourite(id))} />
              ))}
            </div>
          )}
        </section>
      )}

      {sort !== 'fav' && list.length > 0 && <h2 className="mb-3 text-lg font-bold">From our recipe book</h2>}
      {list.length === 0 ? (
        <EmptyState icon={ChefHat} title={q ? 'No recipes found' : sort === 'fav' ? 'No favourites yet' : 'No recipes yet'} body={q ? 'Try a different search.' : sort === 'fav' ? 'Tap the heart on a recipe to save it here.' : 'Add more items to your kitchen to unlock recipes.'} />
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
