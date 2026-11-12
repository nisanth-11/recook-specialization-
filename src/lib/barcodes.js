// Mock barcode product database — Milestone 1.
//
// Later, GET /products/barcode/{code} on the backend looks the code up in a public product
// database (e.g. Open Food Facts) and maps the product to an ingredient in our master table.
// These codes are made up for the demo; brands are generic placeholders.
// pack = how much of the ingredient is in one pack, in the ingredient's unit.

export const MOCK_PRODUCTS = {
  '8900000000017': { name: 'Toned Milk', brand: 'Dairy Fresh', ingredientId: 'milk', pack: [500, 'ml'] },
  '8900000000024': { name: 'Fresh Curd', brand: 'Dairy Fresh', ingredientId: 'curd', pack: [400, 'g'] },
  '8900000000031': { name: 'Malai Paneer', brand: 'Dairy Fresh', ingredientId: 'paneer', pack: [200, 'g'] },
  '8900000000048': { name: 'Salted Butter', brand: 'Dairy Fresh', ingredientId: 'butter', pack: [100, 'g'] },
  '8900000000055': { name: 'Whole Wheat Atta', brand: 'Golden Fields', ingredientId: 'atta', pack: [1000, 'g'] },
  '8900000000062': { name: 'Bombay Rava', brand: 'Golden Fields', ingredientId: 'rava', pack: [500, 'g'] },
  '8900000000079': { name: 'Thick Poha', brand: 'Golden Fields', ingredientId: 'poha', pack: [500, 'g'] },
  '8900000000086': { name: 'Sona Masoori Rice', brand: 'Golden Fields', ingredientId: 'rice', pack: [5000, 'g'] },
  '8900000000093': { name: 'Toor Dal', brand: 'Golden Fields', ingredientId: 'toor-dal', pack: [1000, 'g'] },
  '8900000000109': { name: 'Kabuli Chana', brand: 'Golden Fields', ingredientId: 'chana', pack: [500, 'g'] },
  '8900000000116': { name: 'Roasted Peanuts', brand: 'Golden Fields', ingredientId: 'peanuts', pack: [200, 'g'] },
  '8900000000123': { name: 'Sandwich Bread', brand: 'Daily Bake', ingredientId: 'bread', pack: [12, 'pieces'] },
  '8900000000130': { name: 'Hakka Noodles', brand: 'Wok Express', ingredientId: 'noodles', pack: [300, 'g'] },
  '8900000000147': { name: 'Farm Eggs (6)', brand: 'Happy Hens', ingredientId: 'egg', pack: [6, 'pieces'] },
  '8900000000154': { name: 'Frozen Green Peas', brand: 'Freeze Fresh', ingredientId: 'peas', pack: [500, 'g'] },
}

// Codes to show as "try a sample" on the Scan page.
export const SAMPLE_CODES = [
  { code: '8900000000017', label: 'Milk' },
  { code: '8900000000031', label: 'Paneer' },
  { code: '8900000000055', label: 'Atta' },
  { code: '8901234567890', label: 'Not in database' },
]
