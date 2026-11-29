import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { BRAND } from "@/lib/brand";

const SECTIONS = [
  { title: "Dish Library", hi: "डिश लाइब्रेरी", body: "Every dish as a recipe card: ingredients, method, plating photo, cutting video, Regular and Jain versions side by side." },
  { title: "Cleaning & Washing", hi: "सफाई और धुलाई", body: "Step-by-step routines for every station, tawa, fryer and floor, so closing looks the same whoever is on shift." },
  { title: "Storage", hi: "स्टोरेज", body: "What goes where, how long it keeps, how it is labelled. FIFO and temperature rules your team can read in a glance." },
  { title: "Hygiene Tips", hi: "हाइजीन टिप्स", body: "Personal hygiene, allergen and Jain protocols, oil-change log: the rules that keep a kitchen safe and inspected." },
  { title: "Delivery & Online", hi: "डिलीवरी और ऑनलाइन", body: "Packing playbooks per channel, accompaniments and packaging per dish, and a vehicle chart for every order size." },
  { title: "Checklists", hi: "चेकलिस्ट", body: "Opening, closing and daily checks staff tick off on a phone. Overdue lists show up red for the manager." },
  { title: "Party List", hi: "पार्टी लिस्ट", body: "Scale a party menu and get the prep and packing list in one place." },
  { title: "Directory & AMC", hi: "डायरेक्टरी और AMC", body: "Vendors, technicians and service cycles for every machine, with reminders before an AMC lapses." },
  { title: "Food Costing", hi: "फूड कॉस्टिंग", body: "Plate cost and food-cost % for every dish against your target, visible only to owners and managers." },
];

const STEPS = [
  { n: "01", title: "Add your dishes", body: "Start from the starter library, import your Kitchen SOP file, or write each recipe card yourself." },
  { n: "02", title: "Invite your team", body: "Chefs and helpers sign in on their own phones and see only what their role allows." },
  { n: "03", title: "Cook the same way, every time", body: "Staff follow the card, send a photo of the plate for approval, and tick their checklists." },
];

/**
 * Rasoi OS public landing page, in the Kitchen SOP app's look: plain white
 * page, maroon accent, mono eyebrow labels and Hindi beside English.
 */
export function KitchenLanding() {
  return (
    <div className="flex min-h-full flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1180px] items-center gap-3 px-4 py-3">
          <Link href="/" className="flex items-center gap-2" aria-label={`${BRAND.name} home`}>
            <Logo size={32} />
            <span className="flex flex-col leading-none">
              <span className="text-base font-extrabold tracking-tight text-primary">{BRAND.name}</span>
              <span className="mt-0.5 hidden whitespace-nowrap font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground sm:block">Kitchen SOPs · रसोई</span>
            </span>
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <Link href="/login" className="whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground">
              Sign in
            </Link>
            <Link href="/signup" className="whitespace-nowrap rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
              Get started
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1">
        <section className="mx-auto max-w-[1180px] px-4 pb-14 pt-14 sm:pt-20">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-primary">Kitchen SOP · रसोई की किताब</p>
          <h1 className="mt-3 max-w-3xl text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-6xl">
            Every dish, cooked the same way — whoever is on the stove.
          </h1>
          <p className="mt-5 max-w-2xl text-base text-muted-foreground sm:text-lg">
            {BRAND.name} keeps your recipes, cleaning routines, storage rules and checklists on every chef&rsquo;s phone, in English and
            हिन्दी. Not a billing system — just your kitchen&rsquo;s rule book, done properly.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/signup" className="rounded-full bg-primary px-6 py-3 text-sm font-bold text-primary-foreground hover:opacity-90">
              Start your kitchen book
            </Link>
            <Link href="/login" className="rounded-full border border-border bg-secondary px-6 py-3 text-sm font-semibold hover:border-primary">
              I already have an account
            </Link>
          </div>
        </section>

        <section className="border-y border-border bg-secondary/60">
          <div className="mx-auto max-w-[1180px] px-4 py-14">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">What&rsquo;s inside</p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">One app for the whole kitchen</h2>
            <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {SECTIONS.map((s) => (
                <div key={s.title} className="rounded-xl border border-border bg-background p-5">
                  <div className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                    <h3 className="text-[15px] font-bold">{s.title}</h3>
                  </div>
                  <p className="mt-0.5 pl-3.5 font-mono text-[11px] text-muted-foreground">{s.hi}</p>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1180px] px-4 py-14">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">How it works</p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Set up in an afternoon</h2>
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.n} className="border-t-2 border-primary pt-4">
                <p className="font-mono text-xs font-bold text-primary">{s.n}</p>
                <h3 className="mt-1 text-lg font-bold">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
              </div>
            ))}
          </div>
          <div className="mt-12 rounded-2xl bg-accent p-6 sm:p-8">
            <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">Owners decide, staff follow.</h2>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              Managers write and approve the cards, see food cost and the photo log. Staff can read, tick and add a correction note —
              never untick or change a recipe.
            </p>
            <Link href="/signup" className="mt-5 inline-block rounded-full bg-primary px-6 py-3 text-sm font-bold text-primary-foreground hover:opacity-90">
              Get started free
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center gap-3 px-4 py-6 text-xs text-muted-foreground">
          <span className="font-bold text-primary">{BRAND.name}</span>
          <span className="font-mono">Kitchen SOPs your chefs can follow</span>
          <span className="ml-auto flex gap-4">
            <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
            <Link href="/terms" className="hover:text-foreground">Terms</Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
