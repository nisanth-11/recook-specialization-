import { Link } from 'react-router-dom'
import { Clock, Heart } from 'lucide-react'
import { ingredientById } from '../lib/data'

export default function RecipeCard({ r, fav, onFav, compact = false }) {
  const pct = Math.round(r.match * 100)
  return (
    <div className="card group flex flex-col p-4 transition hover:border-leaf-300 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-faint">
            {r.ai && <span className="chip bg-leaf-50 normal-case tracking-normal text-leaf-700">✨ AI</span>}
            {r.cuisine}
          </div>
          <Link to={`/app/recipes/${r.id}`} className="mt-0.5 block font-display text-lg font-bold leading-snug text-ink group-hover:text-leaf-700">
            {r.title}
          </Link>
        </div>
        {onFav && (
          <button onClick={() => onFav(r.id)} className={`btn-ghost -mr-2 -mt-1 p-2 ${fav ? 'text-tomato-500' : ''}`} aria-label={fav ? 'Remove from favourites' : 'Save to favourites'} aria-pressed={fav}>
            <Heart size={18} fill={fav ? 'currentColor' : 'none'} />
          </button>
        )}
      </div>

      {r.rescues.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-tomato-600">Rescues</span>
          {r.rescues.slice(0, 3).map((x) => (
            <span key={x.id} className="chip bg-tomato-50 text-tomato-600">
              {ingredientById[x.id]?.emoji} {ingredientById[x.id]?.name}
            </span>
          ))}
        </div>
      )}

      <div className="mt-4">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span className="text-ink-soft">You have {r.have.length}/{r.ingredients.length}</span>
          <span className="text-leaf-700">{pct}% match</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
          <div className="h-full bg-leaf-500" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {!compact && r.missing.length > 0 && (
        <p className="mt-3 text-xs text-ink-soft">
          <span className="font-semibold">Need:</span> {r.missing.map((id) => ingredientById[id]?.name).join(', ')}
        </p>
      )}

      <div className="mt-auto flex items-center gap-3 pt-4 text-xs text-ink-faint">
        <span className="inline-flex items-center gap-1">
          <Clock size={13} /> {r.time} min
        </span>
        <span>· {r.difficulty}</span>
        <span className="ml-auto font-semibold text-ink-soft" title="Score = 0.6 × match + 0.4 × urgency">
          Score {r.score.toFixed(2)}
        </span>
      </div>
    </div>
  )
}
