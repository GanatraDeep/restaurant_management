"use client";

import { BranchNotice } from "@/components/layout/branch-notice";
import {
  ChefHat,
  Globe,
  PackageX,
  ReceiptText,
  Store,
  Timer,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { QuickActions } from "@/components/dashboard/quick-actions";
import { SalesOverview } from "@/components/dashboard/sales-overview";
import { TrendChart } from "@/components/dashboard/trend-chart";
import { OrderDetailDialog } from "@/components/orders/order-detail-dialog";
import { RefundDialog } from "@/components/orders/refund-dialog";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useBranch } from "@/hooks/use-branch";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { useLowStockIngredients } from "@/hooks/use-inventory";
import { useManagedOrders } from "@/hooks/use-orders";
import { openEntity } from "@/lib/entity-events";
import { useDashboardSummary, useDashboardTrends } from "@/hooks/use-dashboard";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

const ONLINE_ORDER_TYPES = new Set(["QR_ORDER", "KIOSK"]);

function TableStatusRow({
  label,
  count,
  dotClass,
}: {
  label: string;
  count: number;
  dotClass: string;
}) {
  return (
    <div className="flex items-center justify-between py-1.5 text-sm">
      <div className="flex items-center gap-2">
        <span className={cn("h-2 w-2 rounded-full", dotClass)} />
        <span className="text-muted-foreground">{label}</span>
      </div>
      <span className="font-medium tabular-nums text-foreground">{count}</span>
    </div>
  );
}

export default function DashboardPage() {
  const { branchId } = useBranch();
  const { data } = useDashboardSummary(branchId);
  const { data: trends, isLoading: trendsLoading } =
    useDashboardTrends(branchId);
  const { data: me } = useCurrentUser();
  const canInventory = hasPermission(me?.user, "inventory.manage");
  const [viewingOrderId, setViewingOrderId] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[32px] font-semibold tracking-tight text-foreground">
          Dashboard
        </h1>
        <p className="text-sm text-muted-foreground">
          Sales, money and what needs attention right now
        </p>
      </div>

      <OrderDetailDialog
        branchId={branchId}
        orderId={viewingOrderId}
        open={!!viewingOrderId}
        onOpenChange={(open) => !open && setViewingOrderId(null)}
      />

      <BranchNotice />

      <PendingOrdersBanner branchId={branchId} />

      <QuickActions />

      <SalesOverview branchId={branchId} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card className="flex flex-col gap-3 p-6 lg:col-span-1">
          <h2 className="flex items-center gap-2 text-[18px] font-medium text-foreground">
            <Timer className="h-[18px] w-[18px] text-muted-foreground" />
            Recent transactions
            <Link
              href="/orders"
              className="ml-auto text-xs font-normal text-muted-foreground hover:text-foreground"
            >
              View all
            </Link>
          </h2>
          <div className="flex flex-col divide-y divide-border">
            {data?.recentOrders.length === 0 && (
              <p className="py-4 text-sm text-muted-foreground">
                No paid orders yet.
              </p>
            )}
            {data?.recentOrders.map((order) => {
              const isOnline = ONLINE_ORDER_TYPES.has(order.type);
              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => setViewingOrderId(order.id)}
                  className="flex items-center justify-between py-2.5 text-left text-sm transition hover:opacity-80"
                  title="View order details"
                >
                  <div className="flex flex-col">
                    <span className="font-medium text-foreground">
                      #{order.orderNumber}
                    </span>
                    <Badge
                      variant="secondary"
                      className={cn(
                        "mt-0.5 w-fit text-[11px] font-normal",
                        isOnline && "bg-primary/10 text-primary",
                      )}
                    >
                      {order.type.replace("_", " ")}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="font-medium tabular-nums text-foreground">
                      {formatCurrency(order.totalAmount)}
                    </span>
                    <RefundDialog
                      branchId={branchId}
                      orderId={order.id}
                      orderNumber={order.orderNumber}
                      maxAmount={Number(order.totalAmount)}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        {canInventory && <LowStockCard branchId={branchId} />}
        <Card className="flex flex-col gap-3 p-6 lg:col-span-1">
          <h2 className="flex items-center gap-2 text-[18px] font-medium text-foreground">
            <ReceiptText className="h-[18px] w-[18px] text-muted-foreground" />
            Order channels
          </h2>
          <p className="text-xs text-muted-foreground">
            Today, self-serve vs staff-entered
          </p>
          {data && (
            <>
              <div className="flex items-center justify-between py-1.5 text-sm">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Globe className="h-3.5 w-3.5" />
                  Online (QR / kiosk)
                </div>
                <span className="font-medium tabular-nums text-foreground">
                  {data.channels.online}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 text-sm">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Store className="h-3.5 w-3.5" />
                  Offline (dine-in / takeaway / phone)
                </div>
                <span className="font-medium tabular-nums text-foreground">
                  {data.channels.offline}
                </span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full bg-primary transition-all"
                  style={{
                    width: `${
                      data.channels.online + data.channels.offline === 0
                        ? 0
                        : (data.channels.online /
                            (data.channels.online + data.channels.offline)) *
                          100
                    }%`,
                  }}
                />
              </div>
            </>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="flex flex-col gap-1 p-6 lg:col-span-1">
          <h2 className="mb-3 text-[18px] font-medium text-foreground">
            Tables
          </h2>
          {data && (
            <>
              <TableStatusRow
                label="Available"
                count={data.tables.available}
                dotClass="bg-success"
              />
              <TableStatusRow
                label="Occupied"
                count={data.tables.occupied}
                dotClass="bg-primary"
              />
              <TableStatusRow
                label="Reserved"
                count={data.tables.reserved}
                dotClass="bg-warning"
              />
              <TableStatusRow
                label="Cleaning"
                count={data.tables.cleaning}
                dotClass="bg-muted-foreground"
              />
            </>
          )}
        </Card>

        <Card className="flex flex-col gap-1 p-6 lg:col-span-1">
          <h2 className="mb-3 flex items-center gap-2 text-[18px] font-medium text-foreground">
            <ChefHat className="h-[18px] w-[18px] text-muted-foreground" />
            Kitchen queue
          </h2>
          {data && (
            <>
              <TableStatusRow
                label="New"
                count={data.kitchenQueue.new}
                dotClass="bg-primary"
              />
              <TableStatusRow
                label="Accepted"
                count={data.kitchenQueue.accepted}
                dotClass="bg-warning"
              />
              <TableStatusRow
                label="Preparing"
                count={data.kitchenQueue.preparing}
                dotClass="bg-warning"
              />
              <TableStatusRow
                label="Ready"
                count={data.kitchenQueue.ready}
                dotClass="bg-success"
              />
            </>
          )}
        </Card>

        <div className="sm:col-span-2">
          <TrendChart
            title="Food waste cost — last 14 days"
            icon={Trash2}
            data={trends?.waste ?? []}
            valueKey="cost"
            color="var(--warning)"
            valueFormatter={(v) => formatCurrency(v)}
            isLoading={trendsLoading}
            emptyMessage="No waste logged in the last 14 days — nice."
          />
        </div>
      </div>
    </div>
  );
}

/** Ingredients at or below their reorder level, lowest first. */
function LowStockCard({ branchId }: { branchId: string | null }) {
  const { data, isLoading } = useLowStockIngredients(branchId);
  const items = [...(data ?? [])].sort(
    (a, b) =>
      Number(a.currentStock) / (Number(a.reorderLevel) || 1) -
      Number(b.currentStock) / (Number(b.reorderLevel) || 1),
  );
  const qty = (v: string, unit: string) =>
    `${Number(v).toLocaleString("en-IN", { maximumFractionDigits: 2 })} ${unit.toLowerCase()}`;
  return (
    <Card className="flex flex-col gap-3 p-6">
      <h2 className="flex items-center gap-2 text-[18px] font-medium text-foreground">
        <PackageX className="h-[18px] w-[18px] text-muted-foreground" />
        Low stock
        {items.length > 0 && (
          <Badge variant="secondary" className="bg-warning/10 text-warning">
            {items.length}
          </Badge>
        )}
        <Link
          href="/inventory"
          className="ml-auto text-xs font-normal text-muted-foreground hover:text-foreground"
        >
          Open inventory
        </Link>
      </h2>
      {isLoading ? (
        <Skeleton className="h-40 rounded-xl" />
      ) : items.length === 0 ? (
        <p className="py-4 text-sm text-muted-foreground">
          Everything is above its reorder level.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {items.slice(0, 6).map((i) => {
            const out = Number(i.currentStock) <= 0;
            return (
              <li
                key={i.id}
                className="flex items-center justify-between gap-3 py-2.5 text-sm"
              >
                <span className="min-w-0 truncate font-medium text-foreground">
                  {i.name}
                </span>
                <span className="flex shrink-0 flex-col items-end">
                  <span
                    className={cn(
                      "font-medium tabular-nums",
                      out ? "text-destructive" : "text-warning",
                    )}
                  >
                    {out
                      ? "Out of stock"
                      : `${qty(i.currentStock, i.unit)} left`}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    Reorder at {qty(i.reorderLevel, i.unit)}
                  </span>
                </span>
              </li>
            );
          })}
          {items.length > 6 && (
            <li className="pt-2.5 text-xs text-muted-foreground">
              +{items.length - 6} more —{" "}
              <Link href="/inventory" className="underline underline-offset-2">
                see all
              </Link>
            </li>
          )}
        </ul>
      )}
    </Card>
  );
}

// Online orders waiting for a decision — shown on top so they can't be missed.
function PendingOrdersBanner({ branchId }: { branchId: string | null }) {
  const { data } = useManagedOrders(branchId, "pending");
  if (!data || data.length === 0) return null;
  return (
    <Card className="flex flex-col gap-3 border-primary/40 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-sm font-semibold text-foreground">
          {data.length} online order{data.length === 1 ? "" : "s"} waiting for
          you
        </p>
        <p className="text-xs text-muted-foreground">
          Accept or reject so the kitchen can start.
        </p>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => openEntity("Order", data[0].id)}
          className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
        >
          Review #{data[0].orderNumber}
        </button>
        <Link
          href="/orders"
          className="rounded-lg border border-border px-3 py-1.5 text-sm"
        >
          All orders
        </Link>
      </div>
    </Card>
  );
}
