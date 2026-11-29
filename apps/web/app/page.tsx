import { AuthRedirectGate } from "@/components/marketing/auth-redirect-gate";
import { KitchenLanding } from "@/components/marketing/kitchen-landing";

// Rasoi OS's public landing page. A signed-in visitor is sent straight to
// their kitchen (/sop) by AuthRedirectGate.
export default function MarketingHomePage() {
  return (
    <>
      <AuthRedirectGate />
      <KitchenLanding />
    </>
  );
}
