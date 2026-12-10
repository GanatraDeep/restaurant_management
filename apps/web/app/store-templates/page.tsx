import Link from "next/link";
import { TemplateThumb } from "@/components/storefront/template-thumb";
import { TEMPLATES } from "@/lib/storefront/templates";

export const metadata = { title: "Storefront templates — F Cartel" };

export default function StoreTemplatesPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Online store templates</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        A ready-made delivery &amp; takeaway website for every kind of restaurant. Open any template to try it, then pick it in
        Online store and change the colours, banner and text to match your brand.
      </p>
      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {TEMPLATES.map((t) => (
          <Link
            key={t.id}
            href={`/s/demo/${t.id}`}
            className="group overflow-hidden rounded-2xl border border-border bg-card transition hover:-translate-y-0.5 hover:shadow-lg"
          >
            <TemplateThumb id={t.id} />
            <div className="p-4">
              <div className="flex items-center justify-between">
                <span className="font-semibold">{t.name}</span>
                <span className="text-xs font-medium text-primary group-hover:underline">Try demo →</span>
              </div>
              <div className="text-xs font-medium text-muted-foreground">{t.bestFor}</div>
              <p className="mt-2 text-sm text-muted-foreground">{t.description}</p>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}

