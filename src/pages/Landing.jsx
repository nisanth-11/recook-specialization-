import { Link } from 'react-router-dom'
import { ArrowRight, Bell, ScanBarcode, ChefHat, Leaf, Recycle, Sparkles } from 'lucide-react'
import Logo from '../components/Logo'
import { useAuth } from '../lib/auth'

const STEPS = [
  { icon: ScanBarcode, title: 'Scan your groceries', body: 'Scan a packet’s barcode and ReCook fills in the details, or type loose items in. Each one gets an estimated expiry date.' },
  { icon: Bell, title: 'Get nudged before they spoil', body: 'Your kitchen is sorted by what expires first, and you get a reminder a couple of days before something goes off.' },
  { icon: ChefHat, title: 'Cook what needs using', body: 'Recipes are ranked by what you already have and how soon it expires, so the wilting coriander gets used first.' },
]

const SAMPLE = [
  { e: '🌿', n: 'Coriander', d: 'Use today', c: 'bg-tomato-50 text-tomato-600' },
  { e: '🍅', n: 'Tomato ×4', d: '1 day left', c: 'bg-tomato-50 text-tomato-600' },
  { e: '🍚', n: 'Leftover rice', d: '1 day left', c: 'bg-tomato-50 text-tomato-600' },
  { e: '🍌', n: 'Banana ×3', d: '2 days left', c: 'bg-turmeric-50 text-turmeric-600' },
  { e: '🧅', n: 'Onion ×5', d: '16 days left', c: 'bg-leaf-50 text-leaf-700' },
]

export default function Landing() {
  const { user } = useAuth()
  const cta = user ? '/app' : '/register'

  return (
    <div className="min-h-screen overflow-x-hidden">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Logo />
        <nav className="flex items-center gap-2">
          {user ? (
            <Link to="/app" className="btn-primary">
              Open app <ArrowRight size={16} />
            </Link>
          ) : (
            <>
              <Link to="/login" className="btn-ghost">
                Log in
              </Link>
              <Link to="/register" className="btn-primary">
                Get started
              </Link>
            </>
          )}
        </nav>
      </header>

      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-8 sm:px-6 lg:grid-cols-[1.1fr_.9fr] lg:pt-16">
        <div>
          <span className="chip bg-leaf-100 text-leaf-900">
            <Sparkles size={13} /> AI for SDG 12.3
          </span>
          <h1 className="mt-5 text-4xl font-extrabold leading-[1.05] text-leaf-900 sm:text-5xl lg:text-6xl">
            Cook what you have.
            <br />
            <span className="text-tomato-500">Waste</span> what you don’t.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-ink-soft">
            ReCook keeps track of your kitchen, tells you what’s about to spoil, and suggests recipes that use it up, so less food ends up in the bin.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to={cta} className="btn-primary px-5 py-3 text-base">
              Start saving food <ArrowRight size={18} />
            </Link>
            {!user && (
              <Link to="/login" state={{ demo: true }} className="btn-secondary px-5 py-3 text-base">
                Try the demo
              </Link>
            )}
          </div>
        </div>

        {/* Product preview */}
        <div className="relative">
          <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-leaf-100/60 blur-2xl" />
          <div className="card rotate-[-1.5deg] p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-display text-lg font-bold text-leaf-900">Use these first</span>
              <span className="chip bg-tomato-50 text-tomato-600">4 expiring</span>
            </div>
            <ul className="divide-y divide-line">
              {SAMPLE.map((s) => (
                <li key={s.n} className="flex items-center gap-3 py-2.5">
                  <span className="text-xl">{s.e}</span>
                  <span className="flex-1 text-sm font-semibold">{s.n}</span>
                  <span className={`chip ${s.c}`}>{s.d}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="card absolute -bottom-8 -right-2 w-56 rotate-[2deg] p-4 sm:-right-6">
            <div className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Top pick</div>
            <div className="mt-1 font-display text-lg font-bold">Tomato Rice</div>
            <div className="mt-1 text-xs text-ink-soft">Uses tomato, rice & coriander before they spoil</div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
              <div className="h-full w-[92%] bg-leaf-500" />
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="border-y border-line bg-paper">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="text-3xl font-extrabold text-leaf-900">How it works</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <div key={s.title} className="rounded-2xl border border-line p-6">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-leaf-700 text-cream">
                    <s.icon size={20} />
                  </span>
                  <span className="font-display text-sm font-bold text-ink-faint">0{i + 1}</span>
                </div>
                <h3 className="mt-4 text-lg font-bold">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SDG */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <h2 className="text-3xl font-extrabold text-leaf-900">Why it matters</h2>
            <p className="mt-4 text-ink-soft">
              Households are the biggest source of food waste worldwide. Most of it isn’t careless: we forget what’s in the fridge, miss an expiry date, or don’t know what to make with half a bunch of spinach.
            </p>
            <p className="mt-3 text-ink-soft">
              UN Sustainable Development Goal target 12.3 aims to halve per-capita food waste at the consumer level by 2030. ReCook works where that waste happens: in your kitchen.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {[
              { n: '12', t: 'Responsible consumption', b: 'Use food fully before buying more', i: Recycle, c: 'bg-turmeric-500' },
              { n: '2', t: 'Zero hunger', b: 'Make every rupee of groceries count', i: ChefHat, c: 'bg-tomato-500' },
              { n: '13', t: 'Climate action', b: 'See the CO₂e you avoid each month', i: Leaf, c: 'bg-leaf-700' },
            ].map((g) => (
              <div key={g.n} className="card flex gap-4 p-5 xl:flex-col xl:gap-3">
                <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl font-display text-lg font-extrabold text-white ${g.c}`}>{g.n}</span>
                <div>
                  <div className="font-bold">SDG {g.n}: {g.t}</div>
                  <div className="mt-0.5 text-sm text-ink-soft">{g.b}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-leaf-900 p-8 sm:flex-row sm:items-center sm:p-10">
          <div>
            <h2 className="text-2xl font-extrabold text-cream sm:text-3xl">Start with what’s in your fridge tonight.</h2>
            <p className="mt-2 text-leaf-100">Free, works on your phone, no app store needed.</p>
          </div>
          <Link to={cta} className="btn shrink-0 bg-cream px-5 py-3 text-base text-leaf-900 hover:bg-white">
            Get started <ArrowRight size={18} />
          </Link>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-sm text-ink-faint sm:flex-row sm:justify-between sm:px-6">
          <span>ReCook · BCA Specialization Project · CHRIST (Deemed to be University)</span>
          <span>Nisanth V S · Dhayaa V · Nandan H P Setty</span>
        </div>
      </footer>
    </div>
  )
}
