// Rasoi OS — what each role can do inside the kitchen (SOP) module, section
// by section. Keys look like "kitchen.dishes.edit" and are added to the
// session's permission list, so the same guard and hasPermission() check them.
//
// A role without a saved grid (kitchenAccess = null) gets keys derived from
// the two older permissions, exactly matching what those gave before:
//   sop.manage → everything;  sop.view → read, fill checklists, add logs…
// The Owner role always has everything.

export type KitchenAction = "view" | "add" | "edit" | "delete";

export interface KitchenSection {
  key: string;
  label: { en: string; hi: string };
  actions: readonly KitchenAction[];
  /** Finer switches inside the section. */
  extras?: readonly { key: string; label: { en: string; hi: string } }[];
}

export const KITCHEN_SECTIONS: readonly KitchenSection[] = [
  {
    key: "dishes",
    label: { en: "Dish Library & prep recipes", hi: "डिश लाइब्रेरी और प्रेप रेसिपी" },
    actions: ["view", "add", "edit", "delete"],
    extras: [
      { key: "qty", label: { en: "See ingredient quantities", hi: "सामग्री की मात्रा देखें" } },
      { key: "cost", label: { en: "See costs, rates & selling prices", hi: "लागत, रेट और बिक्री मूल्य देखें" } },
      { key: "hidden", label: { en: "See sections hidden from staff", hi: "स्टाफ से छिपे सेक्शन देखें" } },
      { key: "photo", label: { en: "Send plated photos", hi: "प्लेटेड फोटो भेजें" } },
      { key: "share", label: { en: "Share a dish on WhatsApp", hi: "डिश WhatsApp पर शेयर करें" } },
    ],
  },
  { key: "cleaning", label: { en: "Cleaning & Washing", hi: "सफाई और धुलाई" }, actions: ["view", "add", "edit", "delete"] },
  { key: "storage", label: { en: "Storage", hi: "स्टोरेज" }, actions: ["view", "add", "edit", "delete"] },
  { key: "hygiene", label: { en: "Hygiene Tips", hi: "हाइजीन टिप्स" }, actions: ["view", "add", "edit", "delete"] },
  { key: "party", label: { en: "Party List", hi: "पार्टी लिस्ट" }, actions: ["view", "add", "edit", "delete"] },
  {
    key: "logs",
    label: { en: "Kitchen logs (oil change, items in / out)", hi: "किचन लॉग (तेल बदलना, सामान आना / जाना)" },
    actions: ["view", "add", "delete"],
  },
  { key: "delivery", label: { en: "Delivery & Online playbooks", hi: "डिलीवरी और ऑनलाइन" }, actions: ["view", "add", "edit", "delete"] },
  {
    key: "checklists",
    label: { en: "Checklists", hi: "चेकलिस्ट" },
    actions: ["view", "add", "edit", "delete"],
    extras: [
      { key: "fill", label: { en: "Tick / fill checklists", hi: "चेकलिस्ट भरें" } },
      { key: "correct", label: { en: "Change a ticked item", hi: "टिक किया हुआ बदलें" } },
      { key: "history", label: { en: "See past days", hi: "पिछले दिन देखें" } },
    ],
  },
  { key: "directory", label: { en: "Directory (vendors & contacts)", hi: "डायरेक्टरी" }, actions: ["view", "add", "edit", "delete"] },
  { key: "amc", label: { en: "AMC, licences & maintenance", hi: "AMC, लाइसेंस और मेंटेनेंस" }, actions: ["view", "add", "edit", "delete"] },
  {
    key: "costing",
    label: { en: "Food Costing & rate book", hi: "फूड कॉस्टिंग और रेट बुक" },
    actions: ["view", "edit"],
  },
  { key: "photos", label: { en: "Photo Log", hi: "फोटो लॉग" }, actions: ["view", "delete"] },
  { key: "training", label: { en: "Training (who read what)", hi: "ट्रेनिंग" }, actions: ["view"] },
  {
    key: "tools",
    label: { en: "Kitchen tools", hi: "किचन टूल्स" },
    actions: [],
    extras: [
      { key: "import", label: { en: "Import & export (Excel, starter library)", hi: "इम्पोर्ट और एक्सपोर्ट (Excel)" } },
      { key: "menulink", label: { en: "Link dishes to the POS menu", hi: "डिश को POS मेनू से जोड़ें" } },
      { key: "translate", label: { en: "Translate kitchen content", hi: "किचन सामग्री का अनुवाद" } },
    ],
  },
];

/** Every kitchen key, e.g. kitchen.dishes.view, kitchen.dishes.cost. */
export const KITCHEN_KEYS: readonly string[] = KITCHEN_SECTIONS.flatMap((s) => [
  ...s.actions.map((a) => `kitchen.${s.key}.${a}`),
  ...(s.extras ?? []).map((x) => `kitchen.${s.key}.${x.key}`),
]);

/** Limit the Dish Library to some dish sections: kitchen.dishes.cat.<sectionId>. */
export const KITCHEN_CATEGORY_PREFIX = "kitchen.dishes.cat.";

/** What the old "Read Kitchen SOPs & Fill Checklists" gave. */
export const KITCHEN_READ_KEYS: readonly string[] = [
  "kitchen.dishes.view", "kitchen.dishes.qty", "kitchen.dishes.photo", "kitchen.dishes.share",
  "kitchen.cleaning.view", "kitchen.storage.view", "kitchen.hygiene.view", "kitchen.party.view",
  "kitchen.logs.view", "kitchen.logs.add",
  "kitchen.delivery.view",
  "kitchen.checklists.view", "kitchen.checklists.fill",
  "kitchen.directory.view",
];

const isKitchenKey = (k: string) => KITCHEN_KEYS.includes(k) || k.startsWith(KITCHEN_CATEGORY_PREFIX);

/**
 * The kitchen keys a role holds. `stored` is the role's saved grid (null =
 * never saved: derive from sop.view / sop.manage).
 */
export function resolveKitchenAccess(
  roleName: string,
  permissions: readonly string[],
  stored: unknown,
): string[] {
  if (roleName === "OWNER") return [...KITCHEN_KEYS];
  if (Array.isArray(stored)) return stored.filter((k): k is string => typeof k === "string" && isKitchenKey(k));
  if (permissions.includes("sop.manage")) return [...KITCHEN_KEYS];
  if (permissions.includes("sop.view")) return [...KITCHEN_READ_KEYS];
  return [];
}

/**
 * The older two permissions, kept in step with a saved grid: other places
 * (notifications, the POS menu's recipe link) still read them.
 */
export function legacySopPermissions(keys: readonly string[]): { view: boolean; manage: boolean } {
  const view = keys.some((k) => k.endsWith(".view"));
  const manage = keys.some((k) => /^kitchen\.[a-z]+\.(add|edit|delete)$/.test(k));
  return { view, manage };
}

/** Dish sections a role is limited to (empty = no limit). */
export function kitchenCategoryLimit(permissions: readonly string[]): string[] {
  return permissions.filter((k) => k.startsWith(KITCHEN_CATEGORY_PREFIX)).map((k) => k.slice(KITCHEN_CATEGORY_PREFIX.length));
}

/** A session's permission list: the role's permissions plus its kitchen keys. */
export function sessionPermissions(role: {
  name: string;
  permissions: readonly { permission: { key: string } }[];
  kitchenAccess?: unknown;
}): string[] {
  const base = role.permissions.map((rp) => rp.permission.key);
  return [...base, ...resolveKitchenAccess(role.name, base, role.kitchenAccess ?? null)];
}

/** A kitchen key as a type, for @Auth('kitchen.dishes.edit'). */
export type KitchenKey = `kitchen.${string}`;
