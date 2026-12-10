"use client";

import { useMemo } from "react";
import { LoyaltyActivity, LoyaltyRewards, LoyaltyTiers } from "@/components/loyalty/loyalty-catalog";
import { LoyaltyMembers } from "@/components/loyalty/loyalty-members";
import { LoyaltyOverview } from "@/components/loyalty/loyalty-overview";
import { LoyaltyProgramForm } from "@/components/loyalty/loyalty-program-form";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { useBranch } from "@/hooks/use-branch";
import { useLoyaltyProgram } from "@/hooks/use-loyalty";
import { useSettings } from "@/hooks/use-settings";

export default function LoyaltyPage() {
  const { branchId } = useBranch();
  const { data: me } = useCurrentUser();
  const canEdit = hasPermission(me?.user, "settings.manage");
  const canAdjust = hasPermission(me?.user, "customers.manage");
  const { data: settings } = useSettings(branchId);
  const { data, isLoading } = useLoyaltyProgram(branchId);
  const currency = settings?.restaurant.currency ?? "INR";

  const { money, symbol } = useMemo(() => {
    const fmt = new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 });
    const sym = fmt.formatToParts(0).find((p) => p.type === "currency")?.value ?? currency;
    return { money: (n: number) => fmt.format(n), symbol: sym };
  }, [currency]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[32px] font-semibold tracking-tight text-foreground">Loyalty</h1>
        <p className="text-sm text-muted-foreground">
          {data?.program.name ?? "Rewards"} for this branch: points or cashback, tiers, bonuses and referrals
        </p>
      </div>

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="members">Members</TabsTrigger>
          <TabsTrigger value="program">Program</TabsTrigger>
          <TabsTrigger value="tiers">Tiers</TabsTrigger>
          <TabsTrigger value="rewards">Rewards</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="pt-3">
          <LoyaltyOverview branchId={branchId} money={money} />
        </TabsContent>
        <TabsContent value="members" className="pt-3">
          <LoyaltyMembers branchId={branchId} money={money} canAdjust={canAdjust} />
        </TabsContent>
        <TabsContent value="program" className="pt-3">
          {isLoading || !data ? (
            <Skeleton className="h-96 rounded-xl" />
          ) : (
            <LoyaltyProgramForm
              key={`${branchId}-${data.program.configured}`}
              branchId={branchId}
              program={data.program}
              canEdit={canEdit}
              currencySymbol={symbol}
            />
          )}
        </TabsContent>
        <TabsContent value="tiers" className="pt-3">
          <LoyaltyTiers branchId={branchId} tiers={data?.tiers ?? []} canEdit={canEdit} money={money} />
        </TabsContent>
        <TabsContent value="rewards" className="pt-3">
          <LoyaltyRewards
            branchId={branchId}
            rewards={data?.rewards ?? []}
            canEdit={canEdit}
            money={money}
            pointValue={data?.program.pointValue ?? 0}
          />
        </TabsContent>
        <TabsContent value="activity" className="pt-3">
          <LoyaltyActivity branchId={branchId} money={money} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
