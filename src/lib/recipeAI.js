// AI recipe generation — mock for Milestone 1.
//
// In Milestone 3 the backend endpoint POST /recipes/generate sends the user's kitchen
// (most urgent items first), diet and household size to an LLM and returns recipes in the
// same shape as RECIPES in data.js. The LLM provider is configurable on the server, so any
// provider's API can be plugged in without touching the front end:
//   LLM_BASE_URL   e.g. an OpenAI-compatible endpoint, Anthropic, Gemini, a local Ollama…
//   LLM_API_KEY    kept on the server only — never shipped to the browser
//   LLM_MODEL      the model name for that provider
// The server must check that every ingredientId in the reply exists in the user's inventory
// (staples aside) and drop recipes that break the diet filter.
//
// Until then, generateMockRecipes() builds plausible recipes from simple templates so the
// "Made for your kitchen" section works end to end (cook it, shopping list, favourites).

import { ingredientById } from './data'
import { daysLeft, dietConflicts, itemUrgency } from './ranker'

const PORTION = { pieces: 2, bunch: 0.5, g: 150, ml: 250, cloves: 4 }
const BASES = ['cooked-rice', 'poha', 'rava', 'rice', 'noodles', 'atta', 'bread']
const PROTEINS = ['paneer', 'egg', 'chicken', 'chana', 'toor-dal']
const AROMATICS = ['onion', 'tomato', 'green-chilli', 'ginger', 'garlic', 'curry-leaves']

const short = (id) => (ingredientById[id]?.name || id).replace(/\s*\(.*\)/, '').replace(/^Leftover cooked /, '')
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)

function portion(item, factor = 1) {
  const p = (PORTION[item.unit] ?? 1) * factor
  return [item.ingredientId, +Math.min(item.quantity, p).toFixed(2), item.unit]
}

// The model output schema the backend will also enforce.
function recipe({ key, title, cuisine, time, difficulty, serves, ingredients, steps, why }) {
  return {
    id: 'ai_' + key,
    title,
    cuisine,
    diet: [],
    time,
    difficulty,
    serves,
    ingredients,
    steps,
    ai: true,
    why,
  }
}

export function generateMockRecipes(inventory, { diet = [], householdSize = 2, variant = 0 } = {}) {
  // One entry per ingredient (the most urgent stock), usable and allowed by the diet.
  const best = {}
  for (const item of inventory) {
    if (daysLeft(item.expiryDate) < 0 || item.quantity <= 0) continue
    if (dietConflicts({ ingredients: [[item.ingredientId]] }, diet).length) continue
    const u = itemUrgency(item)
    if (!best[item.ingredientId] || u > best[item.ingredientId].u) best[item.ingredientId] = { item, u }
  }
  const byUrgency = Object.values(best).sort((a, b) => b.u - a.u).map((x) => x.item)
  if (byUrgency.length === 0) return []

  const has = (id) => best[id]?.item
  const cat = (item) => ingredientById[item.ingredientId]?.category
  const veg = byUrgency.filter((i) => cat(i) === 'Vegetable' && !AROMATICS.includes(i.ingredientId))
  // "New ideas" rotates which urgent vegetables lead each recipe.
  const rot = veg.length ? variant % veg.length : 0
  const vegs = [...veg.slice(rot), ...veg.slice(0, rot)]
  const aromatics = AROMATICS.map(has).filter(Boolean)
  const serves = Math.max(1, Math.min(householdSize, 6))
  const f = serves / 2
  const out = []

  // 1. A dry sabzi built around the two most urgent vegetables.
  if (vegs.length) {
    const main = vegs.slice(0, 2)
    const names = main.map((i) => short(i.ingredientId))
    out.push(
      recipe({
        key: `sabzi_${main.map((i) => i.ingredientId).join('_')}`,
        title: `${names.join(' & ')} Sabzi`,
        cuisine: 'Home-style',
        time: 25,
        difficulty: 'Easy',
        serves,
        ingredients: [...main.map((i) => portion(i, f)), ...aromatics.slice(0, 3).map((i) => portion(i, f / 2))],
        steps: [
          'Heat oil and splutter mustard seeds and cumin.',
          aromatics.length ? `Sauté the ${aromatics.slice(0, 3).map((i) => short(i.ingredientId).toLowerCase()).join(', ')} until soft.` : 'Add a pinch of turmeric and chilli powder.',
          `Add the chopped ${names.join(' and ').toLowerCase()} with salt and turmeric.`,
          'Cover and cook on low heat, stirring now and then, until tender.',
          'Finish with garam masala and serve with rice or roti.',
        ],
        why: `Uses up your ${names.join(' and ').toLowerCase()} before they spoil.`,
      })
    )
  }

  // 2. A one-pot dish on whatever grain or leftover base is in the kitchen.
  const base = BASES.map(has).find(Boolean)
  if (base) {
    const add = vegs.slice(1, 3).length ? vegs.slice(1, 3) : vegs.slice(0, 2)
    const baseName = short(base.ingredientId)
    const title = add.length ? `${add.map((i) => short(i.ingredientId)).join(' ')} ${cap(baseName.toLowerCase())}` : `Masala ${baseName}`
    out.push(
      recipe({
        key: `base_${base.ingredientId}_${add.map((i) => i.ingredientId).join('_')}`,
        title,
        cuisine: 'One-pot',
        time: 20,
        difficulty: 'Easy',
        serves,
        ingredients: [portion(base, f * 2), ...add.map((i) => portion(i, f)), ...aromatics.slice(0, 2).map((i) => portion(i, f / 2))],
        steps: [
          'Temper mustard seeds, cumin and curry leaves (if you have them) in oil.',
          add.length ? `Add the ${add.map((i) => short(i.ingredientId).toLowerCase()).join(' and ')} and cook for 4–5 minutes.` : 'Add turmeric, chilli powder and salt.',
          `Add the ${baseName.toLowerCase()} and mix gently so it doesn't turn mushy.`,
          'Cover for 2 minutes, then taste and adjust salt.',
        ],
        why: `Turns your ${baseName.toLowerCase()} into a full meal with what needs using.`,
      })
    )
  }

  // 3. A protein dish, or a quick drink/raita if there's urgent fruit or dairy.
  const protein = PROTEINS.map(has).find(Boolean)
  const banana = has('banana')
  const milk = has('milk')
  const curd = has('curd')
  if (protein) {
    const side = vegs.slice(0, 1)
    const pName = short(protein.ingredientId)
    out.push(
      recipe({
        key: `protein_${protein.ingredientId}_${side.map((i) => i.ingredientId).join('_')}`,
        title: side.length ? `${pName} & ${short(side[0].ingredientId)} Masala` : `Quick ${pName} Masala`,
        cuisine: 'Home-style',
        time: 30,
        difficulty: 'Medium',
        serves,
        ingredients: [portion(protein, f * 1.5), ...side.map((i) => portion(i, f)), ...aromatics.slice(0, 3).map((i) => portion(i, f / 2))],
        steps: [
          'Heat oil, add cumin and let it sizzle.',
          aromatics.length ? `Cook the ${aromatics.slice(0, 3).map((i) => short(i.ingredientId).toLowerCase()).join(', ')} into a thick masala.` : 'Add turmeric, chilli powder and garam masala with a splash of water.',
          side.length ? `Add the ${short(side[0].ingredientId).toLowerCase()} and cook for 5 minutes.` : 'Simmer the masala for 3 minutes.',
          `Add the ${pName.toLowerCase()} and cook until done.`,
          'Garnish and serve hot.',
        ],
        why: `A filling main that uses your ${pName.toLowerCase()}${side.length ? ` and ${short(side[0].ingredientId).toLowerCase()}` : ''}.`,
      })
    )
  } else if (banana && milk) {
    out.push(
      recipe({
        key: 'smoothie_banana_milk',
        title: 'Banana Milk Smoothie',
        cuisine: 'Drink',
        time: 5,
        difficulty: 'Easy',
        serves,
        ingredients: [portion(banana, f), portion(milk, f)],
        steps: ['Peel and slice the bananas.', 'Blend with cold milk and a little sugar until smooth.', 'Serve right away.'],
        why: 'Ripe bananas and milk both go off fast — this uses them in five minutes.',
      })
    )
  } else if (curd && vegs.length) {
    out.push(
      recipe({
        key: `raita_${vegs[0].ingredientId}`,
        title: `${short(vegs[0].ingredientId)} Raita`,
        cuisine: 'Side',
        time: 10,
        difficulty: 'Easy',
        serves,
        ingredients: [portion(curd, f), portion(vegs[0], f / 2)],
        steps: ['Whisk the curd with salt and roasted cumin.', `Grate or finely chop the ${short(vegs[0].ingredientId).toLowerCase()} and fold it in.`, 'Chill and serve.'],
        why: 'A quick side that saves curd and a vegetable together.',
      })
    )
  }

  return out
}
