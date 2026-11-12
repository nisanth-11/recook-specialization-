import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { INGREDIENTS, ingredientById } from '../lib/data'
import { resolveIngredient, toISO, today } from '../lib/ranker'

const UNITS = ['pieces', 'g', 'kg', 'ml', 'l', 'bunch', 'cloves', 'portions']
const STORAGE = [
  { id: 'room', label: 'Room' },
  { id: 'fridge', label: 'Fridge' },
  { id: 'freezer', label: 'Freezer' },
]

// Add / edit an inventory item (FR2.1, FR4.1, FR4.2)
export default function ItemForm({ initial, onSubmit, onCancel, submitLabel = 'Add to kitchen' }) {
  const [text, setText] = useState(initial ? ingredientById[initial.ingredientId]?.name || '' : '')
  const [quantity, setQuantity] = useState(initial?.quantity ?? 1)
  const [unit, setUnit] = useState(initial?.unit ?? 'pieces')
  const [storage, setStorage] = useState(initial?.storage ?? 'fridge')
  const [purchaseDate, setPurchaseDate] = useState(initial?.purchaseDate ?? toISO(today()))
  const [expiryOverride, setExpiryOverride] = useState(initial ? initial.expiryDate : '')
  const [touchedUnit, setTouchedUnit] = useState(!!initial)
  const [error, setError] = useState('')

  const match = useMemo(() => resolveIngredient(text), [text])
  const estimated = match ? api.estimateExpiry(match.id, storage, purchaseDate) : ''

  useEffect(() => {
    if (match && !touchedUnit) setUnit(match.unit)
  }, [match, touchedUnit])

  function submit(e) {
    e.preventDefault()
    if (!match) return setError('Pick an ingredient from the list')
    if (!(Number(quantity) > 0)) return setError('Quantity must be more than 0')
    onSubmit({ ingredientId: match.id, quantity: Number(quantity), unit, storage, purchaseDate, expiryDate: expiryOverride || estimated })
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label className="label" htmlFor="ing">Ingredient</label>
        <input id="ing" list="ing-list" className="input" placeholder="e.g. tomato, thakkali, palak…" value={text} onChange={(e) => { setText(e.target.value); setError('') }} autoFocus={!initial} />
        <datalist id="ing-list">
          {INGREDIENTS.map((i) => (
            <option key={i.id} value={i.name} />
          ))}
        </datalist>
        {text && (
          <p className={`mt-1 text-xs ${match ? 'text-leaf-700' : 'text-tomato-600'}`}>
            {match ? `${match.emoji} Recognised as ${match.name} (${match.category})` : 'Not in our ingredient list yet'}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="qty">Quantity</label>
          <input id="qty" type="number" min="0" step="any" className="input" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="unit">Unit</label>
          <select id="unit" className="input" value={unit} onChange={(e) => { setUnit(e.target.value); setTouchedUnit(true) }}>
            {UNITS.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </div>
      </div>

      <fieldset>
        <legend className="label">Stored in</legend>
        <div className="grid grid-cols-3 gap-2">
          {STORAGE.map((s) => (
            <button type="button" key={s.id} onClick={() => setStorage(s.id)} aria-pressed={storage === s.id} className={`rounded-xl border px-3 py-2 text-sm font-semibold transition ${storage === s.id ? 'border-leaf-700 bg-leaf-700 text-cream' : 'border-line bg-paper text-ink-soft hover:border-leaf-300'}`}>
              {s.label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="pd">Bought on</label>
          <input id="pd" type="date" className="input" value={purchaseDate} max={toISO(today())} onChange={(e) => setPurchaseDate(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="ed">Expires on</label>
          <input id="ed" type="date" className="input" value={expiryOverride || estimated} onChange={(e) => setExpiryOverride(e.target.value)} />
        </div>
      </div>
      <p className="-mt-2 text-xs text-ink-faint">
        {expiryOverride && expiryOverride !== estimated ? (
          <>
            Using your date.{' '}
            <button type="button" className="font-semibold text-leaf-700 hover:underline" onClick={() => setExpiryOverride('')}>
              Use estimate ({estimated || '—'})
            </button>
          </>
        ) : (
          'Estimated from typical shelf life. Change it if the pack says otherwise.'
        )}
      </p>

      {error && <p className="rounded-lg bg-tomato-50 px-3 py-2 text-sm text-tomato-600">{error}</p>}

      <div className="flex justify-end gap-2 pt-2">
        {onCancel && (
          <button type="button" className="btn-ghost" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button className="btn-primary">{submitLabel}</button>
      </div>
    </form>
  )
}
