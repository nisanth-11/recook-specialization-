import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Camera, Check, CircleHelp, Keyboard, Loader2, PackageSearch, ScanBarcode, X } from 'lucide-react'
import { api } from '../lib/api'
import { ingredientById } from '../lib/data'
import { SAMPLE_CODES } from '../lib/barcodes'
import { toISO, today } from '../lib/ranker'
import { PageHeader } from '../components/ui'
import ItemForm from '../components/ItemForm'

const ROOM_OK = ['onion', 'potato', 'garlic', 'banana', 'tomato', 'lemon']
const defaultStorage = (ingredientId) =>
  ingredientId === 'peas' ? 'freezer'
    : ROOM_OK.includes(ingredientId) || ['Grain', 'Pulse'].includes(ingredientById[ingredientId]?.category) ? 'room'
    : 'fridge'

const cameraSupported = () => typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia

// Barcode → product database → confirm → kitchen. Not found → enter it by hand (FR3, Use Case 1)
export default function Scan() {
  const [code, setCode] = useState('')
  const [stage, setStage] = useState('enter') // enter | camera | looking | found | missing | manual
  const [result, setResult] = useState(null)
  const [added, setAdded] = useState([])
  const [error, setError] = useState('')

  async function lookup(raw) {
    const clean = String(raw).replace(/\D/g, '')
    if (clean.length < 8) return setError('Barcodes are usually 8 to 13 digits. Check the number and try again.')
    setError('')
    setCode(clean)
    setStage('looking')
    const res = await api.lookupBarcode(clean)
    setResult(res)
    setStage(res.found ? 'found' : 'missing')
  }

  function reset() {
    setCode('')
    setResult(null)
    setError('')
    setStage('enter')
  }

  async function add(item, { rememberAs } = {}) {
    await api.addItems([{ ...item, source: rememberAs || result?.found ? 'barcode' : 'manual' }])
    if (rememberAs) await api.saveBarcode(rememberAs, { name: ingredientById[item.ingredientId]?.name, brand: '', ingredientId: item.ingredientId, pack: [item.quantity, item.unit] })
    setAdded((a) => [{ key: Date.now(), name: result?.found ? result.product.name : ingredientById[item.ingredientId]?.name, emoji: ingredientById[item.ingredientId]?.emoji, quantity: item.quantity, unit: item.unit }, ...a])
    reset()
  }

  const product = result?.found ? result.product : null

  return (
    <div>
      <PageHeader title="Scan groceries" subtitle="Scan a packet’s barcode and we’ll fill in the details. No barcode? Add it by hand." />

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="card p-5 sm:p-6">
          {(stage === 'enter' || stage === 'camera') && (
            <>
              {stage === 'camera' ? (
                <CameraScanner onCode={lookup} onClose={() => setStage('enter')} />
              ) : (
                <div className="flex flex-col items-center text-center">
                  <div className="grid h-16 w-16 place-items-center rounded-2xl bg-leaf-700 text-cream">
                    <ScanBarcode size={30} />
                  </div>
                  <h2 className="mt-4 text-xl font-bold">Scan or type the barcode</h2>
                  <p className="mt-1 max-w-sm text-sm text-ink-soft">It’s the striped code on the back of the packet, usually 13 digits.</p>
                  {cameraSupported() && (
                    <button className="btn-primary mt-5 px-5 py-3" onClick={() => setStage('camera')}>
                      <Camera size={18} /> Scan with camera
                    </button>
                  )}
                </div>
              )}

              <form
                className="mt-6"
                onSubmit={(e) => {
                  e.preventDefault()
                  lookup(code)
                }}
              >
                <label className="label" htmlFor="code">Barcode number</label>
                <div className="flex gap-2">
                  <input
                    id="code"
                    inputMode="numeric"
                    autoComplete="off"
                    className="input font-mono"
                    placeholder="e.g. 8900000000017"
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value)
                      setError('')
                    }}
                  />
                  <button className="btn-primary shrink-0" disabled={!code.trim()}>
                    Look up
                  </button>
                </div>
                {error && <p className="mt-2 rounded-lg bg-tomato-50 px-3 py-2 text-sm text-tomato-600">{error}</p>}
              </form>

              <div className="mt-4">
                <p className="text-xs font-semibold text-ink-faint">Try a sample:</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {SAMPLE_CODES.map((s) => (
                    <button key={s.code} className="chip bg-paper text-ink-soft ring-1 ring-line hover:ring-leaf-300" onClick={() => lookup(s.code)}>
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-6 border-t border-line pt-4">
                <button className="btn-secondary w-full" onClick={() => { setResult(null); setStage('manual') }}>
                  <Keyboard size={16} /> No barcode? Add it by hand
                </button>
                <p className="mt-2 text-center text-xs text-ink-faint">For loose vegetables, fruit, herbs and leftovers.</p>
              </div>
            </>
          )}

          {stage === 'looking' && (
            <div className="flex flex-col items-center py-14 text-center">
              <Loader2 size={28} className="animate-spin text-leaf-700" />
              <p className="mt-3 text-sm font-semibold">Looking up {code}…</p>
            </div>
          )}

          {stage === 'found' && product && (
            <div>
              <div className="flex items-start gap-3 rounded-xl bg-leaf-50 p-4">
                <span className="text-3xl" aria-hidden="true">{ingredientById[product.ingredientId]?.emoji}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-leaf-700">
                    <Check size={14} /> {result.source === 'you' ? 'You added this barcode before' : 'Found in product database'}
                  </div>
                  <div className="mt-0.5 font-bold">{product.name}</div>
                  <div className="text-xs text-ink-soft">
                    {product.brand && `${product.brand} · `}
                    {product.pack[0]} {product.pack[1]} · counts as <span className="font-semibold">{ingredientById[product.ingredientId]?.name}</span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-ink-faint">{result.code}</div>
                </div>
              </div>
              <p className="mt-4 mb-3 text-sm text-ink-soft">Check the details, then add it.</p>
              <ItemForm
                key={result.code}
                initial={{
                  ingredientId: product.ingredientId,
                  quantity: product.pack[0],
                  unit: product.pack[1],
                  storage: defaultStorage(product.ingredientId),
                  purchaseDate: toISO(today()),
                  expiryDate: api.estimateExpiry(product.ingredientId, defaultStorage(product.ingredientId), toISO(today())),
                }}
                onSubmit={(item) => add(item)}
                onCancel={reset}
              />
            </div>
          )}

          {stage === 'missing' && (
            <div>
              <div className="flex items-start gap-3 rounded-xl bg-turmeric-50 p-4">
                <PackageSearch size={22} className="mt-0.5 shrink-0 text-turmeric-600" />
                <div>
                  <div className="font-bold">We don’t know this barcode yet</div>
                  <p className="mt-0.5 text-sm text-ink-soft">
                    <span className="font-mono">{result.code}</span> isn’t in the product database. Tell us what it is and we’ll remember it next time.
                  </p>
                </div>
              </div>
              <div className="mt-4">
                <ItemForm key={'m' + result.code} onSubmit={(item) => add(item, { rememberAs: result.code })} onCancel={reset} />
              </div>
            </div>
          )}

          {stage === 'manual' && (
            <div>
              <h2 className="mb-3 text-lg font-bold">Add an item by hand</h2>
              <ItemForm key="manual" onSubmit={(item) => add(item)} onCancel={reset} />
            </div>
          )}
        </div>

        <aside className="space-y-4">
          <div className="card p-5">
            <h2 className="font-bold">Added just now</h2>
            {added.length === 0 ? (
              <p className="mt-2 text-sm text-ink-soft">Items you add show up here. Scan as many as you like, one after another.</p>
            ) : (
              <>
                <ul className="mt-3 space-y-2">
                  {added.map((a) => (
                    <li key={a.key} className="flex items-center gap-2 text-sm">
                      <span aria-hidden="true">{a.emoji}</span>
                      <span className="min-w-0 flex-1 truncate font-semibold">{a.name}</span>
                      <span className="text-ink-soft">{a.quantity} {a.unit}</span>
                    </li>
                  ))}
                </ul>
                <Link to="/app/inventory" className="btn-primary mt-4 w-full">
                  Done, see my kitchen <ArrowRight size={16} />
                </Link>
              </>
            )}
          </div>

          <div className="card flex gap-3 p-5 text-sm text-ink-soft">
            <CircleHelp size={18} className="mt-0.5 shrink-0 text-ink-faint" />
            <p>
              Fresh produce usually has no barcode, so add tomatoes, greens and leftovers by hand. You can type local names like <em>thakkali</em> or <em>palak</em>.
            </p>
          </div>
        </aside>
      </div>

      <p className="mt-6 text-xs text-ink-faint">
        Front-end demo: barcodes are looked up in a small sample database in the browser. Later this will use a public product database (GET /api/products/barcode/&#123;code&#125;).
      </p>
    </div>
  )
}

// Live camera scanning with the browser's built-in BarcodeDetector (Chrome / Android).
function CameraScanner({ onCode, onClose }) {
  const videoRef = useRef(null)
  const onCodeRef = useRef(onCode)
  onCodeRef.current = onCode
  const [msg, setMsg] = useState('Starting camera…')

  useEffect(() => {
    let stream
    let timer
    let stopped = false
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (stopped) return stream.getTracks().forEach((t) => t.stop())
        videoRef.current.srcObject = stream
        await videoRef.current.play()
        setMsg('Point the camera at the barcode')
        // only ask for formats this browser supports (e.g. Chrome on Mac has no upc_a)
        const supported = await window.BarcodeDetector.getSupportedFormats()
        const formats = ['ean_13', 'ean_8', 'upc_a', 'upc_e'].filter((f) => supported.includes(f))
        if (!formats.length) throw new Error('No product barcode formats supported')
        const detector = new window.BarcodeDetector({ formats })
        timer = setInterval(async () => {
          try {
            const codes = await detector.detect(videoRef.current)
            if (codes.length && !stopped) {
              stopped = true
              clearInterval(timer)
              stream.getTracks().forEach((t) => t.stop())
              onCodeRef.current(codes[0].rawValue)
            }
          } catch {
            /* frame not ready yet */
          }
        }, 300)
      } catch {
        setMsg('Couldn’t open the camera. Type the number below instead.')
      }
    })()
    return () => {
      stopped = true
      clearInterval(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  return (
    <div>
      <div className="relative overflow-hidden rounded-xl bg-ink">
        <video ref={videoRef} className="aspect-[4/3] w-full object-cover" muted playsInline />
        <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-tomato-500/80" />
        <button className="absolute right-2 top-2 rounded-full bg-paper/90 p-1.5" onClick={onClose} aria-label="Close camera">
          <X size={16} />
        </button>
      </div>
      <p className="mt-2 text-center text-sm text-ink-soft">{msg}</p>
    </div>
  )
}
