import { useEffect, useState } from 'react'
import { BookOpen, Barcode, Plus, Trash2, Users } from 'lucide-react'
import { api } from '../lib/api'
import { INGREDIENTS, ingredientById } from '../lib/data'
import { Modal, PageHeader, Stat, Toast } from '../components/ui'

const TABS = ['Shelf life', 'Recipes']

export default function Admin() {
  const [stats, setStats] = useState(null)
  const [tab, setTab] = useState(TABS[0])
  const [ings, setIngs] = useState([])
  const [recipes, setRecipes] = useState([])
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const [toast, setToast] = useState('')

  const load = () =>
    Promise.all([api.adminStats(), api.ingredients(), api.recipes()]).then(([s, i, r]) => {
      setStats(s)
      setIngs(i)
      setRecipes([...r])
    })
  useEffect(() => {
    load()
  }, [])

  return (
    <div>
      <PageHeader title="Admin" subtitle="Shelf lives and recipes that everyone sees." />

      {stats && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Users" value={stats.users} icon={Users} tone="ink" />
          <Stat label="Recipes" value={stats.recipes} icon={BookOpen} tone="leaf" />
          <Stat label="Food used / wasted" value={`${stats.kgCooked.toFixed(0)} / ${stats.kgWasted.toFixed(0)} kg`} sub="all users, all time" tone="turmeric" />
          <Stat label="Barcodes known" value={stats.barcodes} sub="product list, Open Food Facts and codes users added" icon={Barcode} tone="tomato" />
        </div>
      )}

      <div className="mt-6 flex gap-1 border-b border-line">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold ${tab === t ? 'border-leaf-700 text-leaf-900' : 'border-transparent text-ink-soft hover:text-ink'}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === 'Shelf life' && (
        <div className="card mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-soft">
                <th className="px-4 py-3">Ingredient</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-2 py-3">Room (days)</th>
                <th className="px-2 py-3">Fridge</th>
                <th className="px-2 py-3">Freezer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {ings.map((i) => (
                <tr key={i.id}>
                  <td className="px-4 py-2 font-semibold">{i.emoji} {i.name}</td>
                  <td className="px-4 py-2 text-ink-soft">{i.category}</td>
                  {['room', 'fridge', 'freezer'].map((k) => (
                    <td key={k} className="px-2 py-1.5">
                      <input
                        type="number"
                        min="0"
                        className="input w-20 py-1.5"
                        defaultValue={i.shelf[k]}
                        aria-label={`${i.name} ${k} shelf life in days`}
                        onBlur={async (e) => {
                          const v = Number(e.target.value)
                          if (v === i.shelf[k]) return
                          if (e.target.value === '' || !Number.isInteger(v) || v < 0 || v > 3650) {
                            e.target.value = i.shelf[k]
                            return setToast('Use a whole number of days')
                          }
                          await api.adminUpdateShelf(i.id, { ...i.shelf, [k]: v })
                          setToast(`${i.name} updated`)
                          load()
                        }}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'Recipes' && (
        <div className="mt-4">
          <div className="mb-3 flex justify-end">
            <button className="btn-primary" onClick={() => setAdding(true)}>
              <Plus size={16} /> Add recipe
            </button>
          </div>
          <ul className="card divide-y divide-line">
            {recipes.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{r.title}</div>
                  <div className="truncate text-xs text-ink-faint">
                    {r.cuisine} · {r.time} min · {r.ingredients.map(([id]) => ingredientById[id]?.name).join(', ')}
                  </div>
                </div>
                <button
                  className="btn-ghost p-2 hover:bg-tomato-50 hover:text-tomato-600"
                  aria-label={`Delete ${r.title}`}
                  onClick={() => setDeleting(r)}
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Modal open={adding} onClose={() => setAdding(false)} title="Add recipe" wide>
        <RecipeForm
          onCancel={() => setAdding(false)}
          onSubmit={async (r) => {
            await api.adminAddRecipe(r)
            setAdding(false)
            setToast('Recipe added')
            load()
          }}
        />
      </Modal>
      <Modal open={!!deleting} onClose={() => setDeleting(null)} title={`Delete ${deleting?.title || ''}?`}>
        <p className="text-sm text-ink-soft">It disappears from the recipe book for everyone, including people who saved it. This can’t be undone.</p>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setDeleting(null)}>Cancel</button>
          <button
            className="btn-danger"
            onClick={async () => {
              await api.adminDeleteRecipe(deleting.id)
              setDeleting(null)
              setToast('Recipe removed')
              load()
            }}
          >
            <Trash2 size={16} /> Delete recipe
          </button>
        </div>
      </Modal>
      <Toast message={toast} onDone={() => setToast('')} />
    </div>
  )
}

function RecipeForm({ onSubmit, onCancel }) {
  const [f, setF] = useState({ title: '', cuisine: 'Indian', time: 20, difficulty: 'Easy', serves: 2, steps: '' })
  const [rows, setRows] = useState([['tomato', 2, 'pieces']])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit({
          ...f,
          time: Number(f.time),
          serves: Number(f.serves),
          diet: [],
          ingredients: rows.map(([id, q, u]) => [id, Number(q), u]),
          steps: f.steps.split('\n').map((s) => s.trim()).filter(Boolean),
        })
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="rt">Title</label>
          <input id="rt" className="input" value={f.title} onChange={set('title')} required />
        </div>
        <div>
          <label className="label" htmlFor="rc">Cuisine</label>
          <input id="rc" className="input" value={f.cuisine} onChange={set('cuisine')} />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="label" htmlFor="rtm">Min</label>
            <input id="rtm" type="number" min="1" max="600" required className="input" value={f.time} onChange={set('time')} />
          </div>
          <div>
            <label className="label" htmlFor="rs">Serves</label>
            <input id="rs" type="number" min="1" max="20" required className="input" value={f.serves} onChange={set('serves')} />
          </div>
          <div>
            <label className="label" htmlFor="rd">Level</label>
            <select id="rd" className="input px-2" value={f.difficulty} onChange={set('difficulty')}>
              <option>Easy</option>
              <option>Medium</option>
              <option>Hard</option>
            </select>
          </div>
        </div>
      </div>
      <div>
        <span className="label">Ingredients</span>
        <div className="space-y-2">
          {rows.map((r, k) => (
            <div key={k} className="flex gap-2">
              <select className="input flex-1" value={r[0]} onChange={(e) => setRows(rows.map((x, j) => (j === k ? [e.target.value, x[1], ingredientById[e.target.value].unit] : x)))} aria-label="Ingredient">
                {INGREDIENTS.map((i) => (
                  <option key={i.id} value={i.id}>{i.name}</option>
                ))}
              </select>
              <input type="number" step="any" min="0.01" required className="input w-20" value={r[1]} onChange={(e) => setRows(rows.map((x, j) => (j === k ? [x[0], e.target.value, x[2]] : x)))} aria-label="Quantity" />
              <span className="w-14 self-center text-xs text-ink-soft">{r[2]}</span>
              <button type="button" className="btn-ghost p-2" onClick={() => setRows(rows.filter((_, j) => j !== k))} aria-label="Remove ingredient">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="btn-ghost mt-2 text-xs" onClick={() => setRows([...rows, ['onion', 1, 'pieces']])}>
          <Plus size={14} /> Ingredient
        </button>
      </div>
      <div>
        <label className="label" htmlFor="rst">Steps (one per line)</label>
        <textarea id="rst" rows={4} className="input" value={f.steps} onChange={set('steps')} required />
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>
        <button className="btn-primary" disabled={rows.length === 0}>Add recipe</button>
      </div>
    </form>
  )
}
