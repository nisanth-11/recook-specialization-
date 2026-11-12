// ReCook API client — Milestone 1 (front end only).
//
// Every function here is async and returns the same shape the FastAPI backend will return,
// so Milestone 2 only needs to swap the body of each function for a fetch() call.
// The comment above each function names the planned endpoint.
//
// For now, data lives in the browser's localStorage so the site is fully usable as a demo.

import { INGREDIENTS, RECIPES, ingredientById } from './data'
import { addDays, daysLeft, estimateExpiry, toISO, toKg, today } from './ranker'

export const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000/api'

const KEY = 'recook.v1'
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
// Seed data: one demo account with an inventory and 6 weeks of history.
// ---------------------------------------------------------------------------
function seedDatabase() {
  const t = today()
  const demoId = 'u_demo'
  const mk = (ingredientId, quantity, unit, storage, boughtDaysAgo, overrideLeft) => {
    const purchaseDate = toISO(addDays(t, -boughtDaysAgo))
    const expiryDate =
      overrideLeft !== undefined ? toISO(addDays(t, overrideLeft)) : estimateExpiry(ingredientId, storage, purchaseDate)
    return { id: uid(), userId: demoId, ingredientId, quantity, unit, storage, purchaseDate, expiryDate, source: 'manual' }
  }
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
  ]

  // 6 weeks of logs that trend from "lots wasted" to "mostly cooked" — makes the dashboard meaningful.
  const logs = []
  const pool = ['tomato', 'coriander', 'spinach', 'banana', 'milk', 'bread', 'cooked-rice', 'curd', 'onion', 'potato', 'paneer']
  for (let w = 6; w >= 1; w--) {
    const wasteEvents = w // 6 discards six weeks ago → 1 last week
    const cookEvents = 4 + (6 - w) * 2
    for (let i = 0; i < wasteEvents + cookEvents; i++) {
      const ing = pool[(i * 7 + w * 3) % pool.length]
      const day = addDays(t, -(w * 7) + (i % 7))
      const discarded = i < wasteEvents
      const kg = +(0.1 + ((i * 37 + w * 11) % 40) / 100).toFixed(2)
      logs.push({
        id: uid(),
        userId: demoId,
        ingredientId: ing,
        quantityKg: kg,
        action: discarded ? 'discarded' : 'cooked',
        reason: discarded ? ['expired', 'spoiled', 'leftover'][i % 3] : null,
        recipeId: discarded ? null : RECIPES[(i + w) % RECIPES.length].id,
        at: day.toISOString(),
      })
    }
  }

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
    },
    session: null,
    inventory,
    logs,
    favourites: { [demoId]: ['r1', 'r3'] },
    shopping: { [demoId]: [{ id: uid(), ingredientId: 'atta', name: 'Wheat flour (atta)', done: false }] },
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
const publicUser = (u) => u && { id: u.id, name: u.name, email: u.email, role: u.role, prefs: u.prefs }

// ---------------------------------------------------------------------------
// Auth (FR1)
// ---------------------------------------------------------------------------
export const api = {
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
      .map((i) => ({ ...i, name: ingredientById[i.ingredientId]?.name, emoji: ingredientById[i.ingredientId]?.emoji, category: ingredientById[i.ingredientId]?.category }))
      .sort((a, b) => daysLeft(a.expiryDate) - daysLeft(b.expiryDate))
  },

  // POST /inventory  (accepts an array so a photo scan can add several items at once)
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
  // Vision (FR3) — POST /vision/detect (multipart image)
  // The backend runs YOLOv8n. Until then this returns plausible detections:
  // any ingredient named in the file name is detected with high confidence,
  // plus a couple of others, one of them below the 0.5 threshold (FR3.4).
  // -------------------------------------------------------------------------
  async detect(file) {
    await wait(1400)
    const fname = (file?.name || '').toLowerCase()
    const named = INGREDIENTS.filter((i) => [i.name, ...i.aliases].some((n) => fname.includes(n.toLowerCase().split(' ')[0])))
    const common = ['tomato', 'onion', 'potato', 'green-chilli', 'lemon', 'carrot', 'capsicum', 'banana', 'coriander', 'spinach']
    const seed = [...fname].reduce((s, c) => s + c.charCodeAt(0), file?.size || 7)
    const picks = []
    for (let k = 0; picks.length < 3 && k < 20; k++) {
      const id = common[(seed + k * 3) % common.length]
      if (!picks.includes(id) && !named.some((n) => n.id === id)) picks.push(id)
    }
    const highs = named.slice(0, 2).map((i) => ({ ingredientId: i.id, confidence: 0.9 + (seed % 9) / 100 }))
    const others = picks.slice(0, Math.max(1, 3 - highs.length)).map((id, k) => ({ ingredientId: id, confidence: [0.88, 0.71][k] }))
    const unsure = { ingredientId: picks[2], confidence: 0.42 } // always show one below the threshold
    const detections = [...highs, ...others, unsure]
    return { model: 'yolov8n-recook (mock)', detections }
  },

  // -------------------------------------------------------------------------
  // Recipes (FR5)
  // -------------------------------------------------------------------------
  // GET /recipes
  async recipes() {
    return db().recipes
  },
  // GET /recipes/{id}
  async recipe(id) {
    return db().recipes.find((r) => r.id === id) || null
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
    commit()
    return d.favourites[u.id]
  },

  // POST /recipes/{id}/cooked   (FR2.4, FR6.1) — deducts inventory and logs consumption
  async markCooked(recipeId, servingsFactor = 1) {
    await wait()
    const u = requireUser()
    const d = db()
    const recipe = d.recipes.find((r) => r.id === recipeId)
    if (!recipe) throw new Error('Recipe not found')
    const used = []
    for (const [ingId, qty, unit] of recipe.ingredients) {
      const need = qty * servingsFactor
      const items = d.inventory
        .filter((i) => i.userId === u.id && i.ingredientId === ingId && daysLeft(i.expiryDate) >= 0)
        .sort((a, b) => daysLeft(a.expiryDate) - daysLeft(b.expiryDate))
      let remaining = need
      for (const item of items) {
        if (remaining <= 0) break
        const sameUnit = item.unit === unit
        const take = sameUnit ? Math.min(item.quantity, remaining) : item.quantity
        item.quantity = +(item.quantity - take).toFixed(2)
        remaining = sameUnit ? remaining - take : 0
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
  // Impact (FR7) — GET /impact/summary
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
      // model metrics come from the training pipeline in Milestone 3; placeholders shown until then
      model: { name: 'yolov8n-recook', map50: null, classes: INGREDIENTS.length },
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
