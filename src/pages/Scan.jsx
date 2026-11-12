import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, Camera, Check, ImagePlus, Loader2, Plus, RotateCcw, X } from 'lucide-react'
import { api } from '../lib/api'
import { INGREDIENTS, ingredientById } from '../lib/data'
import { PageHeader } from '../components/ui'

const THRESHOLD = 0.5 // FR3.4

// Photo → ingredient detection → user confirms → saved to inventory (FR3, Use Case 1)
export default function Scan() {
  const nav = useNavigate()
  const fileRef = useRef(null)
  const [stage, setStage] = useState('pick') // pick | detecting | review | saving
  const [preview, setPreview] = useState(null)
  const [rows, setRows] = useState([])
  const [storage, setStorage] = useState('fridge')
  const [model, setModel] = useState('')
  const [drag, setDrag] = useState(false)

  async function handleFile(file) {
    if (!file || !file.type.startsWith('image/')) return
    setPreview(URL.createObjectURL(file))
    setStage('detecting')
    const res = await api.detect(file)
    setModel(res.model)
    setRows(
      res.detections.map((d, k) => ({
        key: k,
        ingredientId: d.ingredientId,
        confidence: d.confidence,
        keep: d.confidence >= THRESHOLD,
        quantity: ingredientById[d.ingredientId]?.unit === 'pieces' ? 2 : ingredientById[d.ingredientId]?.unit === 'bunch' ? 1 : 250,
        unit: ingredientById[d.ingredientId]?.unit || 'pieces',
      })),
    )
    setStage('review')
  }

  const update = (key, patch) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const kept = rows.filter((r) => r.keep)

  async function save() {
    setStage('saving')
    await api.addItems(kept.map((r) => ({ ingredientId: r.ingredientId, quantity: r.quantity, unit: r.unit, storage, source: 'photo' })))
    nav('/app/inventory')
  }

  function reset() {
    setStage('pick')
    setPreview(null)
    setRows([])
  }

  return (
    <div>
      <PageHeader title="Scan groceries" subtitle="Take a photo of what you bought. We’ll find the ingredients and set expiry dates." />

      {stage === 'pick' && (
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDrag(true)
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDrag(false)
            handleFile(e.dataTransfer.files?.[0])
          }}
          className={`card flex flex-col items-center border-2 border-dashed px-6 py-14 text-center transition ${drag ? 'border-leaf-500 bg-leaf-50' : 'border-line'}`}
        >
          <div className="grid h-16 w-16 place-items-center rounded-2xl bg-leaf-700 text-cream">
            <Camera size={28} />
          </div>
          <h2 className="mt-5 text-xl font-bold">Lay your groceries out and snap a photo</h2>
          <p className="mt-2 max-w-md text-sm text-ink-soft">Good light, items spread out, one photo per bag works best. You’ll be able to fix anything we get wrong.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <button className="btn-primary px-5 py-3" onClick={() => fileRef.current?.click()}>
              <ImagePlus size={18} /> Take or choose photo
            </button>
          </div>
          <p className="mt-3 hidden text-xs text-ink-faint sm:block">or drop an image here</p>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
        </div>
      )}

      {stage !== 'pick' && (
        <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
          <div className="card relative overflow-hidden p-2">
            <img src={preview} alt="Your groceries" className="max-h-[420px] w-full rounded-xl object-cover" />
            {stage === 'detecting' && (
              <div className="absolute inset-2 grid place-items-center rounded-xl bg-leaf-900/50 backdrop-blur-[2px]">
                <div className="flex items-center gap-2 rounded-xl bg-paper px-4 py-2.5 text-sm font-semibold">
                  <Loader2 size={16} className="animate-spin text-leaf-700" /> Finding ingredients…
                </div>
              </div>
            )}
          </div>

          {stage === 'detecting' ? (
            <div className="card space-y-3 p-5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-xl bg-cream" />
              ))}
            </div>
          ) : (
            <div className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">We found {rows.length} item{rows.length !== 1 && 's'}</h2>
                  <p className="text-xs text-ink-faint">Model: {model}. Untick anything that’s wrong.</p>
                </div>
                <button className="btn-ghost -mr-2 px-2 text-xs" onClick={reset}>
                  <RotateCcw size={14} /> Retake
                </button>
              </div>

              <ul className="mt-4 space-y-2">
                {rows.map((r) => {
                  const ing = ingredientById[r.ingredientId]
                  const low = r.confidence < THRESHOLD
                  return (
                    <li key={r.key} className={`rounded-xl border p-3 transition ${r.keep ? (low ? 'border-turmeric-500 bg-turmeric-50/50' : 'border-leaf-300 bg-leaf-50/50') : 'border-line opacity-60'}`}>
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => update(r.key, { keep: !r.keep })}
                          className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 ${r.keep ? 'border-leaf-700 bg-leaf-700 text-cream' : 'border-line bg-paper'}`}
                          aria-label={r.keep ? `Exclude ${ing?.name}` : `Include ${ing?.name}`}
                          aria-pressed={r.keep}
                        >
                          {r.keep && <Check size={14} strokeWidth={3} />}
                        </button>
                        <span className="text-xl" aria-hidden="true">{ing?.emoji}</span>
                        <select
                          value={r.ingredientId}
                          onChange={(e) => update(r.key, { ingredientId: e.target.value, unit: ingredientById[e.target.value].unit, confidence: 1, keep: true })}
                          className="min-w-0 flex-1 truncate rounded-lg border-0 bg-transparent py-1 text-sm font-semibold focus:ring-2 focus:ring-leaf-100"
                          aria-label="Ingredient"
                        >
                          {INGREDIENTS.map((i) => (
                            <option key={i.id} value={i.id}>
                              {i.name}
                            </option>
                          ))}
                        </select>
                        <span className={`chip shrink-0 ${low ? 'bg-turmeric-100 text-turmeric-600' : 'bg-leaf-100 text-leaf-700'}`} title="Model confidence">
                          {r.confidence >= 1 ? 'You set' : `${Math.round(r.confidence * 100)}%`}
                        </span>
                      </div>
                      {low && r.confidence < 1 && (
                        <p className="ml-9 mt-1.5 flex items-center gap-1 text-xs font-medium text-turmeric-600">
                          <AlertTriangle size={12} /> Not sure about this one. Confirm or change it.
                        </p>
                      )}
                      {r.keep && (
                        <div className="ml-9 mt-2 flex items-center gap-2">
                          <input type="number" min="0" step="any" value={r.quantity} onChange={(e) => update(r.key, { quantity: e.target.value })} className="input w-20 py-1.5" aria-label="Quantity" />
                          <span className="text-sm text-ink-soft">{r.unit}</span>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>

              <button
                className="btn-ghost mt-2 w-full border border-dashed border-line text-xs"
                onClick={() => setRows((rs) => [...rs, { key: Date.now(), ingredientId: 'onion', confidence: 1, keep: true, quantity: 1, unit: 'pieces' }])}
              >
                <Plus size={14} /> Add something we missed
              </button>

              <fieldset className="mt-5">
                <legend className="label">All of these go in the</legend>
                <div className="grid grid-cols-3 gap-2">
                  {['room', 'fridge', 'freezer'].map((s) => (
                    <button key={s} onClick={() => setStorage(s)} aria-pressed={storage === s} className={`rounded-xl border px-3 py-2 text-sm font-semibold capitalize ${storage === s ? 'border-leaf-700 bg-leaf-700 text-cream' : 'border-line text-ink-soft hover:border-leaf-300'}`}>
                      {s}
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="mt-5 flex gap-2">
                <button className="btn-ghost" onClick={reset}>
                  <X size={16} /> Cancel
                </button>
                <button className="btn-primary flex-1" disabled={kept.length === 0 || stage === 'saving'} onClick={save}>
                  {stage === 'saving' ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                  Add {kept.length} to kitchen
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <p className="mt-6 text-xs text-ink-faint">
        Milestone 1 note: detection is simulated in the browser. In Milestone 3 the photo is sent to the YOLOv8 model on the server (POST /api/vision/detect).
      </p>
    </div>
  )
}
