// Exports the front end's seed data (ingredients, recipes, sample barcodes, demo accounts)
// to backend/app/seed_data.json so the backend and the offline mock never drift apart.
// Run: npm run export-seed
import { build } from 'esbuild'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const tmp = resolve(root, 'node_modules/.cache/export-seed.mjs')
mkdirSync(dirname(tmp), { recursive: true })

await build({
  stdin: {
    contents: `
      export { INGREDIENTS, RECIPES, STAPLES } from './src/lib/data.js'
      export { MOCK_PRODUCTS } from './src/lib/barcodes.js'
      export { seedDatabase } from './src/lib/mockApi.js'
    `,
    resolveDir: root,
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: tmp,
  define: { 'import.meta.env': '{}' },
  logLevel: 'error',
})

const m = await import(pathToFileURL(tmp).href + '?t=' + Date.now())
const demo = m.seedDatabase()
const out = {
  exportedOn: new Date().toISOString().slice(0, 10), // the backend shifts demo dates so they stay relative to today
  ingredients: m.INGREDIENTS,
  recipes: m.RECIPES,
  staples: m.STAPLES,
  products: m.MOCK_PRODUCTS,
  demo: {
    users: Object.values(demo.users),
    inventory: demo.inventory,
    logs: demo.logs,
    favourites: demo.favourites,
    shopping: demo.shopping,
  },
}
const file = resolve(root, 'backend/app/seed_data.json')
mkdirSync(dirname(file), { recursive: true })
writeFileSync(file, JSON.stringify(out, null, 1))
console.log(`Wrote ${file}: ${out.ingredients.length} ingredients, ${out.recipes.length} recipes, ${out.demo.users.length} users, ${out.demo.inventory.length} items, ${out.demo.logs.length} logs`)
