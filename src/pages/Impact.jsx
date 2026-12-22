import { useEffect, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Link } from 'react-router-dom'
import { CloudOff, IndianRupee, Leaf, Trash2 } from 'lucide-react'
import { api } from '../lib/api'
import { ingredientById } from '../lib/data'
import { addDays, today } from '../lib/ranker'
import { EmptyState, PageHeader, Stat } from '../components/ui'

const C = { cooked: '#3E8E50', wasted: '#E2552E', grid: '#E7E2D6', axis: '#8A958D' }
const RANGES = [
  { id: 4, label: '4 weeks' },
  { id: 6, label: '6 weeks' },
  { id: 12, label: '12 weeks' },
]

function TooltipBox({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-line bg-paper px-3 py-2 text-xs shadow-card">
      <div className="mb-1 font-semibold">{label}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-ink-soft">{p.name}</span>
          <span className="ml-auto font-semibold">{Number(p.value).toFixed(2)} kg</span>
        </div>
      ))}
    </div>
  )
}

export default function Impact() {
  const [logs, setLogs] = useState(null)
  const [weeks, setWeeks] = useState(6)

  useEffect(() => {
    api.logs().then(setLogs)
  }, [])

  const data = useMemo(() => {
    const start = addDays(today(), -weeks * 7 + 1)
    const inRange = (logs || []).filter((l) => new Date(l.at) >= start)
    const cooked = inRange.filter((l) => l.action === 'cooked')
    const wasted = inRange.filter((l) => l.action === 'discarded')
    const sum = (arr, f = () => 1) => arr.reduce((s, l) => s + l.quantityKg * f(l), 0)

    const byWeek = Array.from({ length: weeks }, (_, k) => {
      const from = addDays(start, k * 7)
      const to = addDays(from, 7)
      const inW = inRange.filter((l) => new Date(l.at) >= from && new Date(l.at) < to)
      return {
        week: from.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        Cooked: +sum(inW.filter((l) => l.action === 'cooked')).toFixed(2),
        Wasted: +sum(inW.filter((l) => l.action === 'discarded')).toFixed(2),
      }
    })

    const catMap = {}
    for (const l of wasted) {
      const c = ingredientById[l.ingredientId]?.category || 'Other'
      catMap[c] = (catMap[c] || 0) + l.quantityKg
    }
    const byCategory = Object.entries(catMap)
      .map(([category, kg]) => ({ category, kg: +kg.toFixed(2) }))
      .sort((a, b) => b.kg - a.kg)

    const reasonMap = { expired: 0, spoiled: 0, leftover: 0 }
    for (const l of wasted) reasonMap[l.reason] = (reasonMap[l.reason] || 0) + l.quantityKg

    const itemMap = {}
    for (const l of wasted) itemMap[l.ingredientId] = (itemMap[l.ingredientId] || 0) + 1
    const topWasted = Object.entries(itemMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)

    const kgCooked = sum(cooked)
    const kgWasted = sum(wasted)
    return {
      byWeek,
      byCategory,
      reasonMap,
      topWasted,
      kgCooked,
      kgWasted,
      money: sum(cooked, (l) => ingredientById[l.ingredientId]?.price || 0),
      moneyLost: sum(wasted, (l) => ingredientById[l.ingredientId]?.price || 0),
      co2: sum(cooked, (l) => ingredientById[l.ingredientId]?.co2e || 0),
      rate: kgCooked + kgWasted ? kgCooked / (kgCooked + kgWasted) : 0,
      first: byWeek[0],
      last: byWeek[byWeek.length - 1],
    }
  }, [logs, weeks])

  const firstRate = data.first && data.first.Cooked + data.first.Wasted ? data.first.Wasted / (data.first.Cooked + data.first.Wasted) : 0
  const lastRate = data.last && data.last.Cooked + data.last.Wasted ? data.last.Wasted / (data.last.Cooked + data.last.Wasted) : 0
  const totalReasons = Object.values(data.reasonMap).reduce((a, b) => a + b, 0) || 1

  if (logs === null) return <div className="card h-96 animate-pulse" />
  if (logs.length === 0)
    return (
      <div>
        <PageHeader title="Your impact" subtitle="Food you cooked versus food you threw away, from what you’ve logged." />
        <EmptyState icon={Leaf} title="Nothing logged yet" body="Cook a recipe and tap “I cooked this”. Your food saved, money and CO₂e show up here." action={<Link to="/app/recipes" className="btn-primary">Find something to cook</Link>} />
      </div>
    )

  return (
    <div>
      <PageHeader
        title="Your impact"
        subtitle="Food you cooked versus food you threw away, from what you’ve logged."
        action={
          <div className="flex rounded-xl bg-paper p-1 ring-1 ring-line">
            {RANGES.map((r) => (
              <button key={r.id} onClick={() => setWeeks(r.id)} aria-pressed={weeks === r.id} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${weeks === r.id ? 'bg-leaf-700 text-cream' : 'text-ink-soft hover:text-ink'}`}>
                {r.label}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Food used" value={`${data.kgCooked.toFixed(1)} kg`} sub={`${Math.round(data.rate * 100)}% of everything logged`} icon={Leaf} tone="leaf" />
        <Stat label="Food wasted" value={`${data.kgWasted.toFixed(1)} kg`} sub={`≈ ₹${Math.round(data.moneyLost)} thrown away`} icon={Trash2} tone="tomato" />
        <Stat label="Money put to use" value={`₹${Math.round(data.money).toLocaleString('en-IN')}`} sub="estimated grocery value" icon={IndianRupee} tone="turmeric" />
        <Stat label="CO₂e kept useful" value={`${data.co2.toFixed(1)} kg`} sub="estimated, from food used" icon={CloudOff} tone="ink" />
      </div>

      {data.first && data.last && firstRate > 0 && (
        <div className={`mt-4 rounded-2xl px-5 py-4 text-sm font-medium ${lastRate < firstRate ? 'bg-leaf-50 text-leaf-900' : 'bg-turmeric-50 text-turmeric-600'}`}>
          {lastRate < firstRate
            ? `Your waste share went from ${Math.round(firstRate * 100)}% in the first week to ${Math.round(lastRate * 100)}% in the latest week. Keep it up.`
            : `Your waste share is ${Math.round(lastRate * 100)}% this week. Check the “Use these first” list on your home screen daily.`}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section className="card p-5">
          <h2 className="font-bold">Cooked vs wasted, by week</h2>
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byWeek} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={C.grid} />
                <XAxis dataKey="week" tick={{ fontSize: 11, fill: C.axis }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: C.axis }} axisLine={false} tickLine={false} unit=" kg" width={58} />
                <Tooltip content={<TooltipBox />} cursor={{ fill: '#EEF6EF' }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Cooked" stackId="a" fill={C.cooked} radius={[0, 0, 4, 4]} />
                <Bar dataKey="Wasted" stackId="a" fill={C.wasted} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="font-bold">What gets wasted</h2>
          {data.byCategory.length === 0 ? (
            <p className="py-10 text-center text-sm text-ink-soft">Nothing wasted in this period.</p>
          ) : (
            <>
              <ul className="mt-4 space-y-3">
                {data.byCategory.map((c) => (
                  <li key={c.category}>
                    <div className="flex justify-between text-sm">
                      <span className="font-semibold">{c.category}</span>
                      <span className="text-ink-soft">{c.kg} kg</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-line">
                      <div className="h-full rounded-full bg-tomato-500" style={{ width: `${(c.kg / data.byCategory[0].kg) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
              <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-ink-soft">Why</h3>
              <div className="mt-2 flex h-3 overflow-hidden rounded-full">
                <div className="bg-tomato-500" style={{ width: `${(data.reasonMap.expired / totalReasons) * 100}%` }} />
                <div className="bg-turmeric-500" style={{ width: `${(data.reasonMap.spoiled / totalReasons) * 100}%` }} />
                <div className="bg-ink-faint" style={{ width: `${(data.reasonMap.leftover / totalReasons) * 100}%` }} />
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
                <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-tomato-500" />Expired {Math.round((data.reasonMap.expired / totalReasons) * 100)}%</span>
                <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-turmeric-500" />Spoiled {Math.round((data.reasonMap.spoiled / totalReasons) * 100)}%</span>
                <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-ink-faint" />Leftover {Math.round((data.reasonMap.leftover / totalReasons) * 100)}%</span>
              </div>
              {data.topWasted.length > 0 && (
                <p className="mt-5 rounded-xl bg-cream px-3 py-2.5 text-xs text-ink-soft">
                  Most often thrown away: <span className="font-semibold text-ink">{data.topWasted.map(([id]) => ingredientById[id]?.name).join(', ')}</span>. Try buying these in smaller amounts.
                </p>
              )}
            </>
          )}
        </section>
      </div>

      <p className="mt-6 text-xs text-ink-faint">Money and CO₂e figures are estimates based on average Indian retail prices and published per-kg emission factors for each food category.</p>
    </div>
  )
}
