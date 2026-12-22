import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, ChefHat, Clock, Heart, Minus, Plus, ShoppingBasket, Users, X } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { STAPLES, ingredientById } from '../lib/data'
import { daysLeft, dietConflicts, rankRecipes, unitLabel } from '../lib/ranker'
import { EmptyState, ExpiryBadge, Modal, Toast } from '../components/ui'
import { LeftoverForm } from '../components/Leftovers'

export default function RecipeDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const { user } = useAuth()
  const [recipe, setRecipe] = useState(undefined) // undefined = loading, null = not found
  const [servings, setServings] = useState(2)
  const [cooking, setCooking] = useState(false)
  const [inv, setInv] = useState([])
  const [favs, setFavs] = useState([])
  const [confirm, setConfirm] = useState(false)
  const [toast, setToast] = useState('')
  const [askLeftover, setAskLeftover] = useState(false)

  const load = () =>
    Promise.all([api.recipe(id), api.inventory(), api.favourites()]).then(([r, i, f]) => {
      setRecipe(r)
      setInv(i)
      setFavs(f)
      return r
    })
  useEffect(() => {
    setRecipe(undefined)
    load().then((r) => r && setServings(r.serves))
  }, [id])

  if (recipe === null)
    return (
      <EmptyState icon={ChefHat} title="We can’t find that recipe" body="It may have been removed, or it was an older idea for your kitchen." action={<Link to="/app/recipes" className="btn-primary">See all recipes</Link>} />
    )
  if (!recipe) return <div className="card h-96 animate-pulse" />

  const factor = servings / recipe.serves
  const scaled = (qty) => +(qty * factor).toFixed(2)
  const ranked = rankRecipes([recipe], inv, { prefs: [] })[0]
  const have = new Set(ranked?.have || [])
  const missing = recipe.ingredients.filter(([iid]) => !have.has(iid)).map(([iid]) => iid)
  const conflicts = dietConflicts(recipe, user.prefs.diet)
  const fav = favs.includes(recipe.id)
  const itemFor = (iid) => inv.filter((i) => i.ingredientId === iid && daysLeft(i.expiryDate) >= 0).sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))[0]

  return (
    <div>
      <button onClick={() => nav(-1)} className="btn-ghost -ml-3 mb-4">
        <ArrowLeft size={16} /> Back
      </button>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr] lg:grid-rows-[auto_1fr]">
        <div className="lg:col-start-1 lg:row-start-1">
          <div className="text-xs font-semibold uppercase tracking-wide text-ink-faint">{recipe.cuisine}</div>
          <h1 className="mt-1 text-3xl font-extrabold text-leaf-900 sm:text-4xl">{recipe.title}</h1>
          <div className="mt-3 flex flex-wrap gap-4 text-sm text-ink-soft">
            <span className="inline-flex items-center gap-1.5"><Clock size={15} /> {recipe.time} min</span>
            <span className="inline-flex items-center gap-1.5">
              <Users size={15} /> Serves
              <button className="btn-secondary h-7 w-7 rounded-lg p-0" onClick={() => setServings((s) => Math.max(1, s - 1))} aria-label="Fewer servings"><Minus size={13} /></button>
              <span className="w-5 text-center font-semibold text-ink" aria-live="polite">{servings}</span>
              <button className="btn-secondary h-7 w-7 rounded-lg p-0" onClick={() => setServings((s) => Math.min(recipe.serves * 10, 12, s + 1))} aria-label="More servings"><Plus size={13} /></button>
            </span>
            <span>{recipe.difficulty}</span>
          </div>
          {recipe.ai && (
            <p className="mt-4 rounded-xl bg-leaf-50 px-4 py-3 text-sm text-leaf-900">
              ✨ Made by AI for your kitchen{recipe.why ? ` — ${recipe.why}` : '.'} Check quantities and cooking times as you go.
            </p>
          )}
          {conflicts.length > 0 && (
            <p className="mt-4 rounded-xl bg-turmeric-50 px-4 py-3 text-sm text-turmeric-600">Heads up: this has {conflicts.join(' and ')}, which your diet settings exclude.</p>
          )}

          <div className="mt-6 flex flex-wrap gap-2">
            <button className="btn-primary px-5 py-3" onClick={() => setConfirm(true)} disabled={have.size === 0}>
              <Check size={18} /> I cooked this
            </button>
            {missing.length > 0 && (
              <button
                className="btn-secondary px-5 py-3"
                onClick={async () => {
                  await api.addToShopping(missing)
                  setToast(`Added ${missing.length} to shopping list`)
                }}
              >
                <ShoppingBasket size={18} /> Add {missing.length} missing to list
              </button>
            )}
            <button
              className={`btn-secondary px-4 py-3 ${fav ? 'text-tomato-500' : ''}`}
              onClick={async () => setFavs(await api.toggleFavourite(recipe.id))}
              aria-pressed={fav}
              aria-label={fav ? 'Remove from favourites' : 'Save to favourites'}
            >
              <Heart size={18} fill={fav ? 'currentColor' : 'none'} />
            </button>
          </div>

        </div>


        <aside className="space-y-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Ingredients</h2>
              <span className="text-sm font-semibold text-leaf-700">{have.size}/{recipe.ingredients.length} in kitchen</span>
            </div>
            <ul className="mt-3 divide-y divide-line">
              {recipe.ingredients.map(([iid, qty, unit]) => {
                const ing = ingredientById[iid]
                const item = itemFor(iid)
                const ok = have.has(iid)
                return (
                  <li key={iid} className="flex items-center gap-3 py-2.5">
                    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${ok ? 'bg-leaf-100 text-leaf-700' : 'bg-tomato-50 text-tomato-500'}`}>
                      {ok ? <Check size={13} strokeWidth={3} /> : <X size={13} strokeWidth={3} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold">{ing?.emoji} {ing?.name}</div>
                      <div className="text-xs text-ink-faint">{scaled(qty)} {unitLabel(scaled(qty), unit)}</div>
                    </div>
                    {ok && item ? <ExpiryBadge expiryDate={item.expiryDate} /> : <span className="text-xs font-semibold text-tomato-600">Missing</span>}
                  </li>
                )
              })}
            </ul>
            <p className="mt-3 text-xs text-ink-faint">Also uses pantry basics: {STAPLES.slice(0, 6).join(', ').toLowerCase()}.</p>
          </div>

          {ranked && (
            <div className="card p-5 text-sm">
              <h2 className="font-bold">Why it’s recommended</h2>
              <dl className="mt-3 space-y-2">
                {[
                  ['Match', ranked.match],
                  ['Urgency', ranked.urgency],
                  ['Score', ranked.score],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center gap-3">
                    <dt className="w-16 text-ink-soft">{k}</dt>
                    <dd className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                      <div className={`h-full ${k === 'Urgency' ? 'bg-tomato-500' : k === 'Score' ? 'bg-leaf-700' : 'bg-leaf-500'}`} style={{ width: `${Math.round(v * 100)}%` }} />
                    </dd>
                    <span className="w-10 text-right font-mono text-xs">{v.toFixed(2)}</span>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </aside>

        <section className="lg:col-start-1 lg:row-start-2">
            <h2 className="text-xl font-bold">Method</h2>
            <ol className="mt-4 space-y-4">
              {recipe.steps.map((s, i) => (
                <li key={i} className="flex gap-4">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-leaf-100 text-sm font-bold text-leaf-900">{i + 1}</span>
                  <p className="pt-0.5 leading-relaxed">{s}</p>
                </li>
              ))}
            </ol>
        </section>
      </div>

      <Modal open={confirm} onClose={() => setConfirm(false)} title="Nice! Update your kitchen?">
        <p className="text-sm text-ink-soft">We’ll take these out of your kitchen, using the ones closest to expiry first, and log them as food saved.</p>
        <ul className="mt-4 space-y-1.5 text-sm">
          {recipe.ingredients
            .filter(([iid]) => have.has(iid))
            .map(([iid, qty, unit]) => (
              <li key={iid} className="flex justify-between rounded-lg bg-cream px-3 py-2">
                <span>{ingredientById[iid]?.emoji} {ingredientById[iid]?.name}</span>
                <span className="font-semibold">−{scaled(qty)} {unitLabel(scaled(qty), unit)}</span>
              </li>
            ))}
        </ul>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setConfirm(false)}>Cancel</button>
          <button
            className="btn-primary"
            disabled={cooking}
            onClick={async () => {
              setCooking(true) // a double click must not take the food out twice
              try {
                await api.markCooked(recipe.id, factor)
                setConfirm(false)
                setAskLeftover(true)
                load()
              } finally {
                setCooking(false)
              }
            }}
          >
            <Check size={16} /> Confirm
          </button>
        </div>
      </Modal>
      <Modal open={askLeftover} onClose={() => { setAskLeftover(false); setToast('Logged! Your impact dashboard is updated.') }} title="Logged! Anything left over?">
        <p className="mb-4 text-sm text-ink-soft">Save what’s left and we’ll remind you before it goes off, with ideas to reuse it.</p>
        <LeftoverForm
          defaultLabel={recipe.title}
          recipeId={recipe.id}
          skipLabel="No leftovers"
          onSkip={() => {
            setAskLeftover(false)
            setToast('Logged! Your impact dashboard is updated.')
          }}
          onSaved={() => {
            setAskLeftover(false)
            setToast('Leftovers saved to your kitchen.')
          }}
        />
      </Modal>
      <Toast message={toast} onDone={() => setToast('')} />
      <div className="mt-10 text-sm">
        <Link to="/app/recipes" className="font-semibold text-leaf-700 hover:underline">← All recipes</Link>
      </div>
    </div>
  )
}
