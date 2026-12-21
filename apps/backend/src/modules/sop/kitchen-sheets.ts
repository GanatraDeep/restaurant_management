// Rasoi OS Excel templates: one workbook with a sheet for each kind of
// kitchen content (dish sections, dishes, ingredients, steps, do's & don'ts,
// accompaniments & packaging, ingredient rates, cleaning / storage / hygiene /
// party pages, delivery playbooks and vehicles, checklists, AMC & licences,
// vendors).
//
// Three layers, all pure (no database) so they can be unit tested:
//  1. SHEETS: the columns of each sheet, with help text and drop-down choices;
//  2. writing a workbook from rows / reading rows back out of an upload;
//  3. readKitchenRows(): rows → checked, grouped content (with row errors)
//     that KitchenSheetsService compares with the database and saves.
import ExcelJS from 'exceljs';
import {
  parseCostQty,
  type CostUnit,
  type LText,
} from '@nodedr-restaurant/types';
import {
  cellText,
  loadWorkbook,
  normHeading,
  parseNumber,
  safeCell,
} from '../../common/sheets';

// ---------------------------------------------------------------------------
// Sheet definitions
// ---------------------------------------------------------------------------

export const SHEET_IDS = [
  'sections',
  'dishes',
  'ingredients',
  'steps',
  'dodont',
  'sides',
  'prices',
  'rates',
  'pages',
  'delivery',
  'vehicles',
  'checklists',
  'amc',
  'vendors',
] as const;
export type SheetId = (typeof SHEET_IDS)[number];

export interface SheetCol {
  key: string;
  header: string;
  width: number;
  required?: boolean;
  help: string;
  choices?: string[];
  /** Other headings accepted on upload (compared loosely). */
  aliases?: string[];
  numFmt?: string;
}

export interface SheetDef {
  id: SheetId;
  name: string;
  /** One line for the "How to use" sheet. */
  about: string;
  cols: SheetCol[];
}

const YES_NO = ['Yes', 'No'];
export const FOR_CHOICES = ['All', 'Regular only', 'Jain only'];
export const PAGE_SECTIONS: Record<string, string> = {
  CLEANING: 'Cleaning',
  STORAGE: 'Storage',
  HYGIENE: 'Hygiene',
  PARTY: 'Party',
};
export const PAGE_KINDS: Record<string, string> = {
  STEPS: 'Steps',
  POINTS: 'Points',
  TABLE: 'Table',
  CHECKLIST: 'Checklist',
  LOG: 'Log',
};
export const CHANNEL_LABELS: Record<string, string> = {
  HOUSE: 'Our standard',
  OWN_APP: 'Own app',
  UBER: 'Uber',
  PORTER: 'Porter',
  ZOMATO: 'Zomato',
  SWIGGY: 'Swiggy',
  OWN_DELIVERY: 'Own delivery',
  TAKEAWAY: 'Takeaway',
  DINE_IN: 'Dine-in',
  OTHER: 'Other',
};
export const VEHICLE_FIT: Record<string, string> = {
  BEST: 'Best',
  LIMITED: 'Limited',
  NO: 'No',
};
export const CHECK_KINDS: Record<string, string> = {
  CHECK: 'Tick',
  TEMP: 'Temperature',
  NUMBER: 'Number',
};
export const AMC_KINDS: Record<string, string> = {
  LICENCE: 'Licence',
  AMC: 'AMC',
  CERTIFICATE: 'Certificate',
  INSURANCE: 'Insurance',
  OTHER: 'Other',
};
export const AMC_CYCLES: Record<string, string> = {
  NONE: 'None',
  MONTHLY: 'Monthly',
  QUARTERLY: 'Quarterly',
  HALF_YEARLY: 'Half-yearly',
  YEARLY: 'Yearly',
};
export const VENDOR_CATS: Record<string, string> = {
  GROCERIES: 'Groceries',
  VEGETABLES: 'Vegetables & Fruits',
  DAIRY: 'Dairy',
  PACKAGING: 'Packaging',
  GAS: 'Gas',
  STATIONERY: 'Stationery',
  PRINTER: 'Printer',
  TECH: 'Tech / IT',
  MECHANIC: 'Mechanic',
  MAINTENANCE: 'Maintenance',
  PEST_CONTROL: 'Pest control',
  LAUNDRY: 'Laundry',
  DELIVERY: 'Delivery',
  EMERGENCY: 'Emergency',
  OTHER: 'Other',
};
export const SECTION_COLOURS = [
  'maroon',
  'gold',
  'veg',
  'chili',
  'teal',
  'lavender',
  'sage',
  'peach',
  'mint',
  'clay',
  'ice',
  'coral',
  'plum',
  'sky',
];

const DISH: SheetCol = {
  key: 'dish',
  header: 'Dish',
  width: 26,
  required: true,
  help: 'The dish name exactly as on the Dishes sheet (or as it is already in Rasoi OS).',
  aliases: ['dish name', 'dish (english)'],
};
const hindi = (key: string, header: string, width = 24): SheetCol => ({
  key,
  header: `${header} (Hindi)`,
  width,
  help: 'Optional. Shown under the English for Hindi readers.',
  aliases: [`${header.toLowerCase()} hindi`, `${header.toLowerCase()} (हिंदी)`],
});

export const SHEETS: SheetDef[] = [
  {
    id: 'sections',
    name: 'Sections',
    about:
      'Dish Library sections (Starters, Bowls…). Sections named on the Dishes sheet are also created automatically.',
    cols: [
      {
        key: 'name',
        header: 'Section',
        width: 26,
        required: true,
        help: 'Section name in English. Matched by name: an existing section is updated.',
        aliases: ['section name', 'category'],
      },
      hindi('nameHi', 'Section'),
      {
        key: 'code',
        header: 'Code',
        width: 9,
        help: 'Optional short code on the card, up to 6 letters (e.g. SIZ).',
      },
      {
        key: 'color',
        header: 'Colour',
        width: 12,
        help: `Optional card colour: ${SECTION_COLOURS.join(', ')}.`,
        choices: SECTION_COLOURS,
      },
      {
        key: 'staff',
        header: 'Staff can see',
        width: 13,
        help: 'No hides the section from staff (recipes not ready yet). Defaults to Yes.',
        choices: YES_NO,
      },
    ],
  },
  {
    id: 'dishes',
    name: 'Dishes',
    about:
      'One row per dish. Ingredients, steps and the rest go on their own sheets, linked by the dish name.',
    cols: [
      {
        key: 'name',
        header: 'Dish',
        width: 26,
        required: true,
        help: 'Dish name in English. Matched by name: an existing dish is updated (a new recipe version), anything new is added.',
        aliases: ['dish name', 'name', 'item name'],
      },
      hindi('nameHi', 'Dish'),
      {
        key: 'section',
        header: 'Section',
        width: 20,
        help: 'Dish Library section. Created if it does not exist yet.',
        aliases: ['category'],
      },
      {
        key: 'price',
        header: 'Menu price',
        width: 11,
        help: 'Optional, numbers only (e.g. 249). Food costing compares the cost to make with it.',
        aliases: ['price'],
        numFmt: '0.00',
      },
      {
        key: 'jain',
        header: 'Jain version',
        width: 12,
        help: 'Yes if the dish has a Jain version. Lines marked "Jain only" or "Regular only" on the Ingredients / Steps sheets turn it on as well.',
        choices: YES_NO,
        aliases: ['jain'],
      },
      {
        key: 'description',
        header: 'Description',
        width: 34,
        help: 'Optional menu description.',
      },
      hindi('descriptionHi', 'Description', 30),
      {
        key: 'serving',
        header: 'Serving format',
        width: 24,
        help: 'Optional, e.g. "Served in a 200 g glass jar".',
      },
      hindi('servingHi', 'Serving format'),
      {
        key: 'prep',
        header: 'Prep minutes',
        width: 12,
        help: 'Optional, whole minutes.',
      },
      {
        key: 'yield',
        header: 'Yield',
        width: 14,
        help: 'Optional, e.g. "1 plate" or "4 portions".',
      },
      {
        key: 'isPrep',
        header: 'Prep recipe',
        width: 11,
        help: 'Yes for a prep recipe (miso): a sauce, rice or filling made in a batch and used inside dishes. It is costed per kg / litre / portion and has no menu price.',
        choices: YES_NO,
        aliases: ['prep', 'miso', 'misos', 'is prep'],
      },
      {
        key: 'batch',
        header: 'Batch makes',
        width: 13,
        help: 'For a prep recipe: what one batch makes, e.g. "1.8 kg" or "2 L". The batch cost is divided by it, so dishes using "80 g" of the prep are costed right.',
        aliases: ['batch', 'batch size', 'batch weight'],
      },
      {
        key: 'portions',
        header: 'Batch portions',
        width: 12,
        help: 'For a prep recipe: how many portions one batch makes (e.g. 22). Dishes that use "1 portion" of it are costed per portion.',
        aliases: ['portions'],
      },
      {
        key: 'video',
        header: 'Video link',
        width: 30,
        help: 'Optional YouTube, Google Drive or Vimeo link of the method.',
      },
      {
        key: 'plating',
        header: 'Plating',
        width: 30,
        help: 'Optional plating notes.',
      },
      hindi('platingHi', 'Plating'),
      {
        key: 'packing',
        header: 'Packing notes',
        width: 30,
        help: 'Optional packing notes for delivery / takeaway.',
      },
      hindi('packingHi', 'Packing notes'),
      {
        key: 'allergens',
        header: 'Allergens',
        width: 24,
        help: 'Optional, e.g. "Contains dairy, nuts".',
      },
      hindi('allergensHi', 'Allergens'),
      {
        key: 'photos',
        header: 'Photo links',
        width: 36,
        help: 'Optional photo web links (https://…), separated by commas or new lines. Filling it replaces the dish photos; leave it empty to keep them.',
        aliases: ['photos', 'photo link', 'images'],
      },
    ],
  },
  {
    id: 'ingredients',
    name: 'Ingredients',
    about:
      'One row per ingredient, in order. A dish listed here gets exactly these ingredients.',
    cols: [
      DISH,
      {
        key: 'name',
        header: 'Ingredient',
        width: 24,
        required: true,
        help: 'Ingredient name in English.',
        aliases: ['ingredient name', 'item'],
      },
      hindi('nameHi', 'Ingredient'),
      {
        key: 'qty',
        header: 'Quantity',
        width: 14,
        help: 'As the cook reads it: "250 g", "2 tbsp (30 g)", "to taste". An amount in g / kg / ml / L / pcs is also used for costing.',
        aliases: ['qty', 'amount'],
      },
      {
        key: 'for',
        header: 'For',
        width: 13,
        help: 'All (default), Regular only (left out of the Jain version) or Jain only (a Jain substitute).',
        choices: FOR_CHOICES,
      },
      {
        key: 'jainQty',
        header: 'Jain quantity',
        width: 13,
        help: 'Optional. A different amount in the Jain version.',
      },
      {
        key: 'rate',
        header: 'Rate ₹',
        width: 10,
        help: 'Optional, for food costing: ₹ per kg (g / kg amounts), per litre (ml / L) or per piece. Owners and managers only see it.',
        aliases: ['rate', 'rate (₹)', 'rate rs'],
        numFmt: '0.00',
      },
      {
        key: 'waste',
        header: 'Waste %',
        width: 9,
        help: 'Optional trim / cooking loss, e.g. 10 = buy 10% more than lands on the plate.',
        aliases: ['waste'],
      },
      {
        key: 'prep',
        header: 'Made from prep',
        width: 22,
        help: "Optional. The prep recipe (miso) this line is made from, by its name on the Dishes sheet. Its rate then comes from the prep's batch cost. A line named exactly like a prep recipe is linked on its own.",
        aliases: ['prep recipe', 'miso'],
      },
    ],
  },
  {
    id: 'steps',
    name: 'Steps',
    about:
      'One row per step of the method, in order. A dish listed here gets exactly these steps.',
    cols: [
      DISH,
      {
        key: 'text',
        header: 'Step',
        width: 60,
        required: true,
        help: 'What to do, in English. Put **two stars** around words to show them in bold.',
        aliases: ['method', 'instruction'],
      },
      hindi('textHi', 'Step', 50),
      {
        key: 'minutes',
        header: 'Minutes',
        width: 9,
        help: 'Optional, how long this step takes.',
      },
      {
        key: 'critical',
        header: 'Critical',
        width: 9,
        help: 'Yes for a step that must never be skipped (temperature, timing, hygiene).',
        choices: YES_NO,
      },
      {
        key: 'for',
        header: 'For',
        width: 13,
        help: 'All (default), Regular only or Jain only.',
        choices: FOR_CHOICES,
      },
    ],
  },
  {
    id: 'dodont',
    name: "Do & Don't",
    about: "Do's and don'ts shown on the dish page.",
    cols: [
      DISH,
      {
        key: 'type',
        header: "Do / Don't",
        width: 11,
        required: true,
        help: "Do or Don't.",
        choices: ['Do', "Don't"],
        aliases: ['type', 'do or dont', "do or don't"],
      },
      {
        key: 'text',
        header: 'Text',
        width: 60,
        required: true,
        help: 'The rule, in English.',
      },
      hindi('textHi', 'Text', 50),
    ],
  },
  {
    id: 'sides',
    name: 'Sides & Packing',
    about:
      'Accompaniments (dips, sauces) and packaging (box, bag, sauce cup) for each dish.',
    cols: [
      DISH,
      {
        key: 'type',
        header: 'Type',
        width: 15,
        required: true,
        help: 'Accompaniment or Packaging.',
        choices: ['Accompaniment', 'Packaging'],
      },
      {
        key: 'name',
        header: 'Name',
        width: 24,
        required: true,
        help: 'Name in English, e.g. "Mint chutney" or "500 ml round container".',
      },
      hindi('nameHi', 'Name'),
      {
        key: 'qty',
        header: 'Quantity',
        width: 12,
        help: 'Optional, e.g. "30 ml" or "1".',
      },
      {
        key: 'details',
        header: 'Details',
        width: 30,
        help: 'Optional notes.',
      },
      hindi('detailsHi', 'Details'),
      {
        key: 'cost',
        header: 'Cost ₹',
        width: 9,
        help: 'Optional, what one costs in this dish, for food costing.',
        aliases: ['cost', 'cost (₹)'],
        numFmt: '0.00',
      },
    ],
  },
  {
    id: 'prices',
    name: 'Channel Prices',
    about:
      'A selling price of its own on a channel (Zomato, Swiggy, walk-in…) or for the Jain version. Leave a dish out to sell it at its menu price everywhere.',
    cols: [
      DISH,
      {
        key: 'channel',
        header: 'Channel',
        width: 18,
        required: true,
        help: 'A channel from Costing → Target & channels (e.g. Zomato), or "Menu" for the Jain version\'s own menu price. A new channel name is added with 0% commission.',
        aliases: ['platform'],
      },
      {
        key: 'version',
        header: 'Version',
        width: 11,
        help: 'Regular (the default) or Jain.',
        choices: ['Regular', 'Jain'],
        aliases: ['for', 'variant'],
      },
      {
        key: 'price',
        header: 'Price ₹',
        width: 10,
        required: true,
        help: 'What the dish sells for there.',
        aliases: ['price', 'price (₹)', 'rate', 'selling price'],
        numFmt: '0.00',
      },
    ],
  },
  {
    id: 'rates',
    name: 'Ingredient Rates',
    about:
      'One rate per ingredient, applied to that ingredient in every dish (the quickest way to cost a whole menu).',
    cols: [
      {
        key: 'name',
        header: 'Ingredient',
        width: 26,
        required: true,
        help: 'Ingredient name in English, as used in the dishes.',
      },
      {
        key: 'rate',
        header: 'Rate ₹',
        width: 10,
        required: true,
        help: '₹ per kg for weights, per litre for liquids, per piece for counts.',
        aliases: ['rate', 'rate (₹)'],
        numFmt: '0.00',
      },
      {
        key: 'per',
        header: 'Per',
        width: 8,
        help: 'For your reference only (kg, L or pc) — the dish quantity decides how the rate is used.',
        choices: ['kg', 'L', 'pc'],
      },
      {
        key: 'waste',
        header: 'Waste %',
        width: 9,
        help: 'Optional trim / cooking loss.',
        aliases: ['waste'],
      },
    ],
  },
  {
    id: 'pages',
    name: 'Kitchen Pages',
    about:
      'Cleaning & Washing, Storage, Hygiene Tips and Party List pages: one row per line of a page.',
    cols: [
      {
        key: 'section',
        header: 'Section',
        width: 11,
        required: true,
        help: 'Cleaning, Storage, Hygiene or Party.',
        choices: Object.values(PAGE_SECTIONS),
      },
      {
        key: 'page',
        header: 'Page',
        width: 26,
        required: true,
        help: 'Page title in English, e.g. "Leafy greens" or "Refrigerator". Matched by title within its section: a page listed here gets exactly these lines (its photos are kept).',
        aliases: ['page title', 'title', 'topic'],
      },
      hindi('pageHi', 'Page'),
      {
        key: 'kind',
        header: 'Page type',
        width: 11,
        help: 'Steps (numbered method), Points (bullet rules), Table (item + note, e.g. storage times) or Checklist (grouped tick list, e.g. party packing). Fill it on the first row of the page.',
        choices: ['Steps', 'Points', 'Table', 'Checklist'],
        aliases: ['type', 'kind'],
      },
      {
        key: 'frequency',
        header: 'How often',
        width: 18,
        help: 'Optional, e.g. "Check daily — end of day". First row of the page.',
        aliases: ['frequency'],
      },
      {
        key: 'target',
        header: 'Target',
        width: 14,
        help: 'Optional, e.g. "1–4°C". First row of the page.',
      },
      {
        key: 'group',
        header: 'Group',
        width: 18,
        help: 'Checklist pages: the heading the line sits under ("Serving", "Cutlery"). Any page: write Do or Don\'t to put the line in its do\'s / don\'ts.',
      },
      {
        key: 'text',
        header: 'Line',
        width: 50,
        help: 'The step, rule or item, in English. For Table pages this is the item ("Paneer").',
        aliases: ['item', 'text', 'point'],
      },
      hindi('textHi', 'Line', 40),
      {
        key: 'note',
        header: 'Note',
        width: 30,
        help: 'Table pages: the note next to the item ("3 days, airtight box").',
        aliases: ['notes'],
      },
      hindi('noteHi', 'Note'),
    ],
  },
  {
    id: 'delivery',
    name: 'Delivery',
    about:
      'Delivery & Online playbooks: one row per point, under a heading, for each channel.',
    cols: [
      {
        key: 'channel',
        header: 'Channel',
        width: 14,
        required: true,
        help: `One of: ${Object.values(CHANNEL_LABELS).join(', ')}. A channel listed here gets exactly these headings and points (photos are kept).`,
        choices: Object.values(CHANNEL_LABELS),
      },
      {
        key: 'title',
        header: 'Playbook title',
        width: 24,
        help: 'Optional, first row of the channel. Defaults to the channel name.',
        aliases: ['title'],
      },
      {
        key: 'heading',
        header: 'Heading',
        width: 22,
        required: true,
        help: 'e.g. "Before packing", "Handover to rider".',
      },
      hindi('headingHi', 'Heading'),
      {
        key: 'text',
        header: 'Point',
        width: 50,
        help: 'One instruction, in English.',
        aliases: ['item', 'instruction'],
      },
      hindi('textHi', 'Point', 40),
    ],
  },
  {
    id: 'vehicles',
    name: 'Delivery Vehicles',
    about: 'Which bikes / scooters can carry your boxes, per channel.',
    cols: [
      {
        key: 'channel',
        header: 'Channel',
        width: 14,
        required: true,
        help: 'The playbook channel the chart belongs to.',
        choices: Object.values(CHANNEL_LABELS),
      },
      {
        key: 'name',
        header: 'Vehicle',
        width: 22,
        required: true,
        help: 'e.g. "Activa with top box".',
      },
      hindi('nameHi', 'Vehicle'),
      {
        key: 'fit',
        header: 'Fit',
        width: 9,
        required: true,
        help: 'Best, Limited or No.',
        choices: Object.values(VEHICLE_FIT),
      },
      {
        key: 'capacity',
        header: 'Capacity',
        width: 24,
        help: 'Optional, e.g. "Up to 6 boxes".',
      },
    ],
  },
  {
    id: 'checklists',
    name: 'Checklists',
    about:
      'Daily / weekly checklists for this outlet: one row per item. A checklist listed here gets exactly these items.',
    cols: [
      {
        key: 'name',
        header: 'Checklist',
        width: 24,
        required: true,
        help: 'Checklist name in English, e.g. "Opening". Matched by name.',
        aliases: ['checklist name'],
      },
      hindi('nameHi', 'Checklist'),
      {
        key: 'frequency',
        header: 'How often',
        width: 11,
        help: 'Daily (default) or Weekly. First row of the checklist.',
        choices: ['Daily', 'Weekly'],
        aliases: ['frequency'],
      },
      {
        key: 'due',
        header: 'Remind after',
        width: 12,
        help: 'Optional time as HH:MM (24-hour), e.g. 11:30. If it is not done by then the team is reminded.',
        aliases: ['due time', 'due by'],
      },
      {
        key: 'group',
        header: 'Group',
        width: 18,
        help: 'Optional heading the item sits under ("Gas & water").',
      },
      {
        key: 'item',
        header: 'Item',
        width: 44,
        required: true,
        help: 'What to check, in English.',
      },
      hindi('itemHi', 'Item', 36),
      {
        key: 'type',
        header: 'Type',
        width: 13,
        help: 'Tick (default), Temperature or Number.',
        choices: Object.values(CHECK_KINDS),
      },
      {
        key: 'min',
        header: 'Min',
        width: 7,
        help: 'Temperature / Number: lowest OK value.',
      },
      {
        key: 'max',
        header: 'Max',
        width: 7,
        help: 'Temperature / Number: highest OK value.',
      },
      {
        key: 'unit',
        header: 'Unit',
        width: 7,
        help: 'Optional, e.g. °C.',
      },
    ],
  },
  {
    id: 'amc',
    name: 'AMC & Licences',
    about:
      'Licences, AMCs, certificates and insurance for this outlet, with due dates.',
    cols: [
      {
        key: 'kind',
        header: 'Type',
        width: 12,
        required: true,
        help: 'Licence, AMC, Certificate, Insurance or Other.',
        choices: Object.values(AMC_KINDS),
        aliases: ['kind'],
      },
      {
        key: 'name',
        header: 'Name',
        width: 28,
        required: true,
        help: 'e.g. "FSSAI licence" or "Chimney cleaning". Matched by name: an existing item is updated.',
      },
      {
        key: 'group',
        header: 'Group',
        width: 16,
        help: 'Optional group on the AMC screen (Equipment, Safety…).',
      },
      {
        key: 'number',
        header: 'Number',
        width: 18,
        help: 'Optional licence / policy / contract number.',
      },
      {
        key: 'provider',
        header: 'Provider',
        width: 20,
        help: 'Optional, who services or issues it.',
      },
      {
        key: 'phone',
        header: 'Provider phone',
        width: 15,
        help: 'Optional.',
        aliases: ['phone'],
      },
      {
        key: 'issued',
        header: 'Issued / last service',
        width: 16,
        help: 'Optional date, e.g. 01-04-2026.',
        aliases: ['issued on', 'last service', 'issued'],
        numFmt: 'dd-mm-yyyy',
      },
      {
        key: 'expires',
        header: 'Next due / expires',
        width: 16,
        help: 'Date it expires or the next service is due, e.g. 31-03-2027. Reminders go out before it.',
        aliases: ['expires on', 'due date', 'next due', 'expiry'],
        numFmt: 'dd-mm-yyyy',
      },
      {
        key: 'cycle',
        header: 'Repeats',
        width: 12,
        help: 'None, Monthly, Quarterly, Half-yearly or Yearly — the next due date is worked out on renewal.',
        choices: Object.values(AMC_CYCLES),
        aliases: ['cycle'],
      },
      {
        key: 'remind',
        header: 'Remind days before',
        width: 12,
        help: 'Optional, defaults to 30.',
        aliases: ['remind days'],
      },
      {
        key: 'cost',
        header: 'Cost ₹',
        width: 10,
        help: 'Optional.',
        aliases: ['cost'],
        numFmt: '0.00',
      },
      {
        key: 'notes',
        header: 'Notes',
        width: 30,
        help: 'Optional.',
      },
    ],
  },
  {
    id: 'vendors',
    name: 'Vendors',
    about: 'The Directory: suppliers and service people, tap to call.',
    cols: [
      {
        key: 'category',
        header: 'Category',
        width: 18,
        required: true,
        help: `One of: ${Object.values(VENDOR_CATS).join(', ')}.`,
        choices: Object.values(VENDOR_CATS),
      },
      {
        key: 'name',
        header: 'Name',
        width: 26,
        required: true,
        help: 'Business name. Matched by name: an existing vendor is updated.',
        aliases: ['vendor', 'vendor name'],
      },
      {
        key: 'contact',
        header: 'Contact person',
        width: 18,
        help: 'Optional.',
        aliases: ['contact'],
      },
      {
        key: 'phone',
        header: 'Phone',
        width: 15,
        help: 'Optional.',
        aliases: ['mobile'],
      },
      {
        key: 'altPhone',
        header: 'Other phone',
        width: 15,
        help: 'Optional.',
        aliases: ['alt phone', 'alternate phone'],
      },
      {
        key: 'website',
        header: 'Website',
        width: 24,
        help: 'Optional.',
      },
      {
        key: 'notes',
        header: 'Notes',
        width: 30,
        help: 'Optional (payment terms, timings…).',
      },
    ],
  },
];

export const SHEET_BY_ID = Object.fromEntries(
  SHEETS.map((s) => [s.id, s]),
) as Record<SheetId, SheetDef>;

/** Which sheets each screen's Excel button works with. */
export const SHEET_SCOPES: Record<string, SheetId[]> = {
  all: [...SHEET_IDS],
  dishes: [
    'sections',
    'dishes',
    'ingredients',
    'steps',
    'dodont',
    'sides',
    'prices',
  ],
  costing: ['dishes', 'ingredients', 'rates', 'sides', 'prices'],
  cleaning: ['pages'],
  storage: ['pages'],
  hygiene: ['pages'],
  party: ['pages'],
  delivery: ['delivery', 'vehicles'],
  checklists: ['checklists'],
  amc: ['amc'],
  directory: ['vendors'],
};

/** Guide-page scopes only read / write that section's pages. */
export const PAGE_SCOPE_SECTION: Record<string, string> = {
  cleaning: 'CLEANING',
  storage: 'STORAGE',
  hygiene: 'HYGIENE',
  party: 'PARTY',
};

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

export type CellValue = string | number | Date | null | undefined;
export type SheetRows = Partial<Record<SheetId, Record<string, CellValue>[]>>;

const colLetter = (n: number) => {
  let s = '';
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26))
    s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
};

export async function buildKitchenWorkbook(
  sheets: SheetId[],
  rows: SheetRows,
  opts: {
    restaurantName: string;
    branchName?: string;
    mode: 'template' | 'export';
  },
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Rasoi OS';

  const help = wb.addWorksheet('How to use');
  help.columns = [
    { header: 'Sheet', key: 'a', width: 20 },
    { header: 'What goes in it', key: 'b', width: 100 },
  ];
  help.getRow(1).font = { bold: true };
  for (const id of sheets) {
    help.addRow({ a: SHEET_BY_ID[id].name, b: SHEET_BY_ID[id].about });
  }
  help.addRow({});
  for (const line of [
    `Rasoi OS kitchen data for ${opts.restaurantName}${opts.branchName ? ` (outlet: ${opts.branchName})` : ''}.`,
    opts.mode === 'template'
      ? 'The grey rows on each sheet are examples: type your own rows over them or below them. Example rows left exactly as they are are skipped on upload.'
      : 'This is what is in Rasoi OS now. Change it here and upload it again to update.',
    'Keep the heading row of each sheet as it is. Headings in red must be filled; hover a heading for what to enter. You can delete sheets you do not need.',
    'Things are matched by their English name: an existing dish, page, checklist or vendor is updated, anything new is added. Nothing is ever deleted.',
    'On the Dishes / AMC / Vendors sheets an empty cell keeps the current value. A dish, page, playbook or checklist that has rows on a list sheet (Ingredients, Steps, Kitchen Pages, Delivery, Checklists…) gets exactly those rows, in that order.',
    'Hindi columns are optional. Photos already in Rasoi OS are kept.',
    'Upload it with the Excel button on the same screen in Rasoi OS. You will see what will be added and updated before anything is saved.',
  ]) {
    help.addRow({ a: '', b: line });
  }
  help.getColumn('b').alignment = { wrapText: true, vertical: 'top' };

  for (const id of sheets) {
    const def = SHEET_BY_ID[id];
    const ws = wb.addWorksheet(def.name);
    ws.columns = def.cols.map((c) => ({
      header: c.header,
      key: c.key,
      width: c.width,
    }));
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    head.eachCell((cell, i) => {
      const col = def.cols[i - 1];
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: col.required ? 'FFAD4670' : 'FF444444' },
      };
      cell.note = col.help;
    });
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    const data = rows[id] ?? [];
    for (const r of data) {
      const out: Record<string, CellValue> = {};
      for (const c of def.cols) {
        const v = r[c.key];
        out[c.key] = typeof v === 'string' ? safeCell(v) : (v ?? null);
      }
      const added = ws.addRow(out);
      // Template examples are grey so they read as examples, not data.
      if (opts.mode === 'template')
        added.font = { italic: true, color: { argb: 'FF8A8A8A' } };
    }
    def.cols.forEach((c, i) => {
      if (c.numFmt) ws.getColumn(i + 1).numFmt = c.numFmt;
    });
    // Drop-downs for the fixed-choice columns, far enough down for a big kitchen.
    const last = Math.max(1000, data.length + 500);
    const validations = (
      ws as unknown as {
        dataValidations: {
          add(range: string, v: ExcelJS.DataValidation): void;
        };
      }
    ).dataValidations;
    def.cols.forEach((c, i) => {
      if (!c.choices) return;
      const L = colLetter(i + 1);
      validations.add(`${L}2:${L}${last}`, {
        type: 'list',
        allowBlank: true,
        formulae: [`"${c.choices.join(',')}"`],
        showErrorMessage: false,
      });
    });
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export interface RowError {
  sheet: string;
  row: number;
  message: string;
}
export type Row = Record<string, string> & { _row: string };

export const MAX_SHEET_ROWS = 5000;

/** Reads every known sheet in an upload (matched by sheet name, or by its headings). */
export async function readKitchenWorkbook(
  buf: Buffer,
  fileName: string,
): Promise<{ rows: Partial<Record<SheetId, Row[]>>; errors: RowError[] }> {
  const wb = await loadWorkbook(buf, fileName);
  const rows: Partial<Record<SheetId, Row[]>> = {};
  const errors: RowError[] = [];
  const used = new Set<ExcelJS.Worksheet>();

  const headingsOf = (ws: ExcelJS.Worksheet, def: SheetDef) => {
    for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
      const found = new Map<string, number>();
      ws.getRow(r).eachCell((cell, c) => {
        const h = normHeading(cellText(cell.value));
        if (!h) return;
        const col = def.cols.find(
          (m) =>
            normHeading(m.header) === h ||
            (m.aliases ?? []).some((a) => normHeading(a) === h),
        );
        if (col && !found.has(col.key)) found.set(col.key, c);
      });
      if (def.cols.filter((c) => c.required).every((c) => found.has(c.key)))
        return { row: r, cols: found };
    }
    return null;
  };

  const readRows = (
    ws: ExcelJS.Worksheet,
    def: SheetDef,
    head: { row: number; cols: Map<string, number> },
  ) => {
    used.add(ws);
    const out: Row[] = [];
    for (let r = head.row + 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const rec: Record<string, string> = { _row: String(r) };
      let any = false;
      for (const c of def.cols) {
        const at = head.cols.get(c.key);
        let v = at ? cellText(row.getCell(at).value) : '';
        // The guard our exports put in front of text that looks like a formula.
        if (/^'[=+\-@]/.test(v)) v = v.slice(1);
        rec[c.key] = v;
        if (v) any = true;
      }
      if (!any) continue;
      if (out.length >= MAX_SHEET_ROWS) {
        errors.push({
          sheet: def.name,
          row: r,
          message: `Only ${MAX_SHEET_ROWS} rows per sheet can be imported at once — split the file.`,
        });
        break;
      }
      out.push(rec as Row);
    }
    rows[def.id] = out;
  };

  // Sheets that keep the template's names.
  for (const def of SHEETS) {
    const ws = wb.worksheets.find(
      (w) => normHeading(w.name) === normHeading(def.name) && !used.has(w),
    );
    if (!ws) continue;
    const head = headingsOf(ws, def);
    if (head) readRows(ws, def, head);
    else {
      used.add(ws);
      const need = def.cols
        .filter((c) => c.required)
        .map((c) => `"${c.header}"`)
        .join(', ');
      errors.push({
        sheet: def.name,
        row: 1,
        message: `The heading row needs ${need} — download the template to start from.`,
      });
    }
  }
  // A .csv or a renamed sheet: the kind whose headings it matches best.
  for (const ws of wb.worksheets) {
    if (used.has(ws)) continue;
    let best: {
      def: SheetDef;
      head: { row: number; cols: Map<string, number> };
    } | null = null;
    for (const def of SHEETS) {
      if (rows[def.id]) continue;
      const head = headingsOf(ws, def);
      if (head && (!best || head.cols.size > best.head.cols.size))
        best = { def, head };
    }
    if (best) readRows(ws, best.def, best.head);
  }
  if (!Object.keys(rows).length && !errors.length) {
    throw new Error(
      'No Rasoi OS sheets found in this file. Download the Excel template and fill it in.',
    );
  }
  return { rows, errors };
}

/** A row reduced to comparable text (dates as YYYY-MM-DD, numbers as written). */
export function rowSignature(
  def: SheetDef,
  r: Record<string, CellValue>,
): string {
  return def.cols
    .map((c) => {
      const v = r[c.key];
      if (v == null) return '';
      if (v instanceof Date) return v.toISOString().slice(0, 10);
      return String(v).trim().toLowerCase();
    })
    .join('\u0001');
}

// ---------------------------------------------------------------------------
// Checking: rows → grouped content
// ---------------------------------------------------------------------------

export const nameKey = (s: string) =>
  s.toLowerCase().replace(/\s+/g, ' ').trim();

/** "Yes"/"No" (and y, n, true, false, 1, 0, हाँ, नहीं); "" → undefined; junk → null. */
export function yesNo(s: string): boolean | undefined | null {
  const v = s.trim().toLowerCase();
  if (!v) return undefined;
  if (['yes', 'y', 'true', '1', 'हाँ', 'हां'].includes(v)) return true;
  if (['no', 'n', 'false', '0', 'नहीं'].includes(v)) return false;
  return null;
}

/** A label or key from a choice map (case and spacing don't matter). */
export function choice(
  map: Record<string, string>,
  s: string,
): string | undefined | null {
  const v = normHeading(s).replace(/[-_]/g, ' ');
  if (!v) return undefined;
  for (const [k, label] of Object.entries(map)) {
    if (
      normHeading(label).replace(/[-_]/g, ' ') === v ||
      k.toLowerCase().replace(/_/g, ' ') === v
    )
      return k;
  }
  return null;
}

/** "2027-03-31", "31-03-2027", "31/03/2027", "31.3.27", an Excel day number → "2027-03-31". */
export function parseDate(s: string): string | undefined | null {
  const v = s.trim();
  if (!v) return undefined;
  const pad = (n: number) => String(n).padStart(2, '0');
  const ok = (y: number, m: number, d: number) => {
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
      ? `${y}-${pad(m)}-${pad(d)}`
      : null;
  };
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v);
  if (m) return ok(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(v);
  if (m) return ok(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  if (/^\d{5}(\.\d+)?$/.test(v)) {
    // Excel day number (days since 1899-12-30).
    const dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(+v) * 86400000);
    return ok(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }
  return null;
}

type For = 'ALL' | 'REGULAR' | 'JAIN';

export interface IngredientIn {
  row: number;
  name: LText;
  qty?: string;
  for: For;
  jainQty?: string;
  rate?: number;
  wastePct?: number;
  /** "Made from prep": the prep recipe's name. */
  prep?: string;
}
export interface StepIn {
  row: number;
  text: LText;
  minutes?: number;
  critical?: boolean;
  for: For;
}
export interface SideIn {
  row: number;
  name: LText;
  qty?: string;
  details?: LText;
  cost?: number;
}
export interface PriceIn {
  row: number;
  /** "" = the menu price (of the Jain version). */
  channel: string;
  variant: '' | 'JAIN';
  price: number;
}
export interface DishIn {
  row: number;
  title: LText;
  section?: string;
  menuPrice?: number;
  jain?: boolean;
  description?: LText;
  servingFormat?: LText;
  prepMinutes?: number;
  yieldText?: string;
  isPrep?: boolean;
  batch?: { qty: number; unit: CostUnit };
  batchPortions?: number;
  videoUrl?: string;
  plating?: LText;
  packingNotes?: LText;
  allergenNotes?: LText;
  photos?: string[];
}
export interface PageIn {
  row: number;
  section: string;
  title: LText;
  kind?: string;
  frequency?: LText;
  target?: LText;
  points: LText[];
  rows: { item: LText; notes?: LText }[];
  groups: { name: LText; items: LText[] }[];
  doList: LText[];
  dontList: LText[];
}
export interface PlaybookIn {
  row: number;
  channel: string;
  title?: LText;
  sections: { heading: LText; items: LText[] }[];
}
export interface VehicleIn {
  name: LText;
  tier: string;
  capacity?: LText;
}
export interface ChecklistIn {
  row: number;
  name: LText;
  frequency?: 'DAILY' | 'WEEKLY';
  dueTime?: string;
  items: {
    label: LText;
    group?: LText;
    kind: string;
    min?: number;
    max?: number;
    unit?: string;
  }[];
}
export interface AmcIn {
  row: number;
  kind?: string;
  name: string;
  group?: string;
  number?: string;
  provider?: string;
  providerPhone?: string;
  issuedOn?: string;
  expiresOn?: string;
  cycle?: string;
  remindDays?: number;
  cost?: number;
  notes?: string;
}
export interface VendorIn {
  row: number;
  category?: string;
  name: string;
  contactPerson?: string;
  phone?: string;
  altPhone?: string;
  website?: string;
  notes?: string;
}
export interface SectionIn {
  row: number;
  name: LText;
  code?: string;
  color?: string;
  staffVisible?: boolean;
}

export interface KitchenSheetData {
  /** Which sheets the upload had (a sheet that is missing changes nothing). */
  present: SheetId[];
  /** Dish names as first typed, by their matching key (for messages). */
  dishNames: Map<string, string>;
  sections: SectionIn[];
  dishes: Map<string, DishIn>;
  ingredients: Map<string, IngredientIn[]>;
  steps: Map<string, StepIn[]>;
  dodont: Map<string, { row: number; do: LText[]; dont: LText[] }>;
  sides: Map<
    string,
    { row: number; accompaniments: SideIn[]; packaging: SideIn[] }
  >;
  /** Channel / Jain prices per dish (replaces that dish's list). */
  prices: Map<string, { row: number; list: PriceIn[] }>;
  rates: Map<string, { row: number; rate: number; wastePct?: number }>;
  pages: Map<string, PageIn>;
  playbooks: Map<string, PlaybookIn>;
  vehicles: Map<string, { row: number; list: VehicleIn[] }>;
  checklists: Map<string, ChecklistIn>;
  amc: AmcIn[];
  vendors: VendorIn[];
}

const MAX_TEXT = 2000;

export function readKitchenRows(
  rows: Partial<Record<SheetId, Row[]>>,
  opts: { pageSection?: string } = {},
): { data: KitchenSheetData; errors: RowError[] } {
  const errors: RowError[] = [];
  const data: KitchenSheetData = {
    present: SHEET_IDS.filter((id) => rows[id]),
    dishNames: new Map(),
    sections: [],
    dishes: new Map(),
    ingredients: new Map(),
    steps: new Map(),
    dodont: new Map(),
    sides: new Map(),
    prices: new Map(),
    rates: new Map(),
    pages: new Map(),
    playbooks: new Map(),
    vehicles: new Map(),
    checklists: new Map(),
    amc: [],
    vendors: [],
  };

  for (const id of data.present) {
    const def = SHEET_BY_ID[id];
    for (const r of rows[id] ?? []) {
      const row = Number(r._row);
      const problems: string[] = [];
      const label = (key: string) =>
        def.cols.find((c) => c.key === key)?.header ?? key;
      const text = (key: string, max = 200) => {
        const v = (r[key] ?? '').trim();
        if (v.length > max) {
          problems.push(`${label(key)} is longer than ${max} characters`);
          return v.slice(0, max);
        }
        return v;
      };
      const need = (key: string, max = 200) => {
        const v = text(key, max);
        if (!v) problems.push(`${label(key)} is empty`);
        return v;
      };
      /** English + optional Hindi; "" → undefined. */
      const lt = (en: string, hiKey: string, max = MAX_TEXT) => {
        const e = en;
        const h = text(hiKey, max);
        if (!e && h) {
          problems.push(`${label(hiKey)} is filled but the English is empty`);
          return undefined;
        }
        if (!e) return undefined;
        return h ? { en: e, hi: h } : { en: e };
      };
      const num = (
        key: string,
        o: { int?: boolean; min?: number; max: number },
      ) => {
        const n = parseNumber(r[key] ?? '');
        if (n === null) return undefined;
        if (
          Number.isNaN(n) ||
          n < (o.min ?? 0) ||
          n > o.max ||
          (o.int && !Number.isInteger(n))
        ) {
          problems.push(
            `${label(key)} must be ${o.int ? 'a whole number' : 'a number'} from ${o.min ?? 0} to ${o.max}`,
          );
          return undefined;
        }
        return n;
      };
      const pick = (key: string, map: Record<string, string>) => {
        const v = choice(map, r[key] ?? '');
        if (v === null)
          problems.push(
            `${label(key)} "${r[key]}" isn't one of: ${Object.values(map).join(', ')}`,
          );
        return v ?? undefined;
      };
      const bool = (key: string) => {
        const v = yesNo(r[key] ?? '');
        if (v === null) problems.push(`${label(key)} must be Yes or No`);
        return v ?? undefined;
      };
      const forOf = (key: string): For => {
        const v = choice(
          { ALL: 'All', REGULAR: 'Regular only', JAIN: 'Jain only' },
          r[key] ?? '',
        );
        if (v === null) {
          // Accept the short forms people type.
          const t = (r[key] ?? '').toLowerCase();
          if (t === 'regular' || t === 'non jain' || t === 'non-jain')
            return 'REGULAR';
          if (t === 'jain') return 'JAIN';
          if (t === 'both') return 'ALL';
          problems.push(`For must be All, Regular only or Jain only`);
        }
        return (v as For | undefined) ?? 'ALL';
      };

      const finish = (fn: () => void) => {
        if (problems.length) {
          errors.push({ sheet: def.name, row, message: problems.join('; ') });
          return;
        }
        fn();
        if (problems.length)
          errors.push({ sheet: def.name, row, message: problems.join('; ') });
      };

      switch (id) {
        case 'sections': {
          const name = lt(need('name', 60), 'nameHi', 60);
          const code = text('code', 6).toUpperCase() || undefined;
          const color = text('color', 20).toLowerCase() || undefined;
          if (color && !SECTION_COLOURS.includes(color))
            problems.push(
              `Colour must be one of: ${SECTION_COLOURS.join(', ')}`,
            );
          const staffVisible = bool('staff');
          finish(() =>
            data.sections.push({ row, name: name!, code, color, staffVisible }),
          );
          break;
        }
        case 'dishes': {
          const title = lt(need('name', 120), 'nameHi', 120);
          const photosText = text('photos', 3000);
          const photos = photosText
            ? photosText
                .split(/[\s,]+/)
                .map((p) => p.trim())
                .filter(Boolean)
            : undefined;
          for (const p of photos ?? []) {
            if (!/^https:\/\//.test(p) && !p.startsWith('/api/uploads/'))
              problems.push(
                `Photo link "${p.slice(0, 60)}" must start with https://`,
              );
          }
          const video = text('video', 300);
          if (
            video &&
            !/^https?:\/\//.test(video) &&
            !video.startsWith('/api/uploads/')
          )
            problems.push('Video link must be a web link (https://…)');
          const batchText = text('batch', 40);
          const batch = batchText ? parseCostQty(batchText) : null;
          if (batchText && !batch)
            problems.push(
              'Batch makes must be an amount like "1.8 kg", "2 L" or "20 pcs"',
            );
          const dish: DishIn = {
            row,
            title: title!,
            section: text('section', 60) || undefined,
            menuPrice: num('price', { max: 1_000_000 }),
            jain: bool('jain'),
            description: lt(text('description', MAX_TEXT), 'descriptionHi'),
            servingFormat: lt(text('serving', MAX_TEXT), 'servingHi'),
            prepMinutes: num('prep', { int: true, max: 1440 }),
            yieldText: text('yield', 80) || undefined,
            isPrep: bool('isPrep'),
            batch: batch ?? undefined,
            batchPortions: num('portions', { max: 100_000 }),
            videoUrl: video || undefined,
            plating: lt(text('plating', MAX_TEXT), 'platingHi'),
            packingNotes: lt(text('packing', MAX_TEXT), 'packingHi'),
            allergenNotes: lt(text('allergens', MAX_TEXT), 'allergensHi'),
            photos: photos?.slice(0, 20),
          };
          finish(() => {
            const k = nameKey(dish.title.en);
            if (data.dishes.has(k))
              problems.push(
                `"${dish.title.en}" is already on row ${data.dishes.get(k)!.row}`,
              );
            else data.dishes.set(k, dish);
          });
          break;
        }
        case 'ingredients': {
          const dish = need('dish', 120);
          if (dish && !data.dishNames.has(nameKey(dish)))
            data.dishNames.set(nameKey(dish), dish);
          const name = lt(need('name', 200), 'nameHi', 200);
          const line: IngredientIn = {
            row,
            name: name!,
            qty: text('qty', 40) || undefined,
            for: forOf('for'),
            jainQty: text('jainQty', 30) || undefined,
            rate: num('rate', { max: 10_000_000 }),
            wastePct: num('waste', { max: 90 }),
            prep: text('prep', 120) || undefined,
          };
          finish(() => {
            const k = nameKey(dish);
            const list = data.ingredients.get(k) ?? [];
            if (list.length >= 120)
              problems.push(`"${dish}" has more than 120 ingredients`);
            else data.ingredients.set(k, [...list, line]);
          });
          break;
        }
        case 'steps': {
          const dish = need('dish', 120);
          if (dish && !data.dishNames.has(nameKey(dish)))
            data.dishNames.set(nameKey(dish), dish);
          const t = lt(need('text', MAX_TEXT), 'textHi');
          const step: StepIn = {
            row,
            text: t!,
            minutes: num('minutes', { int: true, max: 600 }),
            critical: bool('critical'),
            for: forOf('for'),
          };
          finish(() => {
            const k = nameKey(dish);
            const list = data.steps.get(k) ?? [];
            if (list.length >= 80)
              problems.push(`"${dish}" has more than 80 steps`);
            else data.steps.set(k, [...list, step]);
          });
          break;
        }
        case 'dodont': {
          const dish = need('dish', 120);
          if (dish && !data.dishNames.has(nameKey(dish)))
            data.dishNames.set(nameKey(dish), dish);
          const type =
            pick('type', { DO: 'Do', DONT: "Don't" }) ??
            (/^dont|^don.t/i.test(r.type ?? '') ? 'DONT' : undefined);
          if (!type && !problems.length) problems.push("Do / Don't is empty");
          const t = lt(need('text', MAX_TEXT), 'textHi');
          finish(() => {
            const k = nameKey(dish);
            const e = data.dodont.get(k) ?? { row, do: [], dont: [] };
            const list = type === 'DO' ? e.do : e.dont;
            if (list.length >= 30)
              problems.push(
                `"${dish}" has more than 30 ${type === 'DO' ? "do's" : "don'ts"}`,
              );
            else list.push(t!);
            data.dodont.set(k, e);
          });
          break;
        }
        case 'sides': {
          const dish = need('dish', 120);
          if (dish && !data.dishNames.has(nameKey(dish)))
            data.dishNames.set(nameKey(dish), dish);
          const type = pick('type', {
            ACCOMPANIMENT: 'Accompaniment',
            PACKAGING: 'Packaging',
          });
          if (!type && !problems.length) problems.push('Type is empty');
          const name = lt(need('name', 200), 'nameHi', 200);
          const side: SideIn = {
            row,
            name: name!,
            qty: text('qty', 30) || undefined,
            details: lt(text('details', MAX_TEXT), 'detailsHi'),
            cost: num('cost', { max: 1_000_000 }),
          };
          finish(() => {
            const k = nameKey(dish);
            const e = data.sides.get(k) ?? {
              row,
              accompaniments: [],
              packaging: [],
            };
            const list =
              type === 'ACCOMPANIMENT' ? e.accompaniments : e.packaging;
            if (list.length >= 30)
              problems.push(
                `"${dish}" has more than 30 ${type === 'ACCOMPANIMENT' ? 'accompaniments' : 'packaging items'}`,
              );
            else list.push(side);
            data.sides.set(k, e);
          });
          break;
        }
        case 'prices': {
          const dish = need('dish', 120);
          if (dish && !data.dishNames.has(nameKey(dish)))
            data.dishNames.set(nameKey(dish), dish);
          const ch = need('channel', 30);
          const channel = /^(menu|menu price|default|all)$/i.test(ch) ? '' : ch;
          const ver = (r.version ?? '').trim().toLowerCase();
          const variant: '' | 'JAIN' =
            ver === 'jain' || ver === 'jain only' ? 'JAIN' : '';
          if (
            ver &&
            !['jain', 'jain only', 'regular', 'regular only', 'all'].includes(
              ver,
            )
          )
            problems.push('Version must be Regular or Jain');
          if (ch && !channel && !variant)
            problems.push(
              'The regular menu price goes in Menu price on the Dishes sheet',
            );
          const price = num('price', { max: 1_000_000 });
          if (price === undefined && !problems.length)
            problems.push('Price ₹ is empty');
          finish(() => {
            const k = nameKey(dish);
            const e = data.prices.get(k) ?? { row, list: [] };
            if (e.list.length >= 80)
              problems.push(`"${dish}" has more than 80 prices`);
            else e.list.push({ row, channel, variant, price: price! });
            data.prices.set(k, e);
          });
          break;
        }
        case 'rates': {
          const name = need('name', 200);
          const rate = num('rate', { max: 10_000_000 });
          if (rate === undefined && !problems.length)
            problems.push('Rate ₹ is empty');
          const wastePct = num('waste', { max: 90 });
          finish(() =>
            data.rates.set(nameKey(name), { row, rate: rate!, wastePct }),
          );
          break;
        }
        case 'pages': {
          const section = pick('section', PAGE_SECTIONS);
          if (!section && !problems.length) problems.push('Section is empty');
          if (section && opts.pageSection && section !== opts.pageSection) {
            // This screen's Excel button only works on its own section.
            break;
          }
          const title = lt(need('page', 120), 'pageHi', 120);
          const kind = pick('kind', PAGE_KINDS);
          const frequency = lt(text('frequency', 200), 'frequencyHi');
          const target = lt(text('target', 200), 'targetHi');
          const group = text('group', 120);
          const line = lt(text('text', MAX_TEXT), 'textHi');
          const note = lt(text('note', MAX_TEXT), 'noteHi');
          if (!line && (group || note) && !problems.length)
            problems.push('Line is empty');
          finish(() => {
            const k = `${section}:${nameKey(title!.en)}`;
            const p: PageIn = data.pages.get(k) ?? {
              row,
              section: section!,
              title: title!,
              points: [],
              rows: [],
              groups: [],
              doList: [],
              dontList: [],
            };
            p.kind ??= kind;
            p.frequency ??= frequency;
            p.target ??= target;
            if (title!.hi && !p.title.hi) p.title = title!;
            data.pages.set(k, p);
            if (!line) return;
            const g = group.toLowerCase().replace(/[^a-z]/g, '');
            if (g === 'do' || g === 'dos') return void p.doList.push(line);
            if (g === 'dont' || g === 'donts')
              return void p.dontList.push(line);
            // Lines collect by type; the page type decides which list is kept.
            p.points.push(line);
            p.rows.push(note ? { item: line, notes: note } : { item: line });
            const gname = group || 'General';
            const existing = p.groups.find(
              (x) => nameKey(x.name.en) === nameKey(gname),
            );
            if (existing) existing.items.push(line);
            else p.groups.push({ name: { en: gname }, items: [line] });
          });
          break;
        }
        case 'delivery': {
          const channel = pick('channel', CHANNEL_LABELS);
          if (!channel && !problems.length) problems.push('Channel is empty');
          const title = lt(text('title', 120), 'titleHi', 120);
          const heading = lt(need('heading', 200), 'headingHi', 200);
          const point = lt(text('text', MAX_TEXT), 'textHi');
          finish(() => {
            const p = data.playbooks.get(channel!) ?? {
              row,
              channel: channel!,
              sections: [],
            };
            p.title ??= title;
            let sec = p.sections.find(
              (s) => nameKey(s.heading.en) === nameKey(heading!.en),
            );
            if (!sec) {
              if (p.sections.length >= 20) {
                problems.push(
                  `${CHANNEL_LABELS[channel!]} has more than 20 headings`,
                );
                return;
              }
              sec = { heading: heading!, items: [] };
              p.sections.push(sec);
            }
            if (point) {
              if (sec.items.length >= 40)
                problems.push(`"${heading!.en}" has more than 40 points`);
              else sec.items.push(point);
            }
            data.playbooks.set(channel!, p);
          });
          break;
        }
        case 'vehicles': {
          const channel = pick('channel', CHANNEL_LABELS);
          if (!channel && !problems.length) problems.push('Channel is empty');
          const name = lt(need('name', 120), 'nameHi', 120);
          const tier = pick('fit', VEHICLE_FIT);
          if (!tier && !problems.length) problems.push('Fit is empty');
          const capacity = lt(text('capacity', 200), 'capacityHi');
          finish(() => {
            const e = data.vehicles.get(channel!) ?? { row, list: [] };
            if (e.list.length >= 30) problems.push('More than 30 vehicles');
            else
              e.list.push({
                name: name!,
                tier: tier!,
                ...(capacity ? { capacity } : {}),
              });
            data.vehicles.set(channel!, e);
          });
          break;
        }
        case 'checklists': {
          const name = lt(need('name', 120), 'nameHi', 120);
          const frequency = pick('frequency', {
            DAILY: 'Daily',
            WEEKLY: 'Weekly',
          }) as 'DAILY' | 'WEEKLY' | undefined;
          let due = text('due', 10);
          if (due) {
            // Excel stores a time as a fraction of a day.
            if (/^0?\.\d+$/.test(due)) {
              const mins = Math.round(Number(due) * 1440);
              due = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
            }
            const m = /^(\d{1,2})[:.](\d{2})/.exec(due);
            if (m && +m[1] < 24 && +m[2] < 60)
              due = `${m[1].padStart(2, '0')}:${m[2]}`;
            else problems.push('Remind after must be a time like 11:30');
          }
          const group = lt(text('group', 120), 'groupHi', 120);
          const item = lt(need('item', 300), 'itemHi', 300);
          const kind = pick('type', CHECK_KINDS) ?? 'CHECK';
          const min = num('min', { min: -100, max: 1000 });
          const max = num('max', { min: -100, max: 1000 });
          if (min !== undefined && max !== undefined && min > max)
            problems.push('Min is above Max');
          const unit = text('unit', 10) || undefined;
          finish(() => {
            const k = nameKey(name!.en);
            const fresh: ChecklistIn = { row, name: name!, items: [] };
            const c = data.checklists.get(k) ?? fresh;
            c.frequency ??= frequency;
            c.dueTime ??= due || undefined;
            if (c.items.length >= 60) {
              problems.push(`"${name!.en}" has more than 60 items`);
              return;
            }
            c.items.push({
              label: item!,
              ...(group ? { group } : {}),
              kind,
              ...(kind !== 'CHECK' && min !== undefined ? { min } : {}),
              ...(kind !== 'CHECK' && max !== undefined ? { max } : {}),
              ...(unit ? { unit } : {}),
            });
            data.checklists.set(k, c);
          });
          break;
        }
        case 'amc': {
          const kind = pick('kind', AMC_KINDS);
          const name = need('name', 120);
          const dateOf = (key: string) => {
            const d = parseDate(r[key] ?? '');
            if (d === null)
              problems.push(
                `${label(key)} "${r[key]}" isn't a date (use DD-MM-YYYY)`,
              );
            return d ?? undefined;
          };
          const item: AmcIn = {
            row,
            kind,
            name,
            group: text('group', 40) || undefined,
            number: text('number', 80) || undefined,
            provider: text('provider', 120) || undefined,
            providerPhone: text('phone', 20) || undefined,
            issuedOn: dateOf('issued'),
            expiresOn: dateOf('expires'),
            cycle: pick('cycle', AMC_CYCLES),
            remindDays: num('remind', { int: true, min: 1, max: 365 }),
            cost: num('cost', { max: 10_000_000 }),
            notes: text('notes', 500) || undefined,
          };
          finish(() => {
            const dup = data.amc.find((a) => nameKey(a.name) === nameKey(name));
            if (dup) problems.push(`"${name}" is already on row ${dup.row}`);
            else data.amc.push(item);
          });
          break;
        }
        case 'vendors': {
          const category = pick('category', VENDOR_CATS);
          const name = need('name', 120);
          const v: VendorIn = {
            row,
            category,
            name,
            contactPerson: text('contact', 80) || undefined,
            phone: text('phone', 20) || undefined,
            altPhone: text('altPhone', 20) || undefined,
            website: text('website', 200) || undefined,
            notes: text('notes', 500) || undefined,
          };
          finish(() => {
            const dup = data.vendors.find(
              (a) => nameKey(a.name) === nameKey(name),
            );
            if (dup) problems.push(`"${name}" is already on row ${dup.row}`);
            else data.vendors.push(v);
          });
          break;
        }
      }
    }
  }
  return { data, errors };
}
