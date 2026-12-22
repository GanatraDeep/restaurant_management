import type { Metadata } from "next";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:4001";

// The restaurant's own title and description in search results and link previews.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  try {
    const res = await fetch(`${BACKEND_URL}/api/v1/public/store/${encodeURIComponent(slug)}`, { next: { revalidate: 300 } });
    if (!res.ok) return { title: "Order online" };
    const d = (await res.json()) as {
      restaurant: { name: string; logoUrl: string | null };
      storefront: { seoTitle?: string | null; seoDescription?: string | null; tagline?: string | null; bannerUrl?: string | null };
    };
    const title = d.storefront.seoTitle || `${d.restaurant.name} — Order online`;
    const description = d.storefront.seoDescription || d.storefront.tagline || `Order from ${d.restaurant.name} for delivery or takeaway.`;
    const image = d.storefront.bannerUrl || d.restaurant.logoUrl || undefined;
    return {
      title,
      description,
      openGraph: { title, description, images: image ? [image] : undefined },
      icons: d.restaurant.logoUrl ? { icon: d.restaurant.logoUrl } : undefined,
    };
  } catch {
    return { title: "Order online" };
  }
}

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return children;
}
