import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Clock, Lightbulb, Minus, Plus, Soup, Trash2, Utensils } from 'lucide-react'
import { api } from '../lib/api'
import { leftoverIdeas } from '../lib/leftovers'
import { ExpiryBadge, Modal } from './ui'

const STORAGE = [
  { id: 'fridge', label: 'Fridge', hint: '2 days' },
  { id: 'freezer', label: 'Freezer', hint: '1 month' },
  { id: 'room', label: 'Counter', hint: 'today' },
]

// Log leftovers: used after "I cooked this" and from the kitchen page.
export function LeftoverForm({ defaultLabel = '', recipeId = null, onSaved, onSkip, skipLabel = 'Cancel' }) {
  const [label, setLabel] = useState(defaultLabel)
  const [portions, setPortions] = useState(defaultLabel ? 1 : 2)
  const [storage, setStorage] = useState('fridge')
  const [error, setError] = useState('')

  async function save(e) {
    e.preventDefault()
    if (!label.trim()) return setError('What is it? e.g. sambar, chapati, rice')
    const item = await api.addLeftover({ label, portions, storage, recipeId })
    onSaved?.(item)
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div>
        <label className="label" htmlFor="lo-name">What’s left?</label>
        <input id="lo-name" className="input" placeholder="e.g. sambar, chapati, rice" value={label} onChange={(e) => { setLabel(e.target.value); setError('') }} autoFocus={!defaultLabel} />
      </div>
      <div>
        <span className="label">How many portions?</span>
        <div className="flex items-center gap-3">
          <button type="button" className="btn-secondary h-10 w-10 p-0" onClick={() => setPortions((p) => Math.max(1, p - 1))} aria-label="Fewer portions">
            <Minus size={16} />
          </button>
          <span className="w-10 text-center text-2xl font-bold" aria-live="polite">{portions}</span>
          <button type="button" className="btn-secondary h-10 w-10 p-0" onClick={() => setPortions((p) => Math.min(20, p + 1))} aria-label="More portions">
            <Plus size={16} />
          </button>
          <span className="text-sm text-ink-soft">1 portion ≈ one person’s serving</span>
        </div>
      </div>
      <fieldset>
        <legend className="label">Keeping it in the</legend>
        <div className="grid grid-cols-3 gap-2">
          {STORAGE.map((s) => (
            <button type="button" key={s.id} onClick={() => setStorage(s.id)} aria-pressed={storage === s.id} className={`rounded-xl border px-3 py-2 text-sm font-semibold transition ${storage === s.id ? 'border-leaf-700 bg-leaf-700 text-cream' : 'border-line bg-paper text-ink-soft hover:border-leaf-300'}`}>
              {s.label}
              <span className="block text-[11px] font-medium opacity-75">{s.hint}</span>
            </button>
          ))}
        </div>
      </fieldset>
      {error && <p className="rounded-lg bg-tomato-50 px-3 py-2 text-sm text-tomato-600">{error}</p>}
      <div className="flex justify-end gap-2 pt-1">
        {onSkip && <button type="button" className="btn-ghost" onClick={onSkip}>{skipLabel}</button>}
        <button className="btn-primary">Save leftovers</button>
      </div>
    </form>
  )
}

export function LeftoverIdeas({ item }) {
  const ideas = leftoverIdeas(item)
  return (
    <ul className="space-y-2">
      {ideas.map((idea) => (
        <li key={idea.title} className="rounded-xl border border-line p-3">
          <div className="flex items-center gap-2">
            <span className="font-semibold">{idea.title}</span>
            <span className="inline-flex items-center gap-1 text-xs text-ink-faint"><Clock size={12} /> {idea.time} min</span>
            {idea.recipeId && (
              <Link to={`/app/recipes/${idea.recipeId}`} className="ml-auto text-xs font-semibold text-leaf-700 hover:underline">
                Full recipe →
              </Link>
            )}
          </div>
          <p className="mt-1 text-sm text-ink-soft">{idea.how}</p>
        </li>
      ))}
    </ul>
  )
}

// "Leftovers" section at the top of the kitchen page.
export default function LeftoverPanel({ items, onChange, onDiscard, onToast }) {
  const [adding, setAdding] = useState(false)
  const [ideasFor, setIdeasFor] = useState(null)

  return (
    <section className="mb-6">
      <div className="mb-2 flex items-center gap-2">
        <Soup size={18} className="text-turmeric-600" />
        <h2 className="text-lg font-bold">Leftovers</h2>
        <span className="text-xs text-ink-faint">eat these first</span>
        <button className="btn-ghost ml-auto text-xs" onClick={() => setAdding(true)}>
          <Plus size={14} /> Add leftovers
        </button>
      </div>

      {items.length === 0 ? (
        <button onClick={() => setAdding(true)} className="card w-full border-dashed p-4 text-left text-sm text-ink-soft hover:border-leaf-300">
          Cooked too much? Log what’s left and we’ll remind you before it goes off, with ideas to turn it into something new.
        </button>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((i) => (
            <div key={i.id} className="card flex flex-col p-4">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-turmeric-50 text-xl" aria-hidden="true">🍲</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{i.name}</div>
                  <div className="text-xs text-ink-faint">{i.quantity} portion{i.quantity !== 1 && 's'} · {i.storage}</div>
                </div>
                <ExpiryBadge expiryDate={i.expiryDate} />
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => setIdeasFor(i)}>
                  <Lightbulb size={14} /> Reuse ideas
                </button>
                <button
                  className="btn-secondary px-3 py-1.5 text-xs"
                  onClick={async () => {
                    await api.eatLeftover(i.id, 1)
                    onToast(i.quantity > 1 ? `Enjoy! ${i.quantity - 1} portion${i.quantity - 1 !== 1 ? 's' : ''} left.` : 'All eaten. Nothing wasted!')
                    onChange()
                  }}
                >
                  <Utensils size={14} /> Ate 1 portion
                </button>
                <button className="btn-ghost ml-auto p-2 hover:bg-tomato-50 hover:text-tomato-600" onClick={() => onDiscard(i)} aria-label={`Throw away ${i.name}`}>
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={adding} onClose={() => setAdding(false)} title="Log leftovers">
        <LeftoverForm
          onSkip={() => setAdding(false)}
          onSaved={() => {
            setAdding(false)
            onToast('Saved. We’ll remind you before it goes off.')
            onChange()
          }}
        />
      </Modal>

      <Modal open={!!ideasFor} onClose={() => setIdeasFor(null)} title={`Ideas for leftover ${ideasFor?.name?.toLowerCase() || ''}`}>
        {ideasFor && <LeftoverIdeas item={ideasFor} />}
      </Modal>
    </section>
  )
}
