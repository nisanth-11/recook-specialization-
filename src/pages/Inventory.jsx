import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Pencil, Plus, ScanLine, Search, Trash2, Refrigerator } from 'lucide-react'
import { api } from '../lib/api'
import { daysLeft, itemUrgency, unitLabel } from '../lib/ranker'
import { EmptyState, ExpiryBadge, Modal, PageHeader, Toast, UrgencyBar } from '../components/ui'
import ItemForm from '../components/ItemForm'
import LeftoverPanel, { LeftoverIdeas } from '../components/Leftovers'

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'soon', label: 'Expiring soon' },
  { id: 'fridge', label: 'Fridge' },
  { id: 'room', label: 'Room' },
  { id: 'freezer', label: 'Freezer' },
  { id: 'expired', label: 'Check these' },
]
const REASONS = [
  { id: 'expired', label: 'Expired', hint: 'Went past its date' },
  { id: 'spoiled', label: 'Spoiled', hint: 'Mould, smell, gone bad early' },
  { id: 'leftover', label: 'Leftover', hint: 'Cooked too much' },
]

export default function Inventory() {
  const [params, setParams] = useSearchParams()
  const [items, setItems] = useState(null)
  const [filter, setFilter] = useState(params.get('filter') || 'all')
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(params.get('add') === '1')
  const [editing, setEditing] = useState(null)
  const [discarding, setDiscarding] = useState(null)
  const [toast, setToast] = useState('')

  const refresh = () => api.inventory().then(setItems)
  useEffect(() => {
    refresh()
  }, [])

  const counts = useMemo(() => {
    const c = { all: 0, soon: 0, fridge: 0, room: 0, freezer: 0, expired: 0 }
    for (const i of items || []) {
      const l = daysLeft(i.expiryDate)
      if (l < 0) c.expired++
      else if (i.ingredientId === 'leftover-dish') continue
      else {
        c.all++
        c[i.storage]++
        if (l <= 3) c.soon++
      }
    }
    return c
  }, [items])

  const visible = (items || []).filter((i) => {
    const l = daysLeft(i.expiryDate)
    if (q && !i.name.toLowerCase().includes(q.toLowerCase())) return false
    if (filter === 'expired') return l < 0
    if (l < 0) return false // FR6.3: past-date items live in "Check these", not the main list
    if (i.ingredientId === 'leftover-dish') return false // shown in the Leftovers section
    if (filter === 'soon') return l <= 3
    if (['fridge', 'room', 'freezer'].includes(filter)) return i.storage === filter
    return true
  })

  function closeAdd() {
    setAdding(false)
    if (params.get('add')) setParams({})
  }

  return (
    <div>
      <PageHeader
        title="Your kitchen"
        subtitle="Sorted by what expires first."
        action={
          <>
            <Link to="/app/scan" className="btn-secondary">
              <ScanLine size={16} /> Scan
            </Link>
            <button className="btn-primary" onClick={() => setAdding(true)}>
              <Plus size={16} /> Add item
            </button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative md:w-64">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input className="input pl-9" placeholder="Search items" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search items" />
        </div>
        <div className="-mx-4 no-scrollbar flex gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" role="tablist">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold transition ${filter === f.id ? (f.id === 'expired' ? 'bg-ink text-cream' : 'bg-leaf-700 text-cream') : 'bg-paper text-ink-soft ring-1 ring-line hover:ring-leaf-300'}`}
            >
              {f.label}
              <span className="ml-1.5 opacity-70">{counts[f.id]}</span>
            </button>
          ))}
        </div>
      </div>

      {items && filter !== 'expired' && !q && (
        <LeftoverPanel
          items={items.filter((i) => i.ingredientId === 'leftover-dish' && daysLeft(i.expiryDate) >= 0)}
          onChange={refresh}
          onDiscard={setDiscarding}
          onToast={setToast}
        />
      )}

      {filter === 'expired' && visible.length > 0 && (
        <p className="mb-3 rounded-xl bg-turmeric-50 px-4 py-3 text-sm text-turmeric-600">
          These are past their date. Many foods are still fine for a while after, so look and smell before throwing them away. If something has gone bad, log it as discarded so your impact numbers stay honest.
        </p>
      )}

      {items === null ? (
        <div className="card h-64 animate-pulse" />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Refrigerator}
          title={items.length === 0 ? 'Your kitchen is empty' : 'Nothing here'}
          body={items.length === 0 ? 'Add what you bought today. Scanning a barcode is the quickest way.' : 'No items match this filter.'}
          action={items.length === 0 && <button className="btn-primary" onClick={() => setAdding(true)}><Plus size={16} /> Add your first item</button>}
        />
      ) : (
        <ul className="card divide-y divide-line">
          {visible.map((i) => (
            <li key={i.id} className="flex items-center gap-3 px-4 py-3 sm:gap-4 sm:px-5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cream text-xl" aria-hidden="true">{i.emoji}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold">{i.name}</span>
                  {(i.source === 'barcode' || i.source === 'photo') && <span className="chip bg-leaf-50 px-1.5 py-0 text-[10px] text-leaf-700">scanned</span>}
                </div>
                <div className="text-xs text-ink-faint">
                  {i.quantity} {unitLabel(i.quantity, i.unit)} · {i.storage} · bought {new Date(i.purchaseDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="w-full max-w-[14rem]">
                    <UrgencyBar value={itemUrgency(i)} />
                  </div>
                  <span className="sm:hidden">
                    <ExpiryBadge expiryDate={i.expiryDate} />
                  </span>
                </div>
              </div>
              <span className="hidden sm:inline-flex">
                <ExpiryBadge expiryDate={i.expiryDate} />
              </span>
              <div className="flex shrink-0 gap-0.5">
                <button className="btn-ghost p-2" onClick={() => setEditing(i)} aria-label={`Edit ${i.name}`}>
                  <Pencil size={16} />
                </button>
                <button className="btn-ghost p-2 hover:bg-tomato-50 hover:text-tomato-600" onClick={() => setDiscarding(i)} aria-label={`Throw away ${i.name}`}>
                  <Trash2 size={16} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal open={adding} onClose={closeAdd} title="Add to your kitchen">
        <ItemForm
          onCancel={closeAdd}
          onSubmit={async (data) => {
            await api.addItems([data])
            closeAdd()
            setToast('Added to your kitchen')
            refresh()
          }}
        />
      </Modal>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={`Edit ${editing?.name || ''}`}>
        {editing && (
          <ItemForm
            initial={editing}
            submitLabel="Save changes"
            onCancel={() => setEditing(null)}
            onSubmit={async (data) => {
              await api.updateItem(editing.id, data)
              setEditing(null)
              setToast('Saved')
              refresh()
            }}
          />
        )}
        {editing && (
          <button
            className="mt-4 w-full text-center text-xs font-semibold text-ink-faint hover:text-tomato-600"
            onClick={async () => {
              await api.deleteItem(editing.id)
              setEditing(null)
              setToast('Removed (not counted as waste)')
              refresh()
            }}
          >
            Remove without logging. I added this by mistake.
          </button>
        )}
      </Modal>

      <Modal open={!!discarding} onClose={() => setDiscarding(null)} title={`Throw away ${discarding?.name || ''}?`}>
        <p className="mb-4 text-sm text-ink-soft">This is logged as food waste on your impact dashboard. Why is it being thrown away?</p>
        <div className="space-y-2">
          {REASONS.map((r) => (
            <button
              key={r.id}
              className="flex w-full items-center justify-between rounded-xl border border-line px-4 py-3 text-left transition hover:border-tomato-500 hover:bg-tomato-50"
              onClick={async () => {
                await api.discardItem(discarding.id, r.id)
                setDiscarding(null)
                setToast('Logged as waste')
                refresh()
              }}
            >
              <span>
                <span className="block text-sm font-semibold">{r.label}</span>
                <span className="text-xs text-ink-faint">{r.hint}</span>
              </span>
              <Trash2 size={16} className="text-tomato-500" />
            </button>
          ))}
        </div>
        {discarding?.ingredientId === 'leftover-dish' && daysLeft(discarding.expiryDate) >= 0 && (
          <div className="mt-5">
            <p className="mb-2 text-sm font-semibold text-leaf-700">Wait, it’s still good. Try one of these:</p>
            <LeftoverIdeas item={discarding} />
          </div>
        )}
        {discarding && discarding.ingredientId !== 'leftover-dish' && daysLeft(discarding.expiryDate) >= 0 && (
          <Link to="/app/recipes" className="mt-4 block rounded-xl bg-leaf-50 px-4 py-3 text-sm font-semibold text-leaf-700 hover:bg-leaf-100">
            Wait, show me recipes that use it →
          </Link>
        )}
      </Modal>

      <Toast message={toast} onDone={() => setToast('')} />
    </div>
  )
}
