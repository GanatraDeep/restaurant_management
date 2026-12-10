import { TEMPLATES } from "@/lib/storefront/templates";

/** Small static picture of a template: hero colours, emoji and a menu row. */
export function TemplateThumb({ id }: { id: string }) {
  const t = TEMPLATES.find((x) => x.id === id) ?? TEMPLATES[0];
  const th = t.theme;
  return (
    <div className="relative aspect-[16/10] overflow-hidden" style={{ background: th.background, fontFamily: undefined }}>
      <div className="absolute inset-x-0 top-0 h-[62%]" style={{ background: t.heroBackground }} />
      <div className="absolute left-3 top-3 right-3 flex items-center gap-1.5">
        <span className="h-4 w-4 rounded" style={{ background: th.primary }} />
        <span className="h-1.5 w-16 rounded-full" style={{ background: t.heroDark ? "rgba(255,255,255,.7)" : th.text, opacity: 0.7 }} />
      </div>
      <div className="absolute left-3 top-[24%] flex max-w-[58%] flex-col gap-1.5">
        <span className="h-2.5 w-full rounded-full" style={{ background: t.heroDark ? "#fff" : th.text }} />
        <span className="h-2.5 w-3/4 rounded-full" style={{ background: t.heroDark ? "#fff" : th.text }} />
        <span className="mt-1 h-4 w-14" style={{ background: th.primary, borderRadius: Math.min(th.radius, 10) }} />
      </div>
      <div className="absolute right-4 top-[14%] text-5xl drop-shadow">{t.heroEmoji}</div>
      <div className="absolute inset-x-3 bottom-3 flex gap-2">
        {t.demo.categories[0].items.slice(0, 3).map((i) => (
          <div
            key={i.name}
            className="flex flex-1 items-center gap-1 p-1.5 text-lg"
            style={{ background: th.surface, borderRadius: Math.min(th.radius, 12), boxShadow: "0 2px 8px rgba(0,0,0,.12)" }}
          >
            {i.emoji}
            <span className="h-1.5 flex-1 rounded-full" style={{ background: th.muted, opacity: 0.5 }} />
          </div>
        ))}
      </div>
    </div>
  );
}
