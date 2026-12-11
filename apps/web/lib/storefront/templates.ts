// Ready-made storefront templates, one per kind of restaurant. Each sets the
// look (colours, type, hero, menu layout, card style) and carries demo
// content so it can be previewed at /s/demo/<id> before a restaurant picks
// it. Owners can then change colours, font, banner, text and sections.
// Pure data: no React, so it can be unit-tested.

import type { FoodIconKey } from "./food-icons";

export type FontKey = "sans" | "serif" | "elegant" | "rounded" | "condensed" | "mono";
export type HeroStyle = "split" | "fullbleed" | "centered" | "minimal" | "poster" | "stacked";
export type MenuLayout = "grid" | "list" | "compact" | "magazine";
export type CardStyle = "soft" | "outline" | "flat" | "elevated";

export interface ThemeTokens {
  primary: string;
  accent: string;
  background: string;
  surface: string;
  text: string;
  muted: string;
  font: FontKey;
  /** Corner radius in px for cards and buttons. */
  radius: number;
  dark: boolean;
}

export interface DemoItem {
  name: string;
  description: string;
  price: number;
  veg: boolean;
  icon: FoodIconKey;
  popular?: boolean;
}

export interface StoreTemplate {
  id: string;
  name: string;
  /** Kind of restaurant it suits. */
  bestFor: string;
  description: string;
  theme: ThemeTokens;
  hero: HeroStyle;
  menuLayout: MenuLayout;
  cardStyle: CardStyle;
  /** CSS background for the hero when no banner photo is uploaded. */
  heroBackground: string;
  heroIcon: FoodIconKey;
  /** The hero background (without a photo) is dark: light text on it. */
  heroDark?: boolean;
  demo: {
    name: string;
    tagline: string;
    bannerTitle: string;
    bannerSubtitle: string;
    announcement: string;
    about: string;
    offers: { code: string; text: string }[];
    categories: { name: string; items: DemoItem[] }[];
  };
}

export const FONT_STACKS: Record<FontKey, string> = {
  sans: "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  elegant: "'Playfair Display', 'Didot', 'Bodoni MT', Georgia, serif",
  rounded: "'Nunito', 'Quicksand', ui-rounded, 'SF Pro Rounded', system-ui, sans-serif",
  condensed: "'Oswald', 'Bebas Neue', 'Arial Narrow', Impact, sans-serif",
  mono: "ui-monospace, 'SF Mono', 'Cascadia Mono', Menlo, monospace",
};

export const FONT_LABELS: Record<FontKey, string> = {
  sans: "Modern sans",
  serif: "Classic serif",
  elegant: "Elegant display",
  rounded: "Friendly rounded",
  condensed: "Bold condensed",
  mono: "Typewriter",
};

const dots = (c: string) => `radial-gradient(${c} 1.2px, transparent 1.2px) 0 0 / 18px 18px`;

export const TEMPLATES: StoreTemplate[] = [
  {
    id: "cafe",
    name: "Café Bloom",
    bestFor: "Cafés & coffee shops",
    description: "Warm, airy and photo-friendly. Split hero, roomy menu cards.",
    theme: { primary: "#7c4a2d", accent: "#e9a23b", background: "#fbf7f2", surface: "#ffffff", text: "#2b1d14", muted: "#8a7466", font: "serif", radius: 16, dark: false },
    hero: "split",
    menuLayout: "grid",
    cardStyle: "soft",
    heroBackground: `${dots("#e9d8c6")}, linear-gradient(135deg, #f6eadb 0%, #f3dcc2 100%)`,
    heroIcon: "coffee",
    demo: {
      name: "Brew & Bloom Café",
      tagline: "Slow coffee, fresh bakes, good mornings",
      bannerTitle: "Your daily ritual, delivered",
      bannerSubtitle: "Single-origin pour-overs, croissants out of the oven at 8 and all-day breakfast.",
      announcement: "Breakfast combos at ₹249 until 11 am",
      about: "A neighbourhood café roasting small batches since 2019. Everything on the counter is baked in-house every morning.",
      offers: [{ code: "MORNING20", text: "20% off before 11 am" }, { code: "FIRSTBREW", text: "Free cookie on your first order" }],
      categories: [
        { name: "Coffee", items: [
          { name: "Flat White", description: "Double ristretto, silky milk", price: 210, veg: true, icon: "coffee", popular: true },
          { name: "Vietnamese Cold Brew", description: "18-hour brew, condensed milk", price: 240, veg: true, icon: "cup" },
          { name: "Hazelnut Latte", description: "House hazelnut syrup", price: 230, veg: true, icon: "milk" },
          { name: "Pour-over (Chikmagalur)", description: "Notes of cocoa & orange", price: 260, veg: true, icon: "coffee" },
        ] },
        { name: "Bakery", items: [
          { name: "Butter Croissant", description: "72-hour laminated dough", price: 160, veg: true, icon: "croissant", popular: true },
          { name: "Almond Danish", description: "Frangipane, toasted almonds", price: 190, veg: true, icon: "cookie" },
          { name: "Banana Bread", description: "Walnuts, brown butter", price: 150, veg: true, icon: "bread" },
        ] },
        { name: "All-day Breakfast", items: [
          { name: "Avocado Toast", description: "Sourdough, chilli flakes, feta", price: 320, veg: true, icon: "greens", popular: true },
          { name: "Eggs Benedict", description: "Poached eggs, hollandaise", price: 340, veg: false, icon: "egg" },
          { name: "Berry Pancakes", description: "Maple, mascarpone", price: 290, veg: true, icon: "cakeSlice" },
        ] },
      ],
    },
  },
  {
    id: "fine-dining",
    name: "Noir Gold",
    bestFor: "Fine dining & premium restaurants",
    description: "Dark, elegant and editorial, with gold accents and a magazine-style menu.",
    theme: { primary: "#c9a24b", accent: "#e8d29a", background: "#0f0e0c", surface: "#1a1815", text: "#f3ece0", muted: "#a59a86", font: "elegant", radius: 4, dark: true },
    hero: "fullbleed",
    menuLayout: "magazine",
    cardStyle: "outline",
    heroBackground: "radial-gradient(ellipse at 30% 20%, #3a2f1c 0%, #0f0e0c 60%), #0f0e0c",
    heroIcon: "wine",
    heroDark: true,
    demo: {
      name: "Saffron House",
      tagline: "Modern Indian, served with ceremony",
      bannerTitle: "An evening at Saffron House, at home",
      bannerSubtitle: "Our chef’s tasting favourites, packed to travel well.",
      announcement: "Chef’s tasting box for two now available on weekends",
      about: "Saffron House reimagines regional Indian cooking with seasonal produce and a fifteen-spice pantry ground in-house.",
      offers: [{ code: "SOIREE", text: "Complimentary dessert on orders over ₹2,500" }],
      categories: [
        { name: "To begin", items: [
          { name: "Galouti on Saffron Sheermal", description: "Melt-in-the-mouth lamb, rose petal", price: 845, veg: false, icon: "meat", popular: true },
          { name: "Tandoori Broccoli", description: "Cream cheese, burnt garlic", price: 595, veg: true, icon: "veg" },
          { name: "Smoked Burrata Chaat", description: "Tamarind gel, pomegranate", price: 645, veg: true, icon: "plate" },
        ] },
        { name: "Mains", items: [
          { name: "Nalli Nihari", description: "Slow-braised shank, 12 hours", price: 1295, veg: false, icon: "meat", popular: true },
          { name: "Morel & Pea Pulao", description: "Kashmiri morels, aged basmati", price: 1095, veg: true, icon: "pot" },
          { name: "Malabar Lobster Curry", description: "Raw mango, coconut", price: 1895, veg: false, icon: "seafood" },
        ] },
        { name: "Desserts", items: [
          { name: "Gulab Jamun Crème Brûlée", description: "Cardamom, pistachio dust", price: 495, veg: true, icon: "dessert" },
          { name: "Dark Chocolate Kulfi", description: "Sea salt, chilli", price: 445, veg: true, icon: "candy" },
        ] },
      ],
    },
  },
  {
    id: "burgers",
    name: "Stack Street",
    bestFor: "Burgers, QSR & fast food",
    description: "Loud, punchy, poster-style hero with big type and quick-add cards.",
    theme: { primary: "#e63b2e", accent: "#ffc61a", background: "#fff8e7", surface: "#ffffff", text: "#1b1b1b", muted: "#6b6458", font: "condensed", radius: 12, dark: false },
    hero: "poster",
    menuLayout: "grid",
    cardStyle: "elevated",
    heroBackground: "repeating-linear-gradient(-45deg, #ffc61a 0 22px, #ffd24d 22px 44px)",
    heroIcon: "burger",
    demo: {
      name: "Stack Burger Co.",
      tagline: "Smash burgers. Loaded fries. No nonsense.",
      bannerTitle: "SMASHED. STACKED. DELIVERED.",
      bannerSubtitle: "Hot off the griddle in 20 minutes, or the fries are on us.",
      announcement: "Free fries on orders above ₹499 today",
      about: "We smash fresh, never-frozen patties on a 250°C griddle. Buns baked daily, sauces made in-house.",
      offers: [{ code: "STACK50", text: "₹50 off on ₹399+" }, { code: "COMBO", text: "Burger + fries + drink at ₹299" }],
      categories: [
        { name: "Burgers", items: [
          { name: "Double Smash", description: "Two patties, cheddar, pickles, stack sauce", price: 289, veg: false, icon: "burger", popular: true },
          { name: "Crispy Paneer Burger", description: "Peri-peri paneer, slaw", price: 219, veg: true, icon: "burger" },
          { name: "Nashville Hot Chicken", description: "Fiery glaze, honey pickles", price: 269, veg: false, icon: "spicy" },
          { name: "Classic Veg", description: "Aloo-pea patty, lettuce, mayo", price: 149, veg: true, icon: "greens" },
        ] },
        { name: "Sides", items: [
          { name: "Loaded Cheese Fries", description: "Jalapeños, cheese sauce", price: 179, veg: true, icon: "snack", popular: true },
          { name: "Onion Rings", description: "Beer-battered", price: 129, veg: true, icon: "veg" },
          { name: "Wings (6 pc)", description: "Buffalo or BBQ", price: 249, veg: false, icon: "chicken" },
        ] },
        { name: "Shakes", items: [
          { name: "Oreo Thick Shake", description: "Real ice cream", price: 169, veg: true, icon: "cup" },
          { name: "Salted Caramel", description: "Whipped cream", price: 179, veg: true, icon: "milk" },
        ] },
      ],
    },
  },
  {
    id: "pizzeria",
    name: "Forno",
    bestFor: "Pizzerias & Italian",
    description: "Rustic Italian palette, centred hero and a classic list menu.",
    theme: { primary: "#b3261e", accent: "#2e7d32", background: "#fdf6ec", surface: "#fffdf8", text: "#2a1a12", muted: "#7d6a5c", font: "serif", radius: 10, dark: false },
    hero: "centered",
    menuLayout: "list",
    cardStyle: "flat",
    heroBackground: "linear-gradient(90deg, #2e7d32 0 33.3%, #fdf6ec 33.3% 66.6%, #b3261e 66.6%) top / 100% 8px no-repeat, radial-gradient(circle at 50% 120%, #f4dcc0, #fdf6ec 70%)",
    heroIcon: "pizza",
    demo: {
      name: "Forno Napoli",
      tagline: "Wood-fired, Neapolitan, 90 seconds at 450°",
      bannerTitle: "Pizza the way Naples makes it",
      bannerSubtitle: "48-hour fermented dough, San Marzano tomatoes, fior di latte.",
      announcement: "Tuesday: buy one large, get a margherita free",
      about: "Our oven came from Naples, and so did our pizzaiolo. Dough rests for 48 hours before it meets the fire.",
      offers: [{ code: "TUESDAY", text: "BOGO on large pizzas every Tuesday" }],
      categories: [
        { name: "Pizza Rosse", items: [
          { name: "Margherita", description: "San Marzano, fior di latte, basil", price: 395, veg: true, icon: "pizza", popular: true },
          { name: "Diavola", description: "Spicy salami, chilli honey", price: 545, veg: false, icon: "spicy" },
          { name: "Funghi e Tartufo", description: "Wild mushrooms, truffle oil", price: 525, veg: true, icon: "veg" },
        ] },
        { name: "Pizza Bianche", items: [
          { name: "Quattro Formaggi", description: "Gorgonzola, parmesan, mozzarella, scamorza", price: 565, veg: true, icon: "plate", popular: true },
          { name: "Pesto & Burrata", description: "Basil pesto, cherry tomatoes", price: 595, veg: true, icon: "greens" },
        ] },
        { name: "Pasta & Dolci", items: [
          { name: "Cacio e Pepe", description: "Pecorino, black pepper", price: 445, veg: true, icon: "soup" },
          { name: "Tiramisu", description: "Mascarpone, espresso", price: 325, veg: true, icon: "cakeSlice" },
        ] },
      ],
    },
  },
  {
    id: "bakery",
    name: "Sugar Puff",
    bestFor: "Bakeries, cakes & desserts",
    description: "Soft pastels and rounded type. Big friendly cards made for cakes.",
    theme: { primary: "#d94f86", accent: "#7bc6c0", background: "#fff5f8", surface: "#ffffff", text: "#40202e", muted: "#9b7584", font: "rounded", radius: 22, dark: false },
    hero: "stacked",
    menuLayout: "grid",
    cardStyle: "soft",
    heroBackground: `${dots("#f7c6d9")}, linear-gradient(160deg, #ffe4ee, #e3f6f4)`,
    heroIcon: "cake",
    demo: {
      name: "Sugar Loaf Bakery",
      tagline: "Cakes for every little celebration",
      bannerTitle: "Baked with love, delivered in 60 minutes",
      bannerSubtitle: "Eggless options on everything. Custom messages free.",
      announcement: "Order birthday cakes 4 hours ahead, free candles!",
      about: "A family bakery that started in our home kitchen. 100% eggless menu available.",
      offers: [{ code: "SWEET10", text: "10% off cakes above ₹999" }],
      categories: [
        { name: "Cakes", items: [
          { name: "Belgian Chocolate Truffle (½ kg)", description: "Eggless available", price: 649, veg: true, icon: "cake", popular: true },
          { name: "Red Velvet (½ kg)", description: "Cream cheese frosting", price: 699, veg: true, icon: "cakeSlice" },
          { name: "Fresh Mango Cream (½ kg)", description: "Alphonso, seasonal", price: 749, veg: true, icon: "fruit" },
        ] },
        { name: "Cupcakes & Treats", items: [
          { name: "Cupcake Box (6)", description: "Assorted flavours", price: 399, veg: true, icon: "cake", popular: true },
          { name: "Fudge Brownie", description: "Gooey centre", price: 120, veg: true, icon: "candy" },
          { name: "Macarons (6)", description: "Pistachio, rose, salted caramel", price: 450, veg: true, icon: "candy" },
        ] },
        { name: "Breads", items: [
          { name: "Garlic Herb Focaccia", description: "Olive oil, rosemary", price: 220, veg: true, icon: "bread" },
          { name: "Cinnamon Rolls (2)", description: "Cream cheese glaze", price: 180, veg: true, icon: "croissant" },
        ] },
      ],
    },
  },
  {
    id: "thali",
    name: "Annapurna",
    bestFor: "Pure veg, thali & Indian meals",
    description: "Festive saffron palette with a traditional border and a clear list menu.",
    theme: { primary: "#e8740c", accent: "#8a1c1c", background: "#fffaf0", surface: "#ffffff", text: "#3a2410", muted: "#8c7254", font: "serif", radius: 14, dark: false },
    hero: "centered",
    menuLayout: "list",
    cardStyle: "outline",
    heroBackground: "repeating-linear-gradient(90deg, #e8740c 0 14px, #ffc94d 14px 28px) top / 100% 10px no-repeat, radial-gradient(circle at 50% 0%, #ffe6bf, #fffaf0 65%)",
    heroIcon: "pot",
    demo: {
      name: "Annapurna Thali House",
      tagline: "Pure veg · Gujarati & Rajasthani thalis",
      bannerTitle: "Ghar jaisa khana, unlimited love",
      bannerSubtitle: "Fresh thalis cooked twice a day with pure ghee. Jain options on request.",
      announcement: "Navratri vrat thali available all week",
      about: "Three generations of home cooks. No onion, no garlic options for every dish.",
      offers: [{ code: "THALI100", text: "₹100 off on 2 thalis" }],
      categories: [
        { name: "Thalis", items: [
          { name: "Gujarati Thali", description: "3 sabzi, dal, kadhi, rotli, rice, farsan, sweet", price: 349, veg: true, icon: "pot", popular: true },
          { name: "Rajasthani Thali", description: "Dal baati churma, gatte, ker sangri", price: 399, veg: true, icon: "bread" },
          { name: "Mini Thali", description: "2 sabzi, dal, 4 rotli, rice", price: 229, veg: true, icon: "pot" },
        ] },
        { name: "Farsan", items: [
          { name: "Khaman Dhokla", description: "Tempered with mustard & chilli", price: 120, veg: true, icon: "bread", popular: true },
          { name: "Patra", description: "Colocasia rolls", price: 140, veg: true, icon: "greens" },
          { name: "Kachori (2)", description: "Moong dal, tamarind chutney", price: 90, veg: true, icon: "seafood" },
        ] },
        { name: "Sweets", items: [
          { name: "Shrikhand", description: "Kesar elaichi", price: 110, veg: true, icon: "iceCream" },
          { name: "Moong Dal Halwa", description: "Pure ghee", price: 150, veg: true, icon: "dessert" },
        ] },
      ],
    },
  },
  {
    id: "asian",
    name: "Red Lantern",
    bestFor: "Chinese, Pan-Asian & sushi",
    description: "Ink black and lantern red, bold split hero and compact menu rows.",
    theme: { primary: "#d7263d", accent: "#f2b134", background: "#121212", surface: "#1d1d1d", text: "#f5f5f5", muted: "#a8a8a8", font: "sans", radius: 8, dark: true },
    hero: "split",
    menuLayout: "compact",
    cardStyle: "flat",
    heroBackground: "radial-gradient(circle at 80% 30%, #5a0f17 0%, #121212 55%)",
    heroIcon: "soup",
    heroDark: true,
    demo: {
      name: "Wok & Roll",
      tagline: "Indo-Chinese, dim sum & sushi",
      bannerTitle: "Wok-fired in 4 minutes flat",
      bannerSubtitle: "High-flame woks, hand-pleated dim sum, sushi rolled to order.",
      announcement: "Dim sum basket of 8 at ₹399, all day",
      about: "Our chefs trained in Kolkata’s Tangra and in Bangkok. Two kitchens, one wok-hei obsession.",
      offers: [{ code: "WOK15", text: "15% off on ₹600+" }],
      categories: [
        { name: "Dim Sum", items: [
          { name: "Crystal Veg Dumplings (4)", description: "Water chestnut, chives", price: 229, veg: true, icon: "seafood", popular: true },
          { name: "Chicken Sui Mai (4)", description: "Open-top, prawn roe", price: 269, veg: false, icon: "seafood" },
          { name: "Truffle Edamame Dumplings", description: "Truffle oil", price: 289, veg: true, icon: "sprout" },
        ] },
        { name: "Wok", items: [
          { name: "Chilli Garlic Noodles", description: "Burnt garlic, spring onion", price: 249, veg: true, icon: "soup", popular: true },
          { name: "Kung Pao Chicken", description: "Peanuts, dried chilli", price: 329, veg: false, icon: "spicy" },
          { name: "Veg Manchurian Gravy", description: "Classic Tangra style", price: 259, veg: true, icon: "soup" },
        ] },
        { name: "Sushi", items: [
          { name: "Avocado Cream Cheese Roll (8)", description: "Sesame, kewpie", price: 449, veg: true, icon: "fish" },
          { name: "Spicy Salmon Roll (8)", description: "Sriracha mayo", price: 599, veg: false, icon: "fish" },
        ] },
      ],
    },
  },
  {
    id: "cloud-kitchen",
    name: "Neon Night",
    bestFor: "Cloud kitchens & late-night delivery",
    description: "Dark mode with neon gradients, minimal hero, menu first.",
    theme: { primary: "#8b5cf6", accent: "#22d3ee", background: "#0b0b14", surface: "#151524", text: "#eceaff", muted: "#9a97c0", font: "sans", radius: 18, dark: true },
    hero: "minimal",
    menuLayout: "grid",
    cardStyle: "elevated",
    heroBackground: "linear-gradient(120deg, #2a1065 0%, #0b0b14 50%, #063f4a 100%)",
    heroIcon: "moon",
    heroDark: true,
    demo: {
      name: "Midnight Bowls",
      tagline: "Delivery-only · open till 4 am",
      bannerTitle: "Late-night cravings, sorted",
      bannerSubtitle: "Rice bowls, wraps and desserts, packed to stay hot for 45 minutes.",
      announcement: "After 11 pm: free brownie on ₹349+",
      about: "A delivery-first kitchen built for the night shift. We open when other kitchens close.",
      offers: [{ code: "NIGHTOWL", text: "Free brownie after 11 pm" }, { code: "BOWL2", text: "2 bowls at ₹449" }],
      categories: [
        { name: "Rice Bowls", items: [
          { name: "Butter Chicken Bowl", description: "Jeera rice, makhani, pickled onion", price: 249, veg: false, icon: "soup", popular: true },
          { name: "Paneer Tikka Bowl", description: "Mint rice, tikka masala", price: 229, veg: true, icon: "salad" },
          { name: "Korean Chicken Bowl", description: "Gochujang glaze, kimchi", price: 279, veg: false, icon: "salad" },
        ] },
        { name: "Wraps", items: [
          { name: "Chicken Shawarma Wrap", description: "Garlic toum, fries inside", price: 199, veg: false, icon: "burger", popular: true },
          { name: "Falafel Wrap", description: "Hummus, pickled veg", price: 179, veg: true, icon: "burger" },
        ] },
        { name: "Desserts", items: [
          { name: "Molten Lava Cake", description: "Warm centre", price: 149, veg: true, icon: "candy" },
          { name: "Biscoff Cheesecake Jar", description: "Lotus crumble", price: 179, veg: true, icon: "dessert" },
        ] },
      ],
    },
  },
  {
    id: "juice-bar",
    name: "Fresh Squeeze",
    bestFor: "Juice bars, smoothies & healthy food",
    description: "Bright lime and citrus, rounded type and a light, sporty feel.",
    theme: { primary: "#4caf2a", accent: "#ff9f1c", background: "#f6fff0", surface: "#ffffff", text: "#1d3311", muted: "#6f8a5f", font: "rounded", radius: 24, dark: false },
    hero: "stacked",
    menuLayout: "grid",
    cardStyle: "outline",
    heroBackground: "radial-gradient(circle at 15% 30%, #d9f99d 0 120px, transparent 121px), radial-gradient(circle at 85% 70%, #ffe0a8 0 150px, transparent 151px), #f6fff0",
    heroIcon: "cup",
    demo: {
      name: "Squeeze Juice Co.",
      tagline: "Cold-pressed · no sugar added",
      bannerTitle: "Feel good, one sip at a time",
      bannerSubtitle: "Cold-pressed juices, protein smoothies and power bowls.",
      announcement: "New: Immunity shots, 3 for ₹199",
      about: "We press every bottle to order, with no added sugar, water or preservatives.",
      offers: [{ code: "DETOX", text: "Buy 5 juices, get 1 free" }],
      categories: [
        { name: "Cold-pressed", items: [
          { name: "Green Detox", description: "Spinach, apple, cucumber, lemon", price: 189, veg: true, icon: "greens", popular: true },
          { name: "ABC", description: "Apple, beetroot, carrot", price: 169, veg: true, icon: "veg" },
          { name: "Watermelon Mint", description: "Seasonal", price: 149, veg: true, icon: "fruit" },
        ] },
        { name: "Smoothies", items: [
          { name: "Peanut Butter Banana", description: "Whey or vegan protein", price: 219, veg: true, icon: "banana", popular: true },
          { name: "Mixed Berry", description: "Greek yoghurt, honey", price: 229, veg: true, icon: "grape" },
        ] },
        { name: "Bowls", items: [
          { name: "Açaí Bowl", description: "Granola, banana, chia", price: 329, veg: true, icon: "soup" },
          { name: "Quinoa Power Bowl", description: "Chickpeas, tahini", price: 299, veg: true, icon: "salad" },
        ] },
      ],
    },
  },
  {
    id: "sweet-shop",
    name: "Mithai Mahal",
    bestFor: "Sweet shops, namkeen & gifting",
    description: "Royal maroon and gold, ornate centred hero, elegant list.",
    theme: { primary: "#7b1e3a", accent: "#d4a017", background: "#fff9ee", surface: "#fffdf7", text: "#3b1020", muted: "#8c6a55", font: "elegant", radius: 6, dark: false },
    hero: "centered",
    menuLayout: "magazine",
    cardStyle: "outline",
    heroBackground: "repeating-linear-gradient(45deg, rgba(212,160,23,.12) 0 2px, transparent 2px 14px), radial-gradient(circle at 50% 10%, #fde9c4, #fff9ee 70%)",
    heroIcon: "sparkle",
    demo: {
      name: "Mithai Mahal",
      tagline: "Since 1962 · pure desi ghee",
      bannerTitle: "Celebrate with Mithai Mahal",
      bannerSubtitle: "Festive gift boxes, fresh sweets and namkeen, shipped in insulated boxes.",
      announcement: "Diwali gift hampers: order a week ahead for 10% off",
      about: "Our kaju katli recipe has not changed in sixty years. Everything is made in pure desi ghee.",
      offers: [{ code: "FESTIVE10", text: "10% off on gift boxes" }],
      categories: [
        { name: "Signature Sweets", items: [
          { name: "Kaju Katli (500 g)", description: "Silver varq", price: 650, veg: true, icon: "candy", popular: true },
          { name: "Motichoor Ladoo (500 g)", description: "Desi ghee", price: 380, veg: true, icon: "candy" },
          { name: "Rasmalai (4 pc)", description: "Saffron milk", price: 240, veg: true, icon: "dessert" },
        ] },
        { name: "Gift Boxes", items: [
          { name: "Royal Assorted Box (1 kg)", description: "8 varieties", price: 1250, veg: true, icon: "gift", popular: true },
          { name: "Dry Fruit Delight", description: "Anjeer, dates, pista rolls", price: 1450, veg: true, icon: "nut" },
        ] },
        { name: "Namkeen", items: [
          { name: "Ratlami Sev (400 g)", description: "Spicy & crunchy", price: 180, veg: true, icon: "bread" },
          { name: "Khatta Meetha Mix (400 g)", description: "Classic", price: 170, veg: true, icon: "nut" },
        ] },
      ],
    },
  },
  {
    id: "south-indian",
    name: "Banana Leaf",
    bestFor: "South Indian, tiffin & udupi",
    description: "Banana-leaf green and turmeric, simple split hero, compact tiffin menu.",
    theme: { primary: "#2f7d32", accent: "#f2a900", background: "#fbfdf4", surface: "#ffffff", text: "#1f2a12", muted: "#6d7a5a", font: "sans", radius: 12, dark: false },
    hero: "split",
    menuLayout: "compact",
    cardStyle: "soft",
    heroBackground: "repeating-linear-gradient(100deg, #e4f2d8 0 18px, #d7ebc5 18px 36px)",
    heroIcon: "coconut",
    demo: {
      name: "Dosa Point",
      tagline: "Crisp dosas & filter coffee since 1998",
      bannerTitle: "Crisp, hot, straight off the tawa",
      bannerSubtitle: "Stone-ground batter, coconut chutney made every hour, degree coffee.",
      announcement: "Filter coffee free with every dosa before 10 am",
      about: "An udupi-style tiffin room. Our batter ferments overnight and is ground on stone.",
      offers: [{ code: "TIFFIN", text: "Any 2 tiffins + 2 coffees at ₹299" }],
      categories: [
        { name: "Dosa", items: [
          { name: "Mysore Masala Dosa", description: "Red chutney, potato palya", price: 140, veg: true, icon: "bread", popular: true },
          { name: "Ghee Roast", description: "Paper thin, pure ghee", price: 150, veg: true, icon: "cakeSlice" },
          { name: "Onion Rava Dosa", description: "Crispy semolina", price: 130, veg: true, icon: "veg" },
        ] },
        { name: "Tiffin", items: [
          { name: "Idli Vada Combo", description: "2 idli, 1 vada, sambar", price: 95, veg: true, icon: "bread", popular: true },
          { name: "Ven Pongal", description: "Pepper, cashew, ghee", price: 110, veg: true, icon: "pot" },
          { name: "Medu Vada (2)", description: "Crisp outside, fluffy in", price: 80, veg: true, icon: "donut" },
        ] },
        { name: "Beverages", items: [
          { name: "Filter Coffee", description: "Degree coffee, dabara set", price: 45, veg: true, icon: "coffee" },
          { name: "Badam Milk", description: "Hot or cold", price: 70, veg: true, icon: "milk" },
        ] },
      ],
    },
  },
  {
    id: "biryani",
    name: "Dum Royale",
    bestFor: "Biryani, kebabs & Mughlai",
    description: "Deep emerald and saffron, poster hero and big image cards.",
    theme: { primary: "#0f5132", accent: "#f0a202", background: "#f7f4ec", surface: "#ffffff", text: "#1e2a22", muted: "#6c7469", font: "condensed", radius: 14, dark: false },
    hero: "poster",
    menuLayout: "magazine",
    cardStyle: "elevated",
    heroBackground: "radial-gradient(circle at 70% 40%, #1b7a4d 0%, #0f5132 55%, #0a3a24 100%)",
    heroIcon: "chicken",
    heroDark: true,
    demo: {
      name: "Biryani Badshah",
      tagline: "Hyderabadi dum biryani & kebabs",
      bannerTitle: "Sealed. Slow-cooked. Royal.",
      bannerSubtitle: "Every handi is sealed with dough and cooked on dum for 90 minutes.",
      announcement: "Family handi (serves 4) at ₹999 this weekend",
      about: "Kacchi-style biryani from a recipe brought from Old Hyderabad. Aged basmati, Persian saffron.",
      offers: [{ code: "HANDI", text: "Free raita & salan with every handi" }],
      categories: [
        { name: "Biryani", items: [
          { name: "Hyderabadi Chicken Dum Biryani", description: "Kacchi style, saffron", price: 329, veg: false, icon: "pot", popular: true },
          { name: "Mutton Biryani", description: "Tender goat, 90-minute dum", price: 429, veg: false, icon: "meat" },
          { name: "Subz Dum Biryani", description: "Seasonal veg, mint", price: 269, veg: true, icon: "veg" },
        ] },
        { name: "Kebabs", items: [
          { name: "Chicken Seekh (4)", description: "Charcoal grilled", price: 299, veg: false, icon: "meat", popular: true },
          { name: "Paneer Tikka (6)", description: "Hung curd marinade", price: 279, veg: true, icon: "plate" },
        ] },
        { name: "Extras", items: [
          { name: "Double Ka Meetha", description: "Bread pudding, dry fruits", price: 129, veg: true, icon: "bread" },
          { name: "Mirchi Ka Salan", description: "Peanut-sesame gravy", price: 89, veg: true, icon: "spicy" },
        ] },
      ],
    },
  },
];

export const TEMPLATE_IDS = TEMPLATES.map((t) => t.id);

export function getTemplate(id: string | null | undefined): StoreTemplate {
  return TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
}

/** Owner overrides from Storefront.theme on top of a template's tokens. */
export interface ThemeOverrides {
  primary?: string;
  accent?: string;
  background?: string;
  text?: string;
  font?: string;
  radius?: number;
  menuLayout?: MenuLayout;
  dark?: boolean;
}

const HEX = /^#[0-9a-fA-F]{6}$/;

export function resolveTheme(template: StoreTemplate, overrides: ThemeOverrides | null | undefined) {
  const o = overrides ?? {};
  const t: ThemeTokens = { ...template.theme };
  if (o.primary && HEX.test(o.primary)) t.primary = o.primary;
  if (o.accent && HEX.test(o.accent)) t.accent = o.accent;
  if (o.background && HEX.test(o.background)) t.background = o.background;
  if (o.text && HEX.test(o.text)) t.text = o.text;
  if (o.font && o.font in FONT_STACKS) t.font = o.font as FontKey;
  if (typeof o.radius === "number" && o.radius >= 0 && o.radius <= 32) t.radius = o.radius;
  if (typeof o.dark === "boolean") t.dark = o.dark;
  return {
    tokens: t,
    menuLayout: (o.menuLayout ?? template.menuLayout) as MenuLayout,
  };
}

/** Black or white text for a solid colour (WCAG relative luminance). */
export function onColor(hex: string): string {
  if (!HEX.test(hex)) return "#ffffff";
  const ch = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  return lum > 0.4 ? "#141414" : "#ffffff";
}

export const SECTION_LABELS: Record<string, string> = {
  hero: "Banner",
  announcement: "Announcement bar",
  offers: "Offers & coupons",
  featured: "Featured dishes",
  loyalty: "Loyalty program",
  menu: "Menu",
  about: "About us",
  gallery: "Gallery strip",
  branches: "Outlets & hours",
  contact: "Contact & social",
};

export const DEFAULT_SECTIONS = [
  "announcement",
  "hero",
  "offers",
  "featured",
  "loyalty",
  "menu",
  "about",
  "gallery",
  "branches",
  "contact",
].map((id) => ({ id, visible: true }));

/** Stored section list, with any missing sections added at the end (shown). */
export function normaliseSections(stored: unknown): { id: string; visible: boolean }[] {
  const list = Array.isArray(stored)
    ? (stored as { id?: unknown; visible?: unknown }[])
        .filter((s) => typeof s?.id === "string" && s.id in SECTION_LABELS)
        .map((s) => ({ id: s.id as string, visible: s.visible !== false }))
    : [];
  const seen = new Set(list.map((s) => s.id));
  return [...list, ...DEFAULT_SECTIONS.filter((s) => !seen.has(s.id))];
}
