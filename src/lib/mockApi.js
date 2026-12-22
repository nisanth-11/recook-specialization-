// ReCook mock API — runs entirely in the browser (localStorage). Used when VITE_USE_MOCK=true,
// and as the offline demo. src/lib/httpApi.js has the same functions backed by the FastAPI server.
//
// Every function here is async and returns the same shape the FastAPI backend will return,
// so Milestone 2 only needs to swap the body of each function for a fetch() call.
// The comment above each function names the planned endpoint.
//
// For now, data lives in the browser's localStorage so the site is fully usable as a demo.

import { INGREDIENTS, RECIPES, ingredientById } from './data'
import { addDays, daysLeft, estimateExpiry, takeFromStock, toISO, toKg, today } from './ranker'
import { generateMockRecipes } from './recipeAI'
import { MOCK_PRODUCTS } from './barcodes'


const KEY = 'recook.v3' // bump to re-seed browsers holding older demo data
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
const uid = () => Math.random().toString(36).slice(2, 10)

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || null
  } catch {
    return null
  }
}
function save(db) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db))
  } catch {
    /* storage unavailable — keep working in memory */
  }
}

let memory = null
function db() {
  if (!memory) memory = load() || seedDatabase()
  return memory
}
function commit() {
  save(memory)
}

// ---------------------------------------------------------------------------
// Seed data: a demo account with a full kitchen and 6 weeks of history,
// plus 9 dummy pilot households (Milestone 4 = 10 users) so admin stats look real.
// All dummy pilot accounts use the password "demo123".
// ---------------------------------------------------------------------------
const PILOT_USERS = [
  { id: 'u_priya', name: 'Priya Raman', email: 'priya@recook.app', diet: ['vegetarian'], household: 4 },
  { id: 'u_arjun', name: 'Arjun Mehta', email: 'arjun@recook.app', diet: [], household: 1 },
  { id: 'u_kavya', name: 'Kavya Nair', email: 'kavya@recook.app', diet: ['vegetarian', 'egg-free'], household: 3 },
  { id: 'u_rahul', name: 'Rahul Sharma', email: 'rahul@recook.app', diet: [], household: 2 },
  { id: 'u_ananya', name: 'Ananya Iyer', email: 'ananya@recook.app', diet: ['vegan'], household: 2 },
  { id: 'u_vikram', name: 'Vikram Reddy', email: 'vikram@recook.app', diet: [], household: 5 },
  { id: 'u_sneha', name: 'Sneha Patil', email: 'sneha@recook.app', diet: ['vegetarian'], household: 3 },
  { id: 'u_farhan', name: 'Farhan Ali', email: 'farhan@recook.app', diet: [], household: 1 },
  { id: 'u_meera', name: 'Meera Joshi', email: 'meera@recook.app', diet: ['jain', 'vegetarian'], household: 4 },
]

export function seedDatabase() {
  const t = today()
  const demoId = 'u_demo'
  const mkFor = (userId) => (ingredientId, quantity, unit, storage, boughtDaysAgo, overrideLeft) => {
    const purchaseDate = toISO(addDays(t, -boughtDaysAgo))
    const expiryDate =
      overrideLeft !== undefined ? toISO(addDays(t, overrideLeft)) : estimateExpiry(ingredientId, storage, purchaseDate)
    return { id: uid(), userId, ingredientId, quantity, unit, storage, purchaseDate, expiryDate, source: 'manual' }
  }
  const mk = mkFor(demoId)
  const inventory = [
    mk('tomato', 4, 'pieces', 'room', 4),
    mk('coriander', 1, 'bunch', 'fridge', 6),
    mk('spinach', 1, 'bunch', 'fridge', 4),
    mk('cooked-rice', 500, 'g', 'fridge', 1),
    mk('banana', 3, 'pieces', 'room', 3),
    mk('onion', 5, 'pieces', 'room', 5),
    mk('green-chilli', 8, 'pieces', 'fridge', 3),
    mk('paneer', 200, 'g', 'fridge', 2),
    mk('curd', 400, 'g', 'fridge', 2),
    mk('lemon', 2, 'pieces', 'room', 2),
    mk('curry-leaves', 1, 'bunch', 'fridge', 4),
    mk('milk', 500, 'ml', 'fridge', 1),
    mk('potato', 6, 'pieces', 'room', 6),
    mk('ginger', 80, 'g', 'fridge', 8),
    mk('garlic', 15, 'cloves', 'room', 10),
    mk('egg', 6, 'pieces', 'fridge', 5),
    mk('poha', 400, 'g', 'room', 20),
    mk('toor-dal', 800, 'g', 'room', 30),
    mk('peanuts', 200, 'g', 'room', 25),
    mk('bread', 4, 'pieces', 'room', 5, -1),
    // extra dummy items
    mk('capsicum', 2, 'pieces', 'fridge', 7),
    mk('carrot', 4, 'pieces', 'fridge', 9),
    mk('cauliflower', 1, 'pieces', 'fridge', 5),
    mk('beans', 250, 'g', 'fridge', 4),
    mk('peas', 500, 'g', 'freezer', 15),
    mk('coconut', 150, 'g', 'fridge', 3),
    mk('butter', 100, 'g', 'fridge', 12),
    mk('rava', 500, 'g', 'room', 40),
    mk('atta', 2000, 'g', 'room', 35),
    mk('rice', 3000, 'g', 'room', 50),
    mk('chana', 500, 'g', 'room', 45),
    mk('noodles', 300, 'g', 'room', 60),
    mk('milk', 500, 'ml', 'fridge', 5, -2),
    // leftovers (Leftover Loop)
    { ...mk('leftover-dish', 2, 'portions', 'fridge', 1), label: 'Sambar', recipeId: null },
    { ...mk('leftover-dish', 3, 'portions', 'fridge', 0), label: 'Chapati', recipeId: null },
  ]

  // Logs that trend from "lots wasted" to "mostly cooked" — makes the dashboard meaningful.
  const logs = []
  const pool = ['tomato', 'coriander', 'spinach', 'banana', 'milk', 'bread', 'cooked-rice', 'curd', 'onion', 'potato', 'paneer', 'capsicum', 'carrot', 'beans']
  const genLogs = (userId, startWaste, bias) => {
    for (let w = 6; w >= 1; w--) {
      const wasteEvents = Math.max(0, Math.round(startWaste * (w / 6)))
      const cookEvents = 3 + (6 - w) * 2 + bias
      for (let i = 0; i < wasteEvents + cookEvents; i++) {
        const ing = pool[(i * 7 + w * 3 + bias) % pool.length]
        const day = addDays(t, -(w * 7) + (i % 7))
        const discarded = i < wasteEvents
        const kg = +(0.1 + ((i * 37 + w * 11 + bias * 5) % 40) / 100).toFixed(2)
        logs.push({
          id: uid(),
          userId,
          ingredientId: ing,
          quantityKg: kg,
          action: discarded ? 'discarded' : 'cooked',
          reason: discarded ? ['expired', 'spoiled', 'leftover'][i % 3] : null,
          recipeId: discarded ? null : RECIPES[(i + w + bias) % RECIPES.length].id,
          at: day.toISOString(),
        })
      }
    }
  }
  genLogs(demoId, 6, 0)

  // Dummy pilot households: a small kitchen each + their own history.
  const pilotStock = ['tomato', 'onion', 'potato', 'milk', 'curd', 'banana', 'spinach', 'egg', 'chicken', 'carrot', 'paneer', 'bread', 'lemon', 'coriander']
  const units = { tomato: [5, 'pieces'], onion: [6, 'pieces'], potato: [5, 'pieces'], milk: [1000, 'ml'], curd: [500, 'g'], banana: [6, 'pieces'], spinach: [1, 'bunch'], egg: [12, 'pieces'], chicken: [500, 'g'], carrot: [4, 'pieces'], paneer: [200, 'g'], bread: [8, 'pieces'], lemon: [3, 'pieces'], coriander: [1, 'bunch'] }
  const users = {}
  PILOT_USERS.forEach((p, n) => {
    users[p.email] = {
      id: p.id,
      name: p.name,
      email: p.email,
      password: 'demo123',
      role: 'user',
      prefs: { diet: p.diet, allergens: [], householdSize: p.household, alertDays: 2, notifications: n % 2 === 0 },
    }
    const add = mkFor(p.id)
    for (let k = 0; k < 6 + (n % 4); k++) {
      const ing = pilotStock[(n * 5 + k * 3) % pilotStock.length]
      if (ing === 'chicken' && p.diet.length) continue
      const [q, unit] = units[ing]
      const storage = ['milk', 'curd', 'spinach', 'egg', 'chicken', 'carrot', 'paneer', 'coriander'].includes(ing) ? 'fridge' : 'room'
      inventory.push(add(ing, q, unit, storage, (n + k) % 6))
    }
    genLogs(p.id, 3 + (n % 5), n + 1)
  })

  return {
    users: {
      'demo@recook.app': {
        id: demoId,
        name: 'Nish',
        email: 'demo@recook.app',
        password: 'demo123', // mock only — the backend stores bcrypt hashes (FR1.2)
        role: 'user',
        prefs: { diet: ['vegetarian'], allergens: [], householdSize: 2, alertDays: 2, notifications: false },
      },
      'admin@recook.app': {
        id: 'u_admin',
        name: 'Admin',
        email: 'admin@recook.app',
        password: 'admin123',
        role: 'admin',
        prefs: { diet: [], allergens: [], householdSize: 1, alertDays: 2, notifications: false },
      },
      ...users,
    },
    session: null,
    inventory,
    logs,
    favourites: {
      [demoId]: ['r1', 'r3', 'r4', 'r9', 'r13'],
      u_priya: ['r2', 'r7'],
      u_arjun: ['r6', 'r14'],
      u_kavya: ['r13', 'r17'],
    },
    shopping: {
      [demoId]: [
        { id: uid(), ingredientId: 'atta', name: 'Wheat flour (atta)', done: false },
        { id: uid(), ingredientId: 'tomato', name: 'Tomato', done: false },
        { id: uid(), ingredientId: 'curd', name: 'Curd', done: false },
        { id: uid(), ingredientId: 'coriander', name: 'Coriander leaves', done: true },
        { id: uid(), ingredientId: null, name: 'Dish soap', done: false },
        { id: uid(), ingredientId: null, name: 'Filter coffee powder', done: false },
      ],
    },
    recipes: RECIPES,
    shelf: Object.fromEntries(INGREDIENTS.map((i) => [i.id, { shelf: { ...i.shelf } }])),
  }
}

function currentUser() {
  const d = db()
  if (!d.session) return null
  return Object.values(d.users).find((u) => u.id === d.session.userId) || null
}
function requireUser() {
  const u = currentUser()
  if (!u) throw new Error('Not logged in')
  return u
}
// kg → a friendly amount in the ingredient's own unit (e.g. 0.42 kg tomato → 4 pieces)
function fromKg(ingredientId, kg) {
  const ing = ingredientById[ingredientId]
  const unit = ing?.unit || 'g'
  if (unit === 'g' || unit === 'ml') return { quantity: Math.max(50, Math.round((kg * 1000) / 50) * 50), unit }
  const n = (kg * 1000) / (ing?.gPerUnit || 100)
  if (unit === 'bunch') return { quantity: Math.max(0.5, Math.round(n * 2) / 2), unit }
  return { quantity: Math.max(1, Math.round(n)), unit }
}

function findRecipe(id) {
  const d = db()
  const u = currentUser()
  return (
    d.recipes.find((r) => r.id === id) ||
    (u && d.aiRecipes?.[u.id]?.recipes.find((r) => r.id === id)) ||
    (u && d.aiSaved?.[u.id]?.find((r) => r.id === id)) ||
    null
  )
}
const publicUser = (u) => u && { id: u.id, name: u.name, email: u.email, role: u.role, prefs: u.prefs }

// ---------------------------------------------------------------------------
// Auth (FR1)
// ---------------------------------------------------------------------------
export const mockApi = {
  // POST /auth/register
  async register({ name, email, password }) {
    await wait()
    const d = db()
    const key = email.trim().toLowerCase()
    if (!name || !key || !password) throw new Error('Please fill in all fields')
    if (password.length < 6) throw new Error('Password must be at least 6 characters')
    if (d.users[key]) throw new Error('An account with this email already exists')
    const user = {
      id: 'u_' + uid(),
      name: name.trim(),
      email: key,
      password,
      role: 'user',
      prefs: { diet: [], allergens: [], householdSize: 2, alertDays: 2, notifications: false },
    }
    d.users[key] = user
    d.session = { userId: user.id, token: 'mock.' + uid() }
    commit()
    return { user: publicUser(user), token: d.session.token }
  },

  // POST /auth/login
  async login({ email, password }) {
    await wait()
    const d = db()
    const user = d.users[email.trim().toLowerCase()]
    if (!user || user.password !== password) throw new Error('Incorrect email or password')
    d.session = { userId: user.id, token: 'mock.' + uid() }
    commit()
    return { user: publicUser(user), token: d.session.token }
  },

  // POST /auth/logout
  async logout() {
    db().session = null
    commit()
  },

  // GET /auth/me
  async me() {
    return publicUser(currentUser())
  },

  // PATCH /users/me/preferences
  async updatePrefs(patch) {
    await wait(150)
    const u = requireUser()
    u.prefs = { ...u.prefs, ...patch }
    commit()
    return publicUser(u)
  },

  // PATCH /users/me
  async updateProfile({ name }) {
    await wait(150)
    const u = requireUser()
    if (name) u.name = name.trim()
    commit()
    return publicUser(u)
  },

  // POST /users/me/password
  async changePassword(current, next) {
    await wait(150)
    const u = requireUser()
    if (u.email === 'demo@recook.app') throw new Error('The shared demo account keeps its password')
    if (u.password !== current) throw new Error('Your current password isn’t right')
    if (next.length < 6) throw new Error('Password must be at least 6 characters')
    u.password = next
    commit()
  },

  // -------------------------------------------------------------------------
  // Ingredients master + shelf-life (FR4, FR9)
  // -------------------------------------------------------------------------
  // GET /ingredients
  async ingredients() {
    const d = db()
    return INGREDIENTS.map((i) => ({ ...i, shelf: d.shelf[i.id]?.shelf || i.shelf }))
  },

  // GET /ingredients/{id}/expiry?storage=&purchase_date=
  estimateExpiry(ingredientId, storage, purchaseDate) {
    return estimateExpiry(ingredientId, storage, purchaseDate, db().shelf)
  },

  // -------------------------------------------------------------------------
  // Inventory (FR2)
  // -------------------------------------------------------------------------
  // GET /inventory
  async inventory() {
    await wait(150)
    const u = requireUser()
    return db()
      .inventory.filter((i) => i.userId === u.id)
      .map((i) => ({ ...i, name: i.label || ingredientById[i.ingredientId]?.name, emoji: ingredientById[i.ingredientId]?.emoji, category: ingredientById[i.ingredientId]?.category }))
      .sort((a, b) => daysLeft(a.expiryDate) - daysLeft(b.expiryDate))
  },

  // POST /inventory  (accepts an array so several items can be added at once)
  async addItems(items) {
    await wait()
    const u = requireUser()
    const d = db()
    const created = items.map((it) => {
      const purchaseDate = it.purchaseDate || toISO(today())
      return {
        id: uid(),
        userId: u.id,
        ingredientId: it.ingredientId,
        quantity: Number(it.quantity) || 1,
        unit: it.unit || ingredientById[it.ingredientId]?.unit || 'pieces',
        storage: it.storage || 'fridge',
        purchaseDate,
        expiryDate: it.expiryDate || estimateExpiry(it.ingredientId, it.storage || 'fridge', purchaseDate, d.shelf),
        source: it.source || 'manual',
      }
    })
    d.inventory.push(...created)
    commit()
    return created
  },

  // PATCH /inventory/{id}
  async updateItem(id, patch) {
    await wait(150)
    const u = requireUser()
    const item = db().inventory.find((i) => i.id === id && i.userId === u.id)
    if (!item) throw new Error('Item not found')
    Object.assign(item, patch)
    commit()
    return item
  },

  // DELETE /inventory/{id}
  async deleteItem(id) {
    await wait(150)
    const u = requireUser()
    const d = db()
    d.inventory = d.inventory.filter((i) => !(i.id === id && i.userId === u.id))
    commit()
  },

  // POST /inventory/{id}/discard   (FR6.2)
  async discardItem(id, reason) {
    await wait(150)
    const u = requireUser()
    const d = db()
    const item = d.inventory.find((i) => i.id === id && i.userId === u.id)
    if (!item) return
    d.logs.push({
      id: uid(),
      userId: u.id,
      ingredientId: item.ingredientId,
      label: item.label,
      quantityKg: +toKg(item.ingredientId, item.quantity, item.unit).toFixed(3),
      action: 'discarded',
      reason,
      recipeId: null,
      at: new Date().toISOString(),
    })
    d.inventory = d.inventory.filter((i) => i.id !== id)
    commit()
  },

  // -------------------------------------------------------------------------
  // Barcodes (FR3) — GET /products/barcode/{code}
  // The backend looks the code up in a public product database (e.g. Open Food Facts)
  // and maps it to an ingredient. Codes a user entered by hand are remembered for them.
  // Returns { found, code, product? } — product = { name, brand, ingredientId, pack: [qty, unit] }
  // -------------------------------------------------------------------------
  async lookupBarcode(code) {
    await wait(700)
    const u = requireUser()
    const clean = String(code).replace(/\D/g, '')
    const mine = db().customBarcodes?.[u.id]?.[clean]
    const product = mine || MOCK_PRODUCTS[clean]
    return product ? { found: true, code: clean, product, source: mine ? 'you' : 'database' } : { found: false, code: clean }
  },

  // POST /products/barcode  — remember a code the database didn't know
  async saveBarcode(code, product) {
    const u = requireUser()
    const d = db()
    d.customBarcodes = d.customBarcodes || {}
    d.customBarcodes[u.id] = { ...(d.customBarcodes[u.id] || {}), [code]: product }
    commit()
  },

  // -------------------------------------------------------------------------
  // Recipes (FR5)
  // -------------------------------------------------------------------------
  // GET /recipes
  async recipes() {
    return db().recipes
  },
  // GET /recipes/{id}  (also finds the user's AI-generated recipes)
  async recipe(id) {
    return findRecipe(id)
  },

  // POST /recipes/generate  { force }  →  { recipes, generatedAt, model }
  // The backend sends the kitchen (most urgent first), diet and household size to whichever
  // LLM is configured (LLM_BASE_URL / LLM_API_KEY / LLM_MODEL) and validates the reply.
  // Results are cached per user and regenerated automatically when the kitchen or diet changes.
  async generateRecipes({ force = false } = {}) {
    const u = requireUser()
    const d = db()
    const inv = d.inventory.filter((i) => i.userId === u.id && i.quantity > 0 && daysLeft(i.expiryDate) >= 0)
    const key = JSON.stringify([inv.map((i) => i.ingredientId + i.expiryDate + i.quantity).sort(), u.prefs.diet, u.prefs.householdSize])
    d.aiRecipes = d.aiRecipes || {}
    const cached = d.aiRecipes[u.id]
    if (cached && cached.key === key && !force) return cached
    await wait(1200) // feels like a model call
    const variant = force ? (cached?.variant || 0) + 1 : 0
    const recipes = generateMockRecipes(inv, { diet: u.prefs.diet, householdSize: u.prefs.householdSize, variant })
    d.aiRecipes[u.id] = { key, variant, recipes, generatedAt: new Date().toISOString(), model: 'mock-llm' }
    commit()
    return d.aiRecipes[u.id]
  },

  // GET /favourites, POST/DELETE /favourites/{recipeId}
  async favourites() {
    const u = requireUser()
    return db().favourites[u.id] || []
  },
  async toggleFavourite(recipeId) {
    const u = requireUser()
    const d = db()
    const list = d.favourites[u.id] || []
    d.favourites[u.id] = list.includes(recipeId) ? list.filter((x) => x !== recipeId) : [...list, recipeId]
    // keep a copy of a favourited AI recipe so it survives the next regeneration
    if (recipeId.startsWith('ai_')) {
      d.aiSaved = d.aiSaved || {}
      const saved = d.aiSaved[u.id] || []
      const r = findRecipe(recipeId)
      if (r && !saved.some((x) => x.id === recipeId)) d.aiSaved[u.id] = [...saved, r]
    }
    commit()
    return d.favourites[u.id]
  },

  // POST /recipes/{id}/cooked   (FR2.4, FR6.1) — deducts inventory and logs consumption
  async markCooked(recipeId, servingsFactor = 1) {
    await wait()
    const u = requireUser()
    const d = db()
    const recipe = findRecipe(recipeId)
    if (!recipe) throw new Error('Recipe not found')
    const used = []
    for (const [ingId, qty, unit] of recipe.ingredients) {
      const need = qty * servingsFactor
      const items = d.inventory
        .filter((i) => i.userId === u.id && i.ingredientId === ingId && daysLeft(i.expiryDate) >= 0)
        .sort((a, b) => daysLeft(a.expiryDate) - daysLeft(b.expiryDate))
      let remaining = need
      for (const item of items) {
        if (remaining <= 1e-6) break
        const [take, left] = takeFromStock(ingId, item.quantity, item.unit, remaining, unit)
        item.quantity = +(item.quantity - take).toFixed(3)
        remaining = left
        used.push({ ingredientId: ingId, quantity: take, unit: item.unit })
        d.logs.push({
          id: uid(),
          userId: u.id,
          ingredientId: ingId,
          quantityKg: +toKg(ingId, take, item.unit).toFixed(3),
          action: 'cooked',
          reason: null,
          recipeId,
          at: new Date().toISOString(),
        })
      }
    }
    d.inventory = d.inventory.filter((i) => i.quantity > 0)
    commit()
    return { used }
  },

  // -------------------------------------------------------------------------
  // Leftover Loop — cooked food kept as inventory items with ingredientId 'leftover-dish'
  // and a free-text label. Expiry, urgency, discard and impact all work as for any item.
  // -------------------------------------------------------------------------
  // POST /leftovers  { label, portions, storage, recipeId? }
  async addLeftover({ label, portions, storage = 'fridge', recipeId = null }) {
    const [item] = await mockApi.addItems([{ ingredientId: 'leftover-dish', quantity: portions, unit: 'portions', storage, source: 'leftover' }])
    const d = db()
    const stored = d.inventory.find((i) => i.id === item.id)
    Object.assign(stored, { label: label.trim() || 'Leftovers', recipeId })
    commit()
    return stored
  },

  // POST /leftovers/{id}/eaten  { portions }
  // Not logged as "cooked" again: its ingredients were already counted when the dish was cooked.
  async eatLeftover(id, portions = 1) {
    const u = requireUser()
    const d = db()
    const item = d.inventory.find((i) => i.id === id && i.userId === u.id)
    if (!item) throw new Error('Leftover not found')
    item.quantity = +(item.quantity - portions).toFixed(2)
    d.logs.push({ id: uid(), userId: u.id, ingredientId: 'leftover-dish', label: item.label, quantityKg: 0, action: 'eaten', reason: null, recipeId: item.recipeId || null, at: new Date().toISOString() })
    d.inventory = d.inventory.filter((i) => i.quantity > 0)
    commit()
  },

  // -------------------------------------------------------------------------
  // Smart buying advice — GET /insights/buying
  // From the last 4 weeks of logs: how much of each ingredient you actually use per week,
  // and what share you threw away. Used on the shopping list to suggest how much to buy.
  // -------------------------------------------------------------------------
  async buyingAdvice() {
    const u = requireUser()
    const since = addDays(today(), -28)
    const per = {}
    for (const l of db().logs) {
      if (l.userId !== u.id || new Date(l.at) < since || !ingredientById[l.ingredientId] || l.ingredientId === 'leftover-dish') continue
      const p = (per[l.ingredientId] ||= { used: 0, wasted: 0, discards: 0 })
      if (l.action === 'cooked') p.used += l.quantityKg
      if (l.action === 'discarded') {
        p.wasted += l.quantityKg
        p.discards++
      }
    }
    const advice = {}
    for (const [id, p] of Object.entries(per)) {
      const total = p.used + p.wasted
      if (total <= 0) continue
      const ing = ingredientById[id]
      const weekly = fromKg(id, p.used / 4)
      advice[id] = {
        ingredientId: id,
        usedPerWeek: weekly,
        wasteShare: +(p.wasted / total).toFixed(2),
        discards: p.discards,
        buyLess: p.discards > 0 && p.wasted / total >= 0.25,
        name: ing.name,
      }
    }
    return advice
  },

  // -------------------------------------------------------------------------
  async logs() {
    const u = requireUser()
    return db().logs.filter((l) => l.userId === u.id)
  },

  // -------------------------------------------------------------------------
  // Shopping list (FR8)
  // -------------------------------------------------------------------------
  async shopping() {
    const u = requireUser()
    return db().shopping[u.id] || []
  },
  async addToShopping(ingredientIds) {
    const u = requireUser()
    const d = db()
    const list = d.shopping[u.id] || []
    for (const id of ingredientIds) {
      if (!list.some((x) => x.ingredientId === id && !x.done)) list.push({ id: uid(), ingredientId: id, name: ingredientById[id]?.name || id, done: false })
    }
    d.shopping[u.id] = list
    commit()
    return list
  },
  async addCustomShopping(name) {
    const u = requireUser()
    const d = db()
    const list = d.shopping[u.id] || []
    list.push({ id: uid(), ingredientId: null, name, done: false })
    d.shopping[u.id] = list
    commit()
    return list
  },
  async updateShopping(id, patch) {
    const u = requireUser()
    const d = db()
    d.shopping[u.id] = (d.shopping[u.id] || []).map((x) => (x.id === id ? { ...x, ...patch } : x))
    commit()
    return d.shopping[u.id]
  },
  async clearDoneShopping() {
    const u = requireUser()
    const d = db()
    d.shopping[u.id] = (d.shopping[u.id] || []).filter((x) => !x.done)
    commit()
    return d.shopping[u.id]
  },

  // -------------------------------------------------------------------------
  // Admin (FR9)
  // -------------------------------------------------------------------------
  async adminStats() {
    const d = db()
    const users = Object.values(d.users)
    const logs = d.logs
    const cooked = logs.filter((l) => l.action === 'cooked').reduce((s, l) => s + l.quantityKg, 0)
    const wasted = logs.filter((l) => l.action === 'discarded').reduce((s, l) => s + l.quantityKg, 0)
    return {
      users: users.filter((u) => u.role === 'user').length,
      inventoryItems: d.inventory.length,
      recipes: d.recipes.length,
      kgCooked: cooked,
      kgWasted: wasted,
      barcodes: Object.keys(MOCK_PRODUCTS).length + Object.values(d.customBarcodes || {}).reduce((n, m) => n + Object.keys(m).length, 0),
    }
  },
  async adminUpdateShelf(ingredientId, shelf) {
    const d = db()
    d.shelf[ingredientId] = { shelf: { ...shelf } }
    commit()
  },
  async adminAddRecipe(recipe) {
    const d = db()
    const r = { ...recipe, id: 'r_' + uid() }
    d.recipes.push(r)
    commit()
    return r
  },
  async adminDeleteRecipe(id) {
    const d = db()
    d.recipes = d.recipes.filter((r) => r.id !== id)
    commit()
  },

  // Dev helper: wipe local data and re-seed the demo.
  async resetDemo() {
    memory = seedDatabase()
    commit()
  },
}
