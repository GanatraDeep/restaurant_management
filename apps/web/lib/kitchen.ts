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
  { key: "dishes", href: "/sop/dishes", title: { en: "Dish Library", hi: "डिश लाइब्रेरी", gu: "ડીશ લાઇબ્રેરી", mr: "डिश लायब्ररी" }, sub: { en: "Recipes, photos, Jain versions", hi: "रेसिपी, फोटो, जैन वर्ज़न", gu: "વાનગીઓ, ફોટા, જૈન સંસ્કરણો", mr: "पाककृती, फोटो, जैन आवृत्त्या" }, tone: "maroon" },
  { key: "cleaning", href: "/sop/guides/cleaning", title: { en: "Cleaning & Washing", hi: "सफाई और धुलाई", gu: "સફાઈ અને ધોવા", mr: "स्वच्छता आणि धुणे" }, sub: { en: "Greens, roots, wash station", hi: "सब्ज़ी धुलाई, वॉश स्टेशन", gu: "ગ્રીન્સ, મૂળ, વોશ સ્ટેશન", mr: "हिरव्या भाज्या, मुळे, वॉश स्टेशन" }, tone: "mint" },
  { key: "storage", href: "/sop/guides/storage", title: { en: "Storage", hi: "स्टोरेज", gu: "સંગ્રહ", mr: "स्टोरेज" }, sub: { en: "Fridge & freezer", hi: "फ्रिज और फ्रीज़र", gu: "ફ્રિજ અને ફ્રીઝર", mr: "फ्रीज आणि फ्रीजर" }, tone: "ice" },
  { key: "hygiene", href: "/sop/guides/hygiene", title: { en: "Hygiene Tips", hi: "हाइजीन टिप्स", gu: "સ્વચ્છતા ટિપ્સ", mr: "स्वच्छता टिपा" }, sub: { en: "Oil log, Jain protocol, checks", hi: "तेल लॉग, जैन प्रोटोकॉल", gu: "ઓઈલ લોગ, જૈન પ્રોટોકોલ, ચેક્સ", mr: "ऑइल लॉग, जैन प्रोटोकॉल, चेक" }, tone: "gold" },
  { key: "delivery", href: "/sop/delivery", title: { en: "Delivery & Online", hi: "डिलीवरी और ऑनलाइन", gu: "ડિલિવરી અને ઓનલાઇન", mr: "वितरण आणि ऑनलाइन" }, sub: { en: "Every channel's playbook", hi: "हर चैनल के निर्देश", gu: "દરેક ચેનલની પ્લેબુક", mr: "प्रत्येक चॅनेलचे प्लेबुक" }, tone: "peach" },
  { key: "checklists", href: "/sop/checklists", title: { en: "Checklists & Logs", hi: "चेकलिस्ट और लॉग", gu: "ચેકલિસ્ટ્સ અને લોગ્સ", mr: "चेकलिस्ट आणि लॉग" }, sub: { en: "Daily ticks, in/out ledger", hi: "रोज़ की जांच, आवक-जावक", gu: "દૈનિક ટીક્સ, ખાતાવહીમાં/બહાર", mr: "दैनिक टिक्स, इन/आउट लेजर" }, tone: "veg" },
  { key: "party", href: "/sop/guides/party", title: { en: "Party List", hi: "पार्टी लिस्ट", gu: "પાર્ટી યાદી", mr: "पक्ष यादी" }, sub: { en: "Event packing + WhatsApp", hi: "इवेंट सामान + व्हाट्सएप", gu: "ઇવેન્ટ પેકિંગ + WhatsApp", mr: "इव्हेंट पॅकिंग + WhatsApp" }, tone: "plum" },
  { key: "directory", href: "/sop/directory", title: { en: "Directory", hi: "डायरेक्टरी", gu: "ડિરેક્ટરી", mr: "निर्देशिका" }, sub: { en: "Vendors — tap to call", hi: "वेंडर — टैप करके कॉल", gu: "વિક્રેતાઓ - કૉલ કરવા માટે ટેપ કરો", mr: "विक्रेते - कॉल करण्यासाठी टॅप करा" }, tone: "sky" },
  { key: "amc", href: "/sop/amc", title: { en: "AMC & Licences", hi: "AMC और लाइसेंस", gu: "AMC અને લાઇસન્સ", mr: "AMC आणि परवाने" }, sub: { en: "Due dates, renewals", hi: "ड्यू डेट, रिन्यूअल", gu: "નિયત તારીખો, નવીકરણ", mr: "देय तारखा, नूतनीकरण" }, tone: "lavender", managerOnly: true },
  { key: "costing", href: "/sop/costing", title: { en: "Food Costing", hi: "फूड कॉस्टिंग", gu: "ફૂડ કોસ્ટિંગ", mr: "अन्न खर्च" }, sub: { en: "Cost to make vs menu price", hi: "लागत बनाम मेन्यू कीमत", gu: "બનાવવાની કિંમત વિ મેનુ કિંમત", mr: "मेन्यूची किंमत विरुद्ध बनवण्याची किंमत" }, tone: "deepgold", managerOnly: true },
  { key: "photos", href: "/sop/photos", title: { en: "Photo Log", hi: "फोटो लॉग", gu: "ફોટો લોગ", mr: "फोटो लॉग" }, sub: { en: "Plated photos from chefs", hi: "शेफ की प्लेटिंग फोटो", gu: "રસોઇયા ના ફોટા પ્લેટેડ", mr: "शेफचे फोटो लावले" }, tone: "coral", managerOnly: true },
  { key: "training", href: "/sop/training", title: { en: "Training & Outlets", hi: "ट्रेनिंग और आउटलेट", gu: "તાલીમ અને આઉટલેટ્સ", mr: "प्रशिक्षण आणि आउटलेट" }, sub: { en: "Who read what, every outlet", hi: "किसने क्या पढ़ा", gu: "કોણ શું વાંચે છે, દરેક આઉટલેટ", mr: "कोण काय वाचतो, प्रत्येक आउटलेट" }, tone: "teal", managerOnly: true },
  { key: "community", href: "/sop/community", title: { en: "Community", hi: "कम्युनिटी", gu: "સમુદાય", mr: "समुदाय" }, sub: { en: "Your private circle — owner only", hi: "आपका प्राइवेट सर्कल — सिर्फ ओनर", gu: "તમારું ખાનગી વર્તુળ — ફક્ત માલિક", mr: "तुमचे खाजगी मंडळ — फक्त मालक" }, tone: "sky", managerOnly: true, ownerOnly: true },
];

export const GUIDE_SECTION_META: Record<string, { title: LText; sub: LText; tone: Tone; starterHint: LText }> = {
  CLEANING: { title: { en: "Cleaning & Washing", hi: "सफाई और धुलाई", gu: "સફાઈ અને ધોવા", mr: "स्वच्छता आणि धुणे" }, sub: { en: "Tap a topic for its steps", hi: "स्टेप्स के लिए टॉपिक टैप करें", gu: "કોઈ વિષયને તેના પગલાં માટે ટૅપ કરો", mr: "एखाद्या विषयाच्या पायऱ्यांसाठी त्यावर टॅप करा" }, tone: "mint", starterHint: { en: "Greens, roots, cut veg, fruit, wash station" } },
  STORAGE: { title: { en: "Storage", hi: "स्टोरेज", gu: "સંગ્રહ", mr: "स्टोरेज" }, sub: { en: "What goes where, and how long", hi: "क्या कहाँ और कितने समय", gu: "શું ક્યાં જાય છે અને ક્યાં સુધી", mr: "काय कुठे जाते, किती काळ" }, tone: "ice", starterHint: { en: "Refrigerator and deep freezer tables" } },
  HYGIENE: { title: { en: "Hygiene Tips", hi: "हाइजीन टिप्स", gu: "સ્વચ્છતા ટિપ્સ", mr: "स्वच्छता टिपा" }, sub: { en: "Each tab shows how often to check", hi: "हर टैब में जांच कितनी बार", gu: "દરેક ટેબ બતાવે છે કે કેટલી વાર તપાસ કરવી", mr: "प्रत्येक टॅब किती वेळा तपासायचे ते दाखवते" }, tone: "gold", starterHint: { en: "Oil change log, Jain protocol and 7 hygiene checks" } },
  PARTY: { title: { en: "Party / Event List", hi: "पार्टी / इवेंट लिस्ट", gu: "પાર્ટી / ઇવેન્ટ સૂચિ", mr: "पार्टी / कार्यक्रम यादी" }, sub: { en: "Tick, set quantities, send on WhatsApp", hi: "टिक करें, मात्रा चुनें, व्हाट्सएप करें", gu: "ટિક કરો, જથ્થો સેટ કરો, વોટ્સએપ પર મોકલો", mr: "टिक करा, प्रमाण सेट करा, व्हॉट्सॲपवर पाठवा" }, tone: "plum", starterHint: { en: "About 70 event items with do's and don'ts" } },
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
  GROCERIES: { en: "Groceries", hi: "किराना", gu: "કરિયાણા", mr: "किराणा सामान" },
  VEGETABLES: { en: "Vegetables & Fruits", hi: "सब्ज़ी और फल", gu: "શાકભાજી અને ફળો", mr: "भाज्या आणि फळे" },
  DAIRY: { en: "Dairy", hi: "डेयरी", gu: "ડેરી", mr: "डेअरी" },
  PACKAGING: { en: "Packaging", hi: "पैकेजिंग", gu: "પેકેજિંગ", mr: "पॅकेजिंग" },
  GAS: { en: "Gas", hi: "गैस", gu: "ગેસ", mr: "गॅस" },
  STATIONERY: { en: "Stationery", hi: "स्टेशनरी", gu: "સ્ટેશનરી", mr: "स्टेशनरी" },
  PRINTER: { en: "Printer", hi: "प्रिंटर", gu: "પ્રિન્ટર", mr: "प्रिंटर" },
  TECH: { en: "Tech / IT", hi: "टेक / IT", gu: "ટેક / આઈટી", mr: "टेक / आयटी" },
  MECHANIC: { en: "Mechanic", hi: "मैकेनिक", gu: "મિકેનિક", mr: "मेकॅनिक" },
  MAINTENANCE: { en: "Maintenance", hi: "मेंटेनेंस", gu: "જાળવણી", mr: "देखभाल" },
  PEST_CONTROL: { en: "Pest control", hi: "पेस्ट कंट्रोल", gu: "જંતુ નિયંત્રણ", mr: "कीटक नियंत्रण" },
  LAUNDRY: { en: "Laundry", hi: "लॉन्ड्री", gu: "લોન્ડ્રી", mr: "लाँड्री" },
  DELIVERY: { en: "Delivery", hi: "डिलीवरी", gu: "ડિલિવરી", mr: "डिलिव्हरी" },
  EMERGENCY: { en: "Emergency", hi: "इमरजेंसी", gu: "કટોકટી", mr: "आणीबाणी" },
  OTHER: { en: "Other", hi: "अन्य", gu: "અન્ય", mr: "इतर" },
};

/** Shown under the JAIN button on a Jain dish. */
export const JAIN_POINTS: LText[] = [
  { en: "No onion, garlic, or root/underground vegetables (potato, carrot, beetroot, ginger) — use approved substitutes only.", hi: "प्याज़, लहसुन या जड़ वाली सब्ज़ियां (आलू, गाजर, चुकंदर, अदरक) नहीं — सिर्फ स्वीकृत विकल्प इस्तेमाल करें।", gu: "ડુંગળી, લસણ અથવા મૂળ/ભૂગર્ભ શાકભાજી (બટેટા, ગાજર, બીટરૂટ, આદુ) નહીં — માત્ર માન્ય અવેજીનો ઉપયોગ કરો.", mr: "कांदा, लसूण किंवा मूळ/भूगर्भातील भाज्या (बटाटा, गाजर, बीटरूट, आले) नाही - केवळ मान्यताप्राप्त पर्याय वापरा." },
  { en: "Use separate, clearly marked boards, knives, and containers for Jain prep to avoid cross-contact.", hi: "जैन प्रेप के लिए अलग, साफ चिह्नित बोर्ड, चाकू और डिब्बे इस्तेमाल करें।", gu: "ક્રોસ-કોન્ટેક્ટ ટાળવા માટે જૈન તૈયારી માટે અલગ, સ્પષ્ટ રીતે ચિહ્નિત બોર્ડ, છરીઓ અને કન્ટેનરનો ઉપયોગ કરો.", mr: "परस्पर-संपर्क टाळण्यासाठी जैन तयारीसाठी स्वतंत्र, स्पष्टपणे चिन्हांकित बोर्ड, चाकू आणि कंटेनर वापरा." },
  { en: "Double-check ready-made bases (hummus, sauces, pastes) for hidden onion/garlic before using in a Jain order.", hi: "जैन ऑर्डर में इस्तेमाल करने से पहले तैयार बेस (हम्मस, सॉस, पेस्ट) में छुपा प्याज़/लहसुन जांचें।", gu: "જૈન ક્રમમાં ઉપયોગ કરતા પહેલા છુપાયેલા ડુંગળી/લસણ માટે તૈયાર બેઝ (હમસ, સોસ, પેસ્ટ) બે વાર તપાસો.", mr: "जैन क्रमाने वापरण्यापूर्वी लपवलेल्या कांदा/लसूणसाठी रेडीमेड बेस (हम्मस, सॉस, पेस्ट) दोनदा तपासा." },
  { en: "Hing (asafoetida) may be used as an onion-garlic flavour substitute where appropriate.", hi: "जहां उचित हो वहां प्याज़-लहसुन के स्वाद के विकल्प के तौर पर हींग इस्तेमाल कर सकते हैं।", gu: "હિંગ (હીંગ)નો ઉપયોગ ડુંગળી-લસણના સ્વાદના વિકલ્પ તરીકે કરી શકાય છે.", mr: "हिंग (हिंग) कांदा-लसूण चवीनुसार पर्याय म्हणून वापरता येईल." },
  { en: "Confirm the order is tagged Jain before starting, and plate/pack it separately to avoid mix-ups at pass.", hi: "शुरू करने से पहले पक्का करें कि ऑर्डर जैन टैग है, और पास पर गड़बड़ी से बचने के लिए अलग प्लेट/पैक करें।", gu: "શરૂ કરતા પહેલા ઑર્ડરને જૈન ટૅગ કરેલ છે તેની પુષ્ટિ કરો અને પાસ સમયે મિક્સ-અપ્સ ટાળવા માટે તેને અલગથી પ્લેટ/પેક કરો.", mr: "सुरू करण्यापूर्वी ऑर्डर जैन टॅग केली आहे याची पुष्टी करा आणि पासवर मिक्स-अप टाळण्यासाठी ते स्वतंत्रपणे प्लेट/पॅक करा." },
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
