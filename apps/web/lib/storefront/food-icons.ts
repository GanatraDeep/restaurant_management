// Line-icon keys for dishes and storefront heroes. Templates name a key per
// demo dish; real menus (no photo) get one from the dish name via
// iconForName. Pure data: the React mapping lives in
// components/storefront/food-icon.tsx.

export const FOOD_ICON_KEYS = [
  "coffee", "cup", "milk", "wine", "beer", "cocktail", "juice",
  "croissant", "bread", "cake", "cakeSlice", "cookie", "donut", "candy", "dessert", "iceCream",
  "pizza", "burger", "soup", "pot", "salad", "chicken", "meat", "fish", "seafood", "egg",
  "fruit", "banana", "cherry", "grape", "coconut", "veg", "greens", "sprout", "nut", "spicy",
  "snack", "gift", "moon", "sparkle", "plate",
] as const;

export type FoodIconKey = (typeof FOOD_ICON_KEYS)[number];

export function isFoodIconKey(v: unknown): v is FoodIconKey {
  return typeof v === "string" && (FOOD_ICON_KEYS as readonly string[]).includes(v);
}

// Ordered: the first rule whose words appear in the name wins, so specific
// words ("cold brew", "ice cream") sit above general ones ("coffee", "cream").
const RULES: [FoodIconKey, string[]][] = [
  ["iceCream", ["ice cream", "gelato", "sundae", "kulfi", "falooda"]],
  ["cocktail", ["cocktail", "mojito", "martini", "margarita", "mocktail"]],
  ["wine", ["wine", "sangria"]],
  ["beer", ["beer", "lager", "ale "]],
  ["juice", ["juice", "lemonade", "nimbu", "orange", "citrus", "shot"]],
  ["cup", ["shake", "smoothie", "soda", "cola", "cooler", "boba", "bubble tea", "iced tea", "cold brew", "frappe"]],
  ["milk", ["lassi", "milk", "chaas", "buttermilk"]],
  ["coffee", ["coffee", "espresso", "latte", "cappuccino", "americano", "mocha", "flat white", "tea", "chai", "pour-over"]],
  ["croissant", ["croissant", "danish", "puff", "pastry"]],
  ["donut", ["donut", "doughnut"]],
  ["cookie", ["cookie", "biscuit", "rusk", "macaron"]],
  ["cakeSlice", ["cake", "cheesecake", "tiramisu", "brownie", "pancake", "waffle", "cupcake", "muffin"]],
  ["candy", ["chocolate", "fudge", "ladoo", "laddu", "barfi", "katli", "peda", "mithai", "halwa", "jalebi", "sweet"]],
  ["dessert", ["dessert", "brûlée", "brulee", "pudding", "kheer", "jamun", "rasgulla", "rabri", "payasam", "custard"]],
  ["pizza", ["pizza", "margherita", "calzone"]],
  ["burger", ["burger", "sandwich", "sub ", "wrap", "roll", "frankie", "kathi", "shawarma", "taco", "burrito", "pav", "toast"]],
  ["seafood", ["prawn", "shrimp", "lobster", "crab", "squid", "calamari", "dim sum", "momo", "dumpling", "gyoza"]],
  ["fish", ["fish", "salmon", "tuna", "sushi", "pomfret", "surmai", "bangda"]],
  ["chicken", ["chicken", "wings", "drumstick", "tikka", "tandoori", "murgh"]],
  ["meat", ["mutton", "lamb", "goat", "beef", "pork", "keema", "kebab", "galouti", "nihari", "seekh", "ribs", "steak", "salami", "ham"]],
  ["egg", ["egg", "omelette", "omelet", "benedict", "bhurji"]],
  ["salad", ["salad", "bowl", "poke", "chaat", "raita"]],
  ["soup", ["soup", "noodle", "ramen", "pho", "hakka", "chowmein", "manchurian", "thukpa", "rasam", "pasta", "spaghetti", "penne", "cacio"]],
  ["pot", ["biryani", "pulao", "rice", "curry", "dal", "thali", "handi", "korma", "masala", "paneer", "sabzi", "khichdi", "sambar", "rajma", "chole", "nihari"]],
  ["bread", ["bread", "naan", "roti", "paratha", "kulcha", "focaccia", "bagel", "baguette", "pretzel", "dosa", "idli", "uttapam", "dhokla", "appam"]],
  ["snack", ["fries", "chips", "nachos", "popcorn", "samosa", "pakora", "bhaji", "vada", "rings", "fritter", "tikki"]],
  ["fruit", ["mango", "fruit", "watermelon", "pineapple", "berry", "papaya"]],
  ["coconut", ["coconut", "tender"]],
  ["nut", ["nut", "almond", "cashew", "kaju", "pista", "walnut", "peanut"]],
  ["greens", ["spinach", "palak", "lettuce", "herb", "pesto", "basil", "avocado"]],
  ["veg", ["veg", "carrot", "broccoli", "mushroom", "corn", "potato", "aloo", "gobi", "onion", "bhindi"]],
  ["spicy", ["spicy", "chilli", "chili", "peri", "hot ", "diavola", "nashville", "schezwan"]],
  ["gift", ["hamper", "gift", "box"]],
];

/** Pick a line icon for a dish from its name (and optionally its category). */
export function iconForName(name: string, category?: string): FoodIconKey {
  const hay = ` ${name.toLowerCase()} `;
  for (const [key, words] of RULES) if (words.some((w) => hay.includes(w))) return key;
  if (category) {
    const cat = ` ${category.toLowerCase()} `;
    for (const [key, words] of RULES) if (words.some((w) => cat.includes(w))) return key;
  }
  return "plate";
}
