// RasoiOS look & content shared by the kitchen screens: the pastel colour
// families each section uses, the sections themselves, channel colours, and
// the Jain critical points shown on Jain dishes.

import type { LText } from "@nodedr-restaurant/types";

/** Pastel families (light + dark). Class strings are literal so Tailwind keeps them. */
export const TONES = {
  maroon: { tile: "bg-[#F7E8EE] dark:bg-[#3b1f2b]", ring: "border-[#AD4670]", text: "text-[#AD4670] dark:text-[#f0a3c2]", solid: "bg-[#AD4670] text-white" },
  gold: { tile: "bg-[#FBF0DC] dark:bg-[#3a2e14]", ring: "border-[#C4922B]", text: "text-[#9a6f14] dark:text-[#f2cd7a]", solid: "bg-[#C4922B] text-white" },
  veg: { tile: "bg-[#E7F3E8] dark:bg-[#17301b]", ring: "border-[#3D8B49]", text: "text-[#2f7139] dark:text-[#8fd49a]", solid: "bg-[#3D8B49] text-white" },
  chili: { tile: "bg-[#FBEAE3] dark:bg-[#3a1d18]", ring: "border-[#C9524F]", text: "text-[#b23f3c] dark:text-[#f2a19e]", solid: "bg-[#C9524F] text-white" },
  teal: { tile: "bg-[#E4F2F0] dark:bg-[#132e2b]", ring: "border-[#3E8B82]", text: "text-[#2f7169] dark:text-[#8fd6cd]", solid: "bg-[#3E8B82] text-white" },
  lavender: { tile: "bg-[#EEECF8] dark:bg-[#26233d]", ring: "border-[#7C6FB0]", text: "text-[#655a9c] dark:text-[#bdb3ee]", solid: "bg-[#7C6FB0] text-white" },
  sage: { tile: "bg-[#EBF3E6] dark:bg-[#1f2c1b]", ring: "border-[#6E9464]", text: "text-[#567a4d] dark:text-[#b2d3a9]", solid: "bg-[#6E9464] text-white" },
  peach: { tile: "bg-[#FBEBE3] dark:bg-[#3a2419]", ring: "border-[#D9825F]", text: "text-[#b9643f] dark:text-[#f5b89c]", solid: "bg-[#D9825F] text-white" },
  mint: { tile: "bg-[#E3F3E8] dark:bg-[#15301f]", ring: "border-[#4E9B6C]", text: "text-[#3b7f55] dark:text-[#93dbad]", solid: "bg-[#4E9B6C] text-white" },
  clay: { tile: "bg-[#F5E6D8] dark:bg-[#36271a]", ring: "border-[#B5713F]", text: "text-[#965b31] dark:text-[#e8b58f]", solid: "bg-[#B5713F] text-white" },
  ice: { tile: "bg-[#E1EFF5] dark:bg-[#142a35]", ring: "border-[#4B84A6]", text: "text-[#3a6c8a] dark:text-[#9fcbe6]", solid: "bg-[#4B84A6] text-white" },
  coral: { tile: "bg-[#F8E3E0] dark:bg-[#3a1f1c]", ring: "border-[#C96B62]", text: "text-[#a9534b] dark:text-[#f0aaa3]", solid: "bg-[#C96B62] text-white" },
  plum: { tile: "bg-[#EFE4F2] dark:bg-[#2f2134]", ring: "border-[#8A6699]", text: "text-[#73518a] dark:text-[#d2b3e0]", solid: "bg-[#8A6699] text-white" },
  sky: { tile: "bg-[#E8F0F6] dark:bg-[#17283a]", ring: "border-[#4A7FA6]", text: "text-[#3b6a8f] dark:text-[#a5c8e6]", solid: "bg-[#4A7FA6] text-white" },
  cardboard: { tile: "bg-[#F0E6D6] dark:bg-[#33281b]", ring: "border-[#8B6339]", text: "text-[#7a552d] dark:text-[#ddb98e]", solid: "bg-[#8B6339] text-white" },
  deepgold: {
    tile: "bg-[linear-gradient(122deg,#F8D25A_0%,#EAAE1F_22%,#C3860D_46%,#F2C043_68%,#B87C0A_88%,#D89A17_100%)]",
    ring: "border-[#8B6508]",
    text: "text-[#3A1F05]",
    solid: "bg-[#C3860D] text-white",
  },
} as const;
export type Tone = keyof typeof TONES;
export const tone = (k: string | null | undefined): (typeof TONES)[Tone] => TONES[(k as Tone) in TONES ? (k as Tone) : "sage"];
export const TONE_CYCLE: Tone[] = ["sage", "gold", "peach", "lavender", "teal", "sky"];

/** Brand red used for buttons on kitchen pages (the draft's maroon). */
export const BRAND = "bg-[#AD4670] text-white hover:bg-[#C25F87]";
/** The chrome-yellow Back button. */
export const BACK = "bg-[#D6A916] text-[#2E2100] shadow-[0_2px_8px_rgba(214,169,22,0.4)] hover:bg-[#E6BC3D]";

export type KitchenSectionKey =
  | "dishes" | "cleaning" | "storage" | "hygiene" | "delivery" | "checklists" | "party"
  | "amc" | "directory" | "costing" | "photos" | "training" | "community";

export interface KitchenSection {
  key: KitchenSectionKey;
  href: string;
  title: LText;
  sub: LText;
  tone: Tone;
  managerOnly?: boolean;
  /** Only the restaurant's owner sees it. */
  ownerOnly?: boolean;
}

export const KITCHEN_SECTIONS: KitchenSection[] = [
  { key: "dishes", href: "/sop/dishes", title: { en: "Dish Library", hi: "डिश लाइब्रेरी" }, sub: { en: "Recipes, photos, Jain versions", hi: "रेसिपी, फोटो, जैन वर्ज़न" }, tone: "maroon" },
  { key: "cleaning", href: "/sop/guides/cleaning", title: { en: "Cleaning & Washing", hi: "सफाई और धुलाई" }, sub: { en: "Greens, roots, wash station", hi: "सब्ज़ी धुलाई, वॉश स्टेशन" }, tone: "mint" },
  { key: "storage", href: "/sop/guides/storage", title: { en: "Storage", hi: "स्टोरेज" }, sub: { en: "Fridge & freezer", hi: "फ्रिज और फ्रीज़र" }, tone: "ice" },
  { key: "hygiene", href: "/sop/guides/hygiene", title: { en: "Hygiene Tips", hi: "हाइजीन टिप्स" }, sub: { en: "Oil log, Jain protocol, checks", hi: "तेल लॉग, जैन प्रोटोकॉल" }, tone: "gold" },
  { key: "delivery", href: "/sop/delivery", title: { en: "Delivery & Online", hi: "डिलीवरी और ऑनलाइन" }, sub: { en: "Every channel's playbook", hi: "हर चैनल के निर्देश" }, tone: "peach" },
  { key: "checklists", href: "/sop/checklists", title: { en: "Checklists & Logs", hi: "चेकलिस्ट और लॉग" }, sub: { en: "Daily ticks, in/out ledger", hi: "रोज़ की जांच, आवक-जावक" }, tone: "veg" },
  { key: "party", href: "/sop/guides/party", title: { en: "Party List", hi: "पार्टी लिस्ट" }, sub: { en: "Event packing + WhatsApp", hi: "इवेंट सामान + व्हाट्सएप" }, tone: "plum" },
  { key: "directory", href: "/sop/directory", title: { en: "Directory", hi: "डायरेक्टरी" }, sub: { en: "Vendors — tap to call", hi: "वेंडर — टैप करके कॉल" }, tone: "sky" },
  { key: "amc", href: "/sop/amc", title: { en: "AMC & Licences", hi: "AMC और लाइसेंस" }, sub: { en: "Due dates, renewals", hi: "ड्यू डेट, रिन्यूअल" }, tone: "lavender", managerOnly: true },
  { key: "costing", href: "/sop/costing", title: { en: "Food Costing", hi: "फूड कॉस्टिंग" }, sub: { en: "Cost to make vs menu price", hi: "लागत बनाम मेन्यू कीमत" }, tone: "deepgold", managerOnly: true },
  { key: "photos", href: "/sop/photos", title: { en: "Photo Log", hi: "फोटो लॉग" }, sub: { en: "Plated photos from chefs", hi: "शेफ की प्लेटिंग फोटो" }, tone: "coral", managerOnly: true },
  { key: "training", href: "/sop/training", title: { en: "Training & Outlets", hi: "ट्रेनिंग और आउटलेट" }, sub: { en: "Who read what, every outlet", hi: "किसने क्या पढ़ा" }, tone: "teal", managerOnly: true },
  { key: "community", href: "/sop/community", title: { en: "Community", hi: "कम्युनिटी" }, sub: { en: "Your private circle — owner only", hi: "आपका प्राइवेट सर्कल — सिर्फ ओनर" }, tone: "sky", managerOnly: true, ownerOnly: true },
];

export const GUIDE_SECTION_META: Record<string, { title: LText; sub: LText; tone: Tone; starterHint: LText }> = {
  CLEANING: { title: { en: "Cleaning & Washing", hi: "सफाई और धुलाई" }, sub: { en: "Tap a topic for its steps", hi: "स्टेप्स के लिए टॉपिक टैप करें" }, tone: "mint", starterHint: { en: "Greens, roots, cut veg, fruit, wash station" } },
  STORAGE: { title: { en: "Storage", hi: "स्टोरेज" }, sub: { en: "What goes where, and how long", hi: "क्या कहाँ और कितने समय" }, tone: "ice", starterHint: { en: "Refrigerator and deep freezer tables" } },
  HYGIENE: { title: { en: "Hygiene Tips", hi: "हाइजीन टिप्स" }, sub: { en: "Each tab shows how often to check", hi: "हर टैब में जांच कितनी बार" }, tone: "gold", starterHint: { en: "Oil change log, Jain protocol and 7 hygiene checks" } },
  PARTY: { title: { en: "Party / Event List", hi: "पार्टी / इवेंट लिस्ट" }, sub: { en: "Tick, set quantities, send on WhatsApp", hi: "टिक करें, मात्रा चुनें, व्हाट्सएप करें" }, tone: "plum", starterHint: { en: "About 70 event items with do's and don'ts" } },
};

/** Delivery channels: label and brand colour for the big channel buttons. */
export const CHANNEL_META: Record<string, { label: string; className: string }> = {
  HOUSE: { label: "Our standard", className: "bg-[#AD4670] text-white ring-2 ring-[#D6A916]" },
  OWN_APP: { label: "Own app", className: "bg-[#AD0F63] text-white ring-2 ring-[#D6A916]" },
  UBER: { label: "Uber", className: "bg-[#161616] text-white ring-2 ring-[#D6A916]" },
  PORTER: { label: "Porter", className: "bg-[#1B2A4A] text-white ring-2 ring-[#D6A916]" },
  ZOMATO: { label: "Zomato", className: "bg-[#E23744] text-white" },
  SWIGGY: { label: "Swiggy", className: "bg-[#FC8019] text-white" },
  OWN_DELIVERY: { label: "Own delivery", className: "bg-[#3E8B82] text-white" },
  TAKEAWAY: { label: "Takeaway", className: "bg-[#7C6FB0] text-white" },
  DINE_IN: { label: "Dine-in", className: "bg-[#6E9464] text-white" },
  OTHER: { label: "Other", className: "bg-[#6B6459] text-white" },
};

export const VENDOR_LABEL: Record<string, LText> = {
  GROCERIES: { en: "Groceries", hi: "किराना" },
  VEGETABLES: { en: "Vegetables & Fruits", hi: "सब्ज़ी और फल" },
  DAIRY: { en: "Dairy", hi: "डेयरी" },
  PACKAGING: { en: "Packaging", hi: "पैकेजिंग" },
  GAS: { en: "Gas", hi: "गैस" },
  STATIONERY: { en: "Stationery", hi: "स्टेशनरी" },
  PRINTER: { en: "Printer", hi: "प्रिंटर" },
  TECH: { en: "Tech / IT", hi: "टेक / IT" },
  MECHANIC: { en: "Mechanic", hi: "मैकेनिक" },
  MAINTENANCE: { en: "Maintenance", hi: "मेंटेनेंस" },
  PEST_CONTROL: { en: "Pest control", hi: "पेस्ट कंट्रोल" },
  LAUNDRY: { en: "Laundry", hi: "लॉन्ड्री" },
  DELIVERY: { en: "Delivery", hi: "डिलीवरी" },
  EMERGENCY: { en: "Emergency", hi: "इमरजेंसी" },
  OTHER: { en: "Other", hi: "अन्य" },
};

/** Shown under the JAIN button on a Jain dish. */
export const JAIN_POINTS: LText[] = [
  { en: "No onion, garlic, or root/underground vegetables (potato, carrot, beetroot, ginger) — use approved substitutes only.", hi: "प्याज़, लहसुन या जड़ वाली सब्ज़ियां (आलू, गाजर, चुकंदर, अदरक) नहीं — सिर्फ स्वीकृत विकल्प इस्तेमाल करें।" },
  { en: "Use separate, clearly marked boards, knives, and containers for Jain prep to avoid cross-contact.", hi: "जैन प्रेप के लिए अलग, साफ चिह्नित बोर्ड, चाकू और डिब्बे इस्तेमाल करें।" },
  { en: "Double-check ready-made bases (hummus, sauces, pastes) for hidden onion/garlic before using in a Jain order.", hi: "जैन ऑर्डर में इस्तेमाल करने से पहले तैयार बेस (हम्मस, सॉस, पेस्ट) में छुपा प्याज़/लहसुन जांचें।" },
  { en: "Hing (asafoetida) may be used as an onion-garlic flavour substitute where appropriate.", hi: "जहां उचित हो वहां प्याज़-लहसुन के स्वाद के विकल्प के तौर पर हींग इस्तेमाल कर सकते हैं।" },
  { en: "Confirm the order is tagged Jain before starting, and plate/pack it separately to avoid mix-ups at pass.", hi: "शुरू करने से पहले पक्का करें कि ऑर्डर जैन टैग है, और पास पर गड़बड़ी से बचने के लिए अलग प्लेट/पैक करें।" },
];

/** "**word**" → bold, safely (text is escaped by React). */
export function boldParts(text: string): { text: string; bold: boolean }[] {
  return text.split(/\*\*(.+?)\*\*/g).map((t, i) => ({ text: t, bold: i % 2 === 1 }));
}

/** YouTube / Vimeo / Google Drive link → embeddable URL; plain video files stay as they are. */
export function videoEmbed(url: string): { kind: "iframe" | "video"; src: string } | null {
  const u = url.trim();
  if (!u) return null;
  const yt = /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/.exec(u);
  if (yt) return { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${yt[1]}` };
  const vimeo = /vimeo\.com\/(\d+)/.exec(u);
  if (vimeo) return { kind: "iframe", src: `https://player.vimeo.com/video/${vimeo[1]}` };
  const drive = /drive\.google\.com\/file\/d\/([\w-]+)/.exec(u);
  if (drive) return { kind: "iframe", src: `https://drive.google.com/file/d/${drive[1]}/preview` };
  if (/\.(mp4|webm|mov)(\?|$)/i.test(u) || u.startsWith("/api/uploads/")) return { kind: "video", src: u };
  return null;
}

export const rupee = (n: number | null | undefined, digits = 2) =>
  n == null ? "—" : `₹${n.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
