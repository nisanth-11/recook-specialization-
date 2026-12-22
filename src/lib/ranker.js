// Expiry-aware recipe ranker — client-side copy of SRS Section 4.3.
// In the final system this runs in the FastAPI backend; the formulas are kept identical
// so the front end can be switched over without changing what users see.
//
//   M(r) = |ingredients(r) ∩ I| / |ingredients(r)|                (match score)
//   U(r) = mean urgency of inventory items recipe r uses           (urgency score)
//   urgency(item) = clip(1 - daysLeft / totalShelfLife, 0, 1)
//   S(r) = α·M(r) + (1-α)·U(r),  α = 0.6

import { INGREDIENTS, ingredientById } from './data'

export const ALPHA = 0.6
const DAY = 24 * 60 * 60 * 1000

export function today() {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

export function toISO(d) {
  const x = new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}

export function addDays(date, n) {
  const d = new Date(date)
  d.setDate(d.getDate() + n)
  return d
}

export function daysLeft(expiryISO) {
  const e = new Date(expiryISO + 'T00:00:00')
  return Math.round((e - today()) / DAY)
}

// Shelf-life estimator (SRS 4.2): expiry = purchase date + reference shelf life for the storage type.
export function estimateExpiry(ingredientId, storage, purchaseISO, shelfTable) {
  const ing = (shelfTable && shelfTable[ingredientId]) || ingredientById[ingredientId]
  const days = ing?.shelf?.[storage] ?? 7
  return toISO(addDays(new Date(purchaseISO + 'T00:00:00'), days))
}

export function itemUrgency(item) {
  const purchase = new Date(item.purchaseDate + 'T00:00:00')
  const expiry = new Date(item.expiryDate + 'T00:00:00')
  const total = Math.max(1, Math.round((expiry - purchase) / DAY))
  const left = daysLeft(item.expiryDate)
  return Math.min(1, Math.max(0, 1 - left / total))
}

export function urgencyLevel(left) {
  if (left < 0) return 'expired'
  if (left <= 1) return 'critical'
  if (left <= 3) return 'soon'
  return 'fresh'
}

// --- Ingredient name matching -------------------------------------------------
// Stand-in for the sentence-embedding matcher in the SRS: normalises the text and checks
// canonical names + regional aliases (e.g. "thakkali" → tomato).
const norm = (s) => s.toLowerCase().trim().replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ')
const singular = (s) => s.replace(/(ies)$/, 'y').replace(/(oes)$/, 'o').replace(/s$/, '')

// exact: only whole names count, so "tomato ketchup" isn't taken for tomato.
export function resolveIngredient(text, { exact = false } = {}) {
  const q = singular(norm(text))
  if (!q) return null
  let best = null
  for (const ing of INGREDIENTS) {
    const names = [ing.name, ...ing.aliases].map((n) => singular(norm(n)))
    if (names.includes(q)) return ing
    if (!exact && !best && names.some((n) => n.startsWith(q) || q.startsWith(n))) best = ing
  }
  return best
}

// --- Diet filter (FR5.3) ------------------------------------------------------
const MEAT = ['chicken']
const EGG = ['egg']
const DAIRY = ['milk', 'curd', 'paneer', 'butter']
const ROOT = ['onion', 'potato', 'garlic', 'ginger', 'carrot']

export function dietConflicts(recipe, prefs = []) {
  const ids = recipe.ingredients.map(([id]) => id)
  const has = (list) => ids.some((id) => list.includes(id))
  const reasons = []
  if ((prefs.includes('vegetarian') || prefs.includes('vegan') || prefs.includes('jain')) && has(MEAT)) reasons.push('meat')
  if ((prefs.includes('egg-free') || prefs.includes('vegan') || prefs.includes('jain')) && has(EGG)) reasons.push('egg')
  if (prefs.includes('vegan') && has(DAIRY)) reasons.push('dairy')
  if (prefs.includes('jain') && has(ROOT)) reasons.push('root vegetables')
  return reasons
}

// --- Ranking ------------------------------------------------------------------
export function rankRecipes(recipes, inventory, { prefs = [], alpha = ALPHA, includeUnmatched = false } = {}) {
  const usable = inventory.filter((i) => daysLeft(i.expiryDate) >= 0 && i.quantity > 0)
  const byIng = {}
  for (const item of usable) {
    // if the same ingredient is stored twice, the more urgent one counts
    const u = itemUrgency(item)
    if (!byIng[item.ingredientId] || u > byIng[item.ingredientId].u) byIng[item.ingredientId] = { item, u }
  }

  return recipes
    .filter((r) => dietConflicts(r, prefs).length === 0)
    .map((r) => {
      const ids = r.ingredients.map(([id]) => id)
      const have = ids.filter((id) => byIng[id])
      const missing = ids.filter((id) => !byIng[id])
      const M = have.length / ids.length
      const U = have.length ? have.reduce((s, id) => s + byIng[id].u, 0) / have.length : 0
      const S = alpha * M + (1 - alpha) * U
      const rescues = have
        .filter((id) => daysLeft(byIng[id].item.expiryDate) <= 3)
        .map((id) => ({ id, left: daysLeft(byIng[id].item.expiryDate) }))
        .sort((a, b) => a.left - b.left)
      return { ...r, match: M, urgency: U, score: S, have, missing, rescues }
    })
    .filter((r) => includeUnmatched || r.have.length > 0)
    .sort((a, b) => b.score - a.score)
}

// --- Units → kg for the impact dashboard -------------------------------------
export function toKg(ingredientId, quantity, unit) {
  const ing = ingredientById[ingredientId]
  if (unit === 'g' || unit === 'ml') return quantity / 1000
  if (unit === 'kg' || unit === 'l') return quantity
  return (quantity * (ing?.gPerUnit ?? 100)) / 1000
}

// Use stock for a recipe → [amount taken in haveUnit, amount still needed in needUnit]
export function takeFromStock(ingredientId, have, haveUnit, need, needUnit) {
  if (haveUnit === needUnit) {
    const take = Math.min(have, need)
    return [take, need - take]
  }
  const haveKg = toKg(ingredientId, have, haveUnit)
  const needKg = toKg(ingredientId, need, needUnit)
  if (haveKg <= needKg) return [have, need * (1 - haveKg / needKg)]
  return [(have * needKg) / haveKg, 0]
}

// '1 piece', '2 pieces'. Units that don't change (g, ml, kg) pass through.
const SINGULAR = { pieces: 'piece', cloves: 'clove', portions: 'portion' }
export const unitLabel = (quantity, unit) => (Number(quantity) === 1 && SINGULAR[unit]) || unit
