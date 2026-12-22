# RasoiOS — Kitchen SOPs

Sidebar → **Kitchen SOPs** (`/sop`). Built from the "RasoiOS: Feature Comparison and
Idea Assessment" list. Uses Rasoi OS's existing outlets, staff, roles and notifications.

| Feature from the assessment | Where |
|---|---|
| Step-by-step dish SOPs, photo per step, chef's voice note | Dish SOPs → New SOP / open a dish |
| Hindi + English (also Gujarati, Marathi) | Every piece of SOP text has an English and a second-language box; cooks switch language on the SOP |
| Regular / Jain variant swap → general variant engine (Jain, Vegan, No onion-garlic, Less spicy, Gluten-free, Nut-free, custom) | Each ingredient/step: *Same / Leave out / Change to…*; changed lines turn green for that variant |
| Packaging and accompaniments per dish, plating | SOP editor sections |
| Share one SOP on WhatsApp | **WhatsApp** button: recipe as text + read-only public link `/s/sop/<token>` (no quiz answers) |
| Daily checklists with audit trail | Checklists tab — who ticked what and when; Past 14 days shows every change |
| Hygiene / temperature logs | Checklist items of type *Temperature* with a safe range; out-of-range readings alert managers |
| AMC and licence tracking + reminders | Licences & AMC tab (FSSAI, Fire NOC, trade licence, pest control…); reminders before expiry |
| Delivery channel playbooks (templates each kitchen fills in) | Delivery playbooks tab — Zomato / Swiggy / own delivery starter templates |
| Staff acknowledgement + quizzes | "I have read this" per SOP version; optional quiz, 80% to pass |
| SOP versioning, change history, alerts on change | Every save is a new version with a note; staff are notified and must re-read |
| Reminders | Overdue checklists (after their due time) and licences/AMCs (N days before expiry) — bell notifications |
| Starter content library | Dish SOPs → Starter library (6 dishes in English/Hindi/Gujarati with Jain/Vegan swaps); starter checklists, playbooks and licences |
| Fast SOP capture | Paste many steps at once; microphone dictation in Hindi / Gujarati / Marathi / English (Chrome, Edge, Android) |
| Multi-outlet owner dashboard | Outlets tab — checklists done, overdue, temperature alerts, licences, training % per outlet |

## v2 — the Kitchen SOP app layout and features

`/sop` is now a **Kitchen** home of colour-coded sections (the Kitchen SOP draft's look:
pastel quick tabs, chrome-yellow contextual Back button, English with Hindi under it,
floating Back / Top on long pages).

| Section | What it does |
|---|---|
| Dish Library (`/sop/dishes`) | Sections with a code, Hindi name, colour, order and *staff can see / managers only*; dish rows with photo, price, Jain tag, food cost % |
| Dish page (`/sop/<id>`) | Photo carousel, Prep video / Cutting / Audio tabs, Regular ↔ Jain switch (whole SOP swaps; page turns lemon-green), Jain critical points, Accompaniments and Packaging sheets with photos, ingredients, do's / don'ts, numbered steps, plating / packing / allergen notes, "Photo for approval", selective **Share this SOP** (phone share menu, chosen parts and photos, optional read-only link) |
| Food costing | On each dish (managers): exact amount + rate (₹/kg, /L, /piece, waste %) per ingredient, cost per accompaniment / packaging item, other cost lines → cost to make, food cost % against the target (default 28%), money left per channel after commission. `/sop/costing` lists every dish |
| Rate book | `/sop/costing?tab=rates`: every ingredient across the menu with its common rate (₹ per kg / L / piece), the spread when dishes disagree, the last change in %, and its supplier from the Directory (with a call button). One update sets the rate in every dish that costs it in the same unit (a per-piece line in another dish is left alone and named). Every rate change — dish page, Excel upload or rate book — is logged with date, who, supplier and an optional note, so cost creep shows |
| Menu engineering | `/sop/costing?tab=engineering`: enter a rough sold / month per dish; dishes are grouped Stars / Plowhorses / Puzzles / Dogs (popular = at least 70% of an equal share of plates; high margin = at or above the sales-weighted average margin, after the chosen channel's commission), each with what to do. Dishes losing money per plate are called out |
| Prep recipes (misos) | A dish can be marked **Prep recipe** (Edit SOP): a sauce, rice, filling or marinade made in a batch, with what one batch makes (e.g. 1.8 kg) and its portions (22). Its batch cost becomes a rate per kg / litre / portion. In a dish, an ingredient line is linked under **Made from prep**: its rate comes from the prep and stays in step when any raw rate changes (also through preps inside preps). Cooks open the prep's ingredients in place, scaled to the amount the dish uses, with a link to the full recipe. Costing lists preps with batch cost, ₹/kg and ₹/portion; menu engineering leaves them out. Excel: Dishes sheet *Prep recipe / Batch makes / Batch portions*, Ingredients sheet *Made from prep* (a line named exactly like a prep is linked on its own) |
| Channel prices | A dish can sell for a different price on each channel (Zomato, Swiggy, takeaway, walk-in… from Costing → Target & channels), and the Jain version can have its own menu price. Set them on the dish page (blank = the menu price); each channel shows its food cost % and ₹ left after commission. The costing table and menu engineering use the channel's own price. Excel: **Channel Prices** sheet (Dish, Channel, Version, Price ₹; Channel "Menu" + Version Jain = the Jain menu price); a new channel name is added with 0% commission |
| Cleaning & Washing, Storage, Hygiene Tips (`/sop/guides/<section>`) | Pages of steps, points, or item + note tables, each with its check frequency; Oil Change Log is a working log |
| Party list | ~70 event items with quantities, do's / don'ts, send the packing list on WhatsApp |
| Delivery & Online (`/sop/delivery`) | Our standard (with vehicle fitment chart), own app, Uber, Porter, Zomato, Swiggy — brand-coloured channel buttons, a quick tab per topic |
| Checklists & Logs | Grouped checklists; staff can't untick, they add a correction note; daily in / out ledger |
| AMC & Licences | Groups (equipment, safety, pest control, licences, insurance) and service cycles — the next due date is worked out on "Mark serviced" |
| Directory | Vendors by category — tap to call, save to contacts |
| Photo log | Plated photos chefs send; managers are notified |
| Excel | Every screen (managers) has an **Excel** button: blank template with example rows, "Download my data", and upload with a preview of what is added / updated before saving. See below |
| Import | A RasoiOS bundle (.json: sections, dishes with photos, guides, playbooks, checklists, AMC, vendors) or a Kitchen SOP HTML file (its dishes and sections — data is read, never run). Safe to run twice |
| Icons | Each section has its own icon and colour: side rail, phone bottom bar, Kitchen tiles and page headers |
| Community (`/sop/community`, owner only) | First visit asks: *personal / internal use only* or *join the private community*. The circle has the hero note, ground rules, **this week's question** (topics take turns, one per week), 7 Industry Pulse cards, "Unheard voices" topics with the owner's own take on each (6 starter topics), and Members (type, business, city, phone, website, photo, notes, *Member* / *Interested*). "Change my choice" any time. Only the OWNER role sees it — managers get 403. It is the owner's own list of people they know; it does not connect restaurants |
| Checklist archive | Checklists → **Archive**: the last 14 days, or pick any date to see that day's lists (and that week's weekly lists), however long ago |

## POS (billing and sales)

Rasoi OS also has the full POS, the same one as F Cartel, in Rasoi OS's look. The side rail
has two groups, **Kitchen** and **POS & Sales**. The group you're in is listed first, and POS
pages use the full width. On phones the bottom bar shows the current group, with a
**POS / KITCHEN** switch first. The Kitchen home has a POS row of tiles. Each POS page has the
Rasoi heading: the section's icon on its pastel tile, a "POS · बिलिंग" eyebrow and the title
in English and Hindi.

| Section | What it does |
|---|---|
| Billing (POS) `/pos` | Dine-in by table, takeaway and delivery (address, pincode, schedule for later); add-ons and half / full; notes; Save, Save & Print KOT, payment (cash / UPI / card, part payment), receipt |
| Orders `/orders` | New online orders to accept, in progress, history; filter by online / takeaway / delivery / dine-in |
| Tables `/tables` | Live floor, table QR ordering, waiter / bill requests |
| Kitchen Display `/kds` | KOTs by station, auto-print KOT on the printer PC |
| Menu & Add-ons `/menu` | Categories, items, prices, tax, add-on groups, kitchen stations, Excel import / export |
| Home Delivery `/delivery` | Riders, tracking, zones |
| Online Store `/storefront` | Own ordering website for delivery / takeaway |
| Reservations, Customers, Loyalty, Stock, Sales Dashboard, Reports | As in F Cartel |
| Settings | Online orders, QR geofence, business day, takeaway charge, kiosk, token, printing, apps, UPI, loyalty; tabs for Zomato & Swiggy, WhatsApp, webhooks, API keys, sync, backup |

Not switched on (routes go to the kitchen): Team, Accounting, Marketing, Operations, Attendance.

### Clear test data

Settings → **Clear test data** (owner only, one branch, type the branch name to confirm). It
always removes the branch's bills with their items, KOTs and payments, plus reservations,
waitlist, table calls and cash closings; tables go back to free and order numbers restart.
Options: customers too (otherwise kept with visits, spend and points set to 0), and the menu
too (categories, items, add-on groups). It keeps staff, tables, kitchen stations, printers,
settings, stock and the Dish Library. It is refused when the branch has VERI*FACTU records, and
it is written to the audit log.

### Dishes ↔ POS menu items

A POS menu item can be linked to its Dish Library dish (`menu_items.sopId`, one item per dish
per branch). Dish Library → **POS menu** shows every dish with its item:

- **Link by name**: dishes whose name (any language) matches an unlinked item get linked.
- **Link and add the rest**: also adds the other dishes to the menu, in a category named like
  the dish's section ("Other dishes" without one), with the tax most items use and a veg guess
  from the name that can be switched before applying. Dishes without a menu price are left out.
- Each dish can be linked, changed or unlinked by hand.

Both show a preview first. A linked item takes the dish's menu price and its cost to make
(`costPrice`, used in the reports' margins). When the menu price changes in the Dish Library
(dish page, Costing or Excel), every linked item takes the new price. On the Menu page a linked
item has a **Recipe** chip that opens the dish.

## Excel templates

One workbook layout, one sheet per kind of content: **Sections, Dishes, Ingredients, Steps,
Do & Don't, Sides & Packing, Ingredient Rates, Kitchen Pages** (cleaning / storage / hygiene /
party, one row per line), **Delivery, Delivery Vehicles, Checklists, AMC & Licences, Vendors**.
A screen's Excel button only carries its own sheets (e.g. Storage → Kitchen Pages filtered to
Storage); the Kitchen page has the whole kitchen. Required headings are maroon; every heading
has a note saying what to enter; fixed choices are drop-downs.

- Matched by English name: existing things are updated, new ones added, nothing is deleted.
- Dishes / AMC / Vendors: an empty cell keeps the current value. List sheets (Ingredients,
  Steps, Kitchen Pages, Delivery, Checklists…) replace that dish's / page's / checklist's lines
  with exactly the rows given, keeping photos, other languages and checklist tick history.
- Jain: the **For** column (All / Regular only / Jain only) and **Jain quantity** map to the
  variant engine. Ingredient Rates apply one rate to that ingredient in every dish.
- A dish whose recipe changed gets a new version (staff re-read it); only rates / prices
  changing does not. Uploading a file runs as a preview first (`apply=true` saves).
- Grey example rows left exactly as in the template are skipped.

API: `GET /sop/sheets/template|export?scope=…&branchId=…`, `POST /sop/sheets/import?scope=…&branchId=…[&apply=true]`
(scopes: all, dishes, costing, cleaning, storage, hygiene, party, delivery, checklists, amc,
directory). Code: `apps/backend/src/modules/sop/kitchen-sheets.ts` (sheets, read/write, row
checks) and `kitchen-sheets.service.ts` (compare with the database and save).

Also in Rasoi OS (from the POS): recipes for stock, auto stock deduction, aggregator
integration, vendor directory (Inventory → Suppliers), multi-outlet.

Not built: AI photo-to-SOP (needs an AI provider key), full offline mode.

**Permissions:** `sop.view` (read SOPs, sign off, fill checklists) and `sop.manage`
(write SOPs, checklists, playbooks, licences; see training and outlets). The migration
grants `sop.view` to the built-in staff roles and `sop.manage` to Manager and Chef of
existing restaurants; change it under Settings → Roles.
