import { useEffect, useState } from 'react'
import { AlertTriangle, Check, Plus, ShoppingBasket, Trash2, TrendingDown } from 'lucide-react'
import { api } from '../lib/api'
import { resolveIngredient, daysLeft } from '../lib/ranker'
import { ingredientById } from '../lib/data'
import { EmptyState, PageHeader } from '../components/ui'

export default function Shopping() {
  const [list, setList] = useState([])
  const [inv, setInv] = useState([])
  const [text, setText] = useState('')
  const [warn, setWarn] = useState('')
  const [advice, setAdvice] = useState({})

  useEffect(() => {
    Promise.all([api.shopping(), api.inventory(), api.buyingAdvice()]).then(([l, i, a]) => {
      setList(l)
      setInv(i)
      setAdvice(a)
    })
  }, [])

  const amount = (a) => {
    const { quantity, unit } = a.usedPerWeek
    const u = quantity === 1 && ['pieces', 'cloves', 'portions'].includes(unit) ? unit.slice(0, -1) : unit
    return `${quantity} ${u}`
  }
  // Most-wasted items first, for the "Buy smarter" card
  const buyLess = Object.values(advice).filter((a) => a.buyLess).sort((a, b) => b.wasteShare - a.wasteShare)

  const inKitchen = (ingredientId) => inv.find((i) => i.ingredientId === ingredientId && daysLeft(i.expiryDate) >= 0)

  async function add(e) {
    e.preventDefault()
    const name = text.trim()
    if (!name) return
    const ing = resolveIngredient(name)
    // FR8.2: warn if it's already in the kitchen
    const have = ing && inKitchen(ing.id)
    const a = ing && advice[ing.id]
    const notes = []
    if (have) notes.push(`You already have ${have.quantity} ${have.unit} of ${ing.name} (${daysLeft(have.expiryDate)} days left).`)
    if (a?.buyLess) notes.push(`You threw away ${Math.round(a.wasteShare * 100)}% of your ${ing.name.toLowerCase()} in the last 4 weeks. You use about ${amount(a)} a week, so that’s plenty.`)
    setWarn(notes.length ? notes.join(' ') + ' Added anyway.' : '')
    setList(ing ? await api.addToShopping([ing.id]) : await api.addCustomShopping(name))
    setText('')
  }

  const open = list.filter((x) => !x.done)
  const done = list.filter((x) => x.done)

  return (
    <div className="max-w-2xl">
      <PageHeader title="Shopping list" subtitle="Only buy what you’ll use. Items already in your kitchen get flagged." />

      <form onSubmit={add} className="flex gap-2">
        <input className="input flex-1" placeholder="Add an item…" value={text} onChange={(e) => setText(e.target.value)} aria-label="Add an item" />
        <button className="btn-primary">
          <Plus size={16} /> Add
        </button>
      </form>
      {warn && (
        <p className="mt-2 flex items-start gap-2 rounded-xl bg-turmeric-50 px-3 py-2 text-sm text-turmeric-600">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {warn}
        </p>
      )}

      {buyLess.length > 0 && (
        <div className="card mt-5 p-4">
          <div className="flex items-center gap-2">
            <TrendingDown size={18} className="text-leaf-600" />
            <h2 className="font-bold">Buy smarter</h2>
            <span className="text-xs text-ink-faint">based on your last 4 weeks</span>
          </div>
          <ul className="mt-3 space-y-2">
            {buyLess.slice(0, 3).map((a) => (
              <li key={a.ingredientId} className="flex items-center gap-3 text-sm">
                <span aria-hidden="true">{ingredientById[a.ingredientId]?.emoji}</span>
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">{a.name}</span>
                  <span className="text-ink-soft">: {Math.round(a.wasteShare * 100)}% thrown away. Buy about {amount(a)} a week.</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-5">
        {list.length === 0 ? (
          <EmptyState icon={ShoppingBasket} title="Nothing to buy" body="Missing ingredients from recipes land here when you add them." />
        ) : (
          <>
            <ul className="card divide-y divide-line">
              {open.map((x) => {
                const have = x.ingredientId && inKitchen(x.ingredientId)
                const a = x.ingredientId && advice[x.ingredientId]
                return (
                  <li key={x.id} className="flex items-center gap-3 px-4 py-3">
                    <button onClick={async () => setList(await api.updateShopping(x.id, { done: true }))} className="grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 border-line hover:border-leaf-500" aria-label={`Mark ${x.name} as bought`} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{x.name}</span>
                      {a && (
                        <span className={`block text-xs ${a.buyLess ? 'text-turmeric-600' : 'text-ink-faint'}`}>
                          {a.buyLess ? `Buy less: about ${amount(a)} (${Math.round(a.wasteShare * 100)}% wasted lately)` : `You use about ${amount(a)} a week`}
                        </span>
                      )}
                    </span>
                    {have && <span className="chip shrink-0 bg-turmeric-50 text-turmeric-600">Already have {have.quantity} {have.unit}</span>}
                  </li>
                )
              })}
              {open.length === 0 && <li className="px-4 py-6 text-center text-sm text-ink-soft">All bought. Nice.</li>}
            </ul>
            {done.length > 0 && (
              <div className="mt-6">
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-ink-soft">Bought ({done.length})</h2>
                  <button className="btn-ghost px-2 py-1 text-xs" onClick={async () => setList(await api.clearDoneShopping())}>
                    <Trash2 size={13} /> Clear
                  </button>
                </div>
                <ul className="space-y-1">
                  {done.map((x) => (
                    <li key={x.id} className="flex items-center gap-3 rounded-xl px-4 py-2 text-ink-faint">
                      <button onClick={async () => setList(await api.updateShopping(x.id, { done: false }))} className="grid h-6 w-6 place-items-center rounded-md bg-leaf-500 text-white" aria-label={`Mark ${x.name} as not bought`}>
                        <Check size={14} strokeWidth={3} />
                      </button>
                      <span className="line-through">{x.name}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-ink-faint">Tip: after shopping, scan your bags to add everything to your kitchen in one go.</p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
