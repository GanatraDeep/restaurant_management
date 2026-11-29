import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Inter, Noto_Sans_Devanagari } from "next/font/google";
import { AppProviders } from "@/components/providers/app-providers";
import "./globals.css";

// The Kitchen SOP app's type: Inter, Noto Sans Devanagari for Hindi /
// Marathi text, IBM Plex Mono for codes and labels.
const appSans = Inter({ variable: "--font-app-sans", subsets: ["latin"] });
const appHindi = Noto_Sans_Devanagari({ variable: "--font-app-hi", subsets: ["devanagari"], weight: ["400", "500", "600", "700"] });
const appMono = IBM_Plex_Mono({ variable: "--font-app-mono", subsets: ["latin"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: "Rasoi OS — kitchen SOPs your chefs can follow",
  description:
    "Dish SOPs with photos and Jain versions, hygiene, checklists, delivery playbooks, AMC and food costing — in English and Hindi.",
  manifest: "/manifest.json",
  icons: {
    icon: [{ url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" }],
    apple: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#AD4670",
  // Lets the bottom nav / sheets sit inside the notch + home-indicator safe areas.
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${appSans.variable} ${appHindi.variable} ${appMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
