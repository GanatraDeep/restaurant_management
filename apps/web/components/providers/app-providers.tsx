"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { useEffect, useState } from "react";
import { installExternalLinks } from "@/lib/external-links";
import { I18nProvider } from "@/lib/i18n/context";
import { Toaster } from "@/components/ui/sonner";

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 10_000, retry: 1 },
        },
      }),
  );

  // In the desktop / Android app: other sites and new-tab links open in the
  // default browser, not in place of the POS.
  useEffect(() => installExternalLinks(), []);

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <I18nProvider>
        <QueryClientProvider client={queryClient}>
          {children}
          {/* "Saved" / "Could not save" popups for every toast.* call. Top
              centre so the phone's bottom nav never covers them. */}
          <Toaster position="top-center" richColors closeButton duration={3500} />
        </QueryClientProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
