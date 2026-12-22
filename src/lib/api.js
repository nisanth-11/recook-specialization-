// Pages import `api` from here and never care where the data comes from.
//   VITE_USE_MOCK=true  → mockApi (browser-only, localStorage) — works offline, used for demos
//   otherwise           → httpApi (FastAPI backend at VITE_API_URL)
import { mockApi } from './mockApi'
import { httpApi } from './httpApi'

export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true'
export const api = USE_MOCK ? mockApi : httpApi
