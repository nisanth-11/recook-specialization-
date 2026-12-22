// ReCook API client for the FastAPI backend (backend/). Same functions and return shapes as
// mockApi.js, so pages don't care which one is in use. src/lib/api.js picks between them.

import { INGREDIENTS } from './data'
import { estimateExpiry as estimate } from './ranker'

export const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:8000/api').replace(/\/$/, '')
const TOKEN_KEY = 'recook.token'

function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}
function setToken(t) {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* storage unavailable */
  }
}

// An error whose message is safe to show to the user (see components/ErrorBanner.jsx)
function friendly(message) {
  return Object.assign(new Error(message), { friendly: true })
}

// FastAPI errors → one friendly message
function messageFrom(body, status) {
  const d = body?.detail
  if (typeof d === 'string') return d
  if (Array.isArray(d) && d.length) {
    const first = d[0]
    const field = first.loc?.[first.loc.length - 1]
    if (field === 'password' || field === 'new') return 'Password must be at least 6 characters'
    if (field === 'email') return 'Please enter a valid email address'
    return first.msg || 'Please check the form'
  }
  return status >= 500 ? 'Something went wrong on our side. Please try again.' : 'Request failed'
}

async function request(method, path, body, { allow404 = false } = {}) {
  let res
  try {
    res = await fetch(API_BASE + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw friendly('Can’t reach the ReCook server. Is the backend running?')
  }
  if (allow404 && res.status === 404) return null
  const data = res.status === 204 ? null : await res.json().catch(() => null)
  if (!res.ok) {
    if (res.status === 401 && path !== '/auth/login') {
      setToken(null)
      window.dispatchEvent(new Event('recook:signed-out')) // auth.jsx sends them to the login page
    }
    throw friendly(messageFrom(data, res.status))
  }
  return data
}

const get = (p, o) => request('GET', p, undefined, o)
const post = (p, b) => request('POST', p, b ?? {})
const patch = (p, b) => request('PATCH', p, b)
const put = (p, b) => request('PUT', p, b)
const del = (p) => request('DELETE', p)

// Shelf-life table for the instant expiry estimate in the add-item form (FR4.1).
// Starts from the bundled seed values and is refreshed from the server (admins can edit it).
let shelfTable = Object.fromEntries(INGREDIENTS.map((i) => [i.id, { shelf: i.shelf }]))
async function refreshShelf() {
  const list = await get('/ingredients')
  shelfTable = Object.fromEntries(list.map((i) => [i.id, { shelf: i.shelf }]))
  return list
}

export const httpApi = {
  // --- Auth (FR1) ---
  async register({ name, email, password }) {
    if (!name || !email || !password) throw new Error('Please fill in all fields')
    const r = await post('/auth/register', { name, email, password })
    setToken(r.token)
    refreshShelf().catch(() => {})
    return r
  },
  async login({ email, password }) {
    const r = await post('/auth/login', { email, password })
    setToken(r.token)
    refreshShelf().catch(() => {})
    return r
  },
  async logout() {
    setToken(null)
  },
  async me() {
    if (!getToken()) return null
    try {
      const u = await get('/auth/me')
      refreshShelf().catch(() => {})
      return u
    } catch (err) {
      if (getToken()) throw err // still signed in, but the server can't be reached
      return null
    }
  },
  updatePrefs: (p) => patch('/users/me/preferences', p),
  updateProfile: ({ name }) => patch('/users/me', { name }),
  changePassword: (current, next) => post('/users/me/password', { current, new: next }),
  resetDemo: () => post('/users/me/reset-demo'),

  // --- Ingredients (FR4, FR9) ---
  ingredients: refreshShelf,
  estimateExpiry(ingredientId, storage, purchaseDate) {
    return estimate(ingredientId, storage, purchaseDate, shelfTable)
  },

  // --- Inventory (FR2, FR6) ---
  inventory: () => get('/inventory'),
  addItems: (items) => post('/inventory', items),
  updateItem: (id, p) => patch(`/inventory/${id}`, p),
  deleteItem: (id) => del(`/inventory/${id}`),
  discardItem: (id, reason) => post(`/inventory/${id}/discard`, { reason }),

  // --- Leftovers ---
  addLeftover: (lo) => post('/leftovers', lo),
  eatLeftover: (id, portions = 1) => post(`/leftovers/${id}/eaten`, { portions }),

  // --- Barcodes (FR3) ---
  lookupBarcode: (code) => get(`/products/barcode/${encodeURIComponent(String(code).replace(/\D/g, ''))}`),
  saveBarcode: (code, product) => post('/products/barcode', { code, product }),

  // --- Recipes (FR5) ---
  recipes: () => get('/recipes'),
  recipe: (id) => get(`/recipes/${encodeURIComponent(id)}`, { allow404: true }),
  generateRecipes: ({ force = false } = {}) => post('/recipes/generate', { force }),
  markCooked: (id, servingsFactor = 1) => post(`/recipes/${encodeURIComponent(id)}/cooked?servings_factor=${servingsFactor}`),
  favourites: () => get('/favourites'),
  async toggleFavourite(id) {
    const favs = await get('/favourites')
    return favs.includes(id) ? del(`/favourites/${encodeURIComponent(id)}`) : post(`/favourites/${encodeURIComponent(id)}`)
  },

  // --- Impact, insights, shopping (FR7, FR8) ---
  logs: () => get('/logs'),
  buyingAdvice: () => get('/insights/buying'),
  shopping: () => get('/shopping'),
  addToShopping: (ingredientIds) => post('/shopping', { ingredientIds }),
  addCustomShopping: (name) => post('/shopping', { name }),
  updateShopping: (id, p) => patch(`/shopping/${id}`, p),
  clearDoneShopping: () => del('/shopping/done'),

  // --- Admin (FR9) ---
  adminStats: () => get('/admin/stats'),
  async adminUpdateShelf(ingredientId, shelf) {
    await put(`/admin/ingredients/${ingredientId}/shelf`, shelf)
    shelfTable[ingredientId] = { shelf: { ...shelf } }
  },
  adminAddRecipe: (r) => post('/admin/recipes', r),
  adminDeleteRecipe: (id) => del(`/admin/recipes/${encodeURIComponent(id)}`),
}
