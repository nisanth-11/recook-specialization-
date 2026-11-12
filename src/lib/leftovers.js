// Leftover Loop — ideas for turning yesterday's food into something new.
// A leftover is matched to a group by the recipe it came from, or by words in its label.
// recipeId links to a full recipe in data.js where we have one.

const GROUPS = [
  {
    id: 'rice',
    words: ['rice', 'pulao', 'biryani', 'sadam', 'khichdi', 'bath'],
    recipes: ['r1', 'r2', 'r13', 'r18'],
    ideas: [
      { title: 'Lemon Rice', time: 15, recipeId: 'r2', how: 'Temper mustard, peanuts and curry leaves, toss in the rice, finish with lemon.' },
      { title: 'Curd Rice', time: 10, recipeId: 'r13', how: 'Mash the rice with curd and a little milk, add a simple tadka.' },
      { title: 'Rice cutlets', time: 25, how: 'Mash with a boiled potato, onion, chilli and coriander. Shape and shallow-fry.' },
      { title: 'Veg fried rice', time: 15, how: 'Stir-fry chopped veggies on high heat, add the cold rice, soy sauce and pepper.' },
    ],
  },
  {
    id: 'roti',
    words: ['roti', 'chapati', 'chapathi', 'phulka', 'paratha', 'naan'],
    recipes: [],
    ideas: [
      { title: 'Chilli roti', time: 15, how: 'Tear into pieces, toss with sautéed onion, capsicum, tomato and a little chilli sauce.' },
      { title: 'Roti noodles', time: 15, how: 'Roll and slice into strips, stir-fry like hakka noodles with veggies.' },
      { title: 'Roti laddoo', time: 10, how: 'Crumble with ghee and jaggery, add cardamom, press into balls. Kids love it.' },
      { title: 'Roti wrap', time: 5, how: 'Warm it, fill with any leftover sabzi or paneer, roll up tight.' },
    ],
  },
  {
    id: 'dal',
    words: ['dal', 'sambar', 'rasam', 'kootu', 'chole', 'rajma'],
    recipes: ['r9', 'r10'],
    ideas: [
      { title: 'Dal paratha', time: 25, how: 'Knead the dal into atta instead of water, roll out and cook on a tawa.' },
      { title: 'Sambar sadam', time: 10, how: 'Mix with hot rice and a spoon of ghee for a quick one-pot meal.' },
      { title: 'Dal soup', time: 10, how: 'Thin it with water, simmer with pepper and lemon. Good for dinner.' },
    ],
  },
  {
    id: 'curry',
    words: ['sabzi', 'curry', 'paneer', 'gobi', 'aloo', 'masala', 'kurma', 'poriyal', 'bhurji'],
    recipes: ['r4', 'r5', 'r6', 'r14', 'r16'],
    ideas: [
      { title: 'Stuffed paratha', time: 25, how: 'Mash the dry sabzi, stuff it into atta dough and roll gently.' },
      { title: 'Toast sandwich', time: 10, how: 'Spread between bread slices with cheese or chutney and grill.' },
      { title: 'Frankie roll', time: 10, how: 'Wrap in a roti with sliced onion, lemon and green chutney.' },
    ],
  },
  {
    id: 'tiffin',
    words: ['idli', 'dosa', 'upma', 'poha', 'pongal', 'uttapam'],
    recipes: ['r3', 'r7'],
    ideas: [
      { title: 'Idli fry', time: 15, how: 'Cut idlis into cubes, toss with tadka, onion and podi until crisp.' },
      { title: 'Upma cutlets', time: 20, how: 'Mix with grated carrot and a spoon of rava, shape and shallow-fry.' },
    ],
  },
  {
    id: 'bread',
    words: ['bread', 'pav', 'bun'],
    recipes: ['r8'],
    ideas: [
      { title: 'Bread Upma', time: 15, recipeId: 'r8', how: 'Cube stale bread and toss in an onion-tomato tadka.' },
      { title: 'Bread pakoda', time: 20, how: 'Dip in spiced besan batter and fry. Good with tea.' },
    ],
  },
  {
    id: 'noodles',
    words: ['noodle', 'pasta', 'maggi'],
    recipes: ['r15'],
    ideas: [
      { title: 'Noodle omelette', time: 10, how: 'Mix into beaten eggs with onion and chilli, cook like an omelette.' },
      { title: 'Noodle cutlets', time: 20, how: 'Bind with mashed potato, shape and shallow-fry.' },
    ],
  },
]

const ANY = [
  { title: 'Freeze a portion', time: 2, how: 'Most cooked dishes keep a month in the freezer. Label it with today’s date.' },
  { title: 'Pack it for lunch', time: 2, how: 'Put tomorrow’s lunch box together tonight so it actually gets eaten.' },
]

export function leftoverGroup({ label = '', recipeId = null }) {
  const text = label.toLowerCase()
  return GROUPS.find((g) => (recipeId && g.recipes.includes(recipeId)) || g.words.some((w) => text.includes(w))) || null
}

export function leftoverIdeas(item) {
  const g = leftoverGroup(item)
  return [...(g ? g.ideas : []), ...ANY]
}
