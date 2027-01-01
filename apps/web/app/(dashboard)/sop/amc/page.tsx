"use client";

import { KitchenHeader } from "@/components/kitchen/kit";
import { ExcelButton } from "@/components/kitchen/excel-dialog";
import { ComplianceTab } from "@/components/sop/compliance-tab";
import { EmptyState } from "@/components/kitchen/kit";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";

export default function AmcPage() {
  const { data: me } = useCurrentUser();
  if (me && !hasPermission(me.user, "kitchen.amc.view")) return <EmptyState title="Not allowed for your role" sub="Ask your owner to turn on AMC & licences for your role." />;
  return (
    <div className="flex flex-col gap-5">
      <KitchenHeader back={{ href: "/sop", label: "Back to Kitchen" }} eyebrow="Kitchen · managers" title={{ en: "AMC & Licences", hi: "AMC और लाइसेंस" }}
        sub={{ en: "Equipment service, safety, pest control, licences and insurance — with due dates", hi: "उपकरण सर्विस, सेफ्टी, लाइसेंस — ड्यू डेट के साथ" }}
        icon="amc" actions={<ExcelButton scope="amc" />} />
      <ComplianceTab />
    </div>
  );
}
