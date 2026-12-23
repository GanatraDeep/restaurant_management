"use client";

import { Bike, ChevronLeft, MonitorSmartphone, ShoppingBag, ShoppingCart, Store } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { StatusNote, useNoteToast } from "@/components/ui/status-note";
import { publishDisplay } from "@/lib/customer-display";
import { BranchNotice } from "@/components/layout/branch-notice";
import { CartPanel, type DeliveryDetails, type GuestDetails, type PosOrderType } from "@/components/pos/cart-panel";
import { cartLineKey, portionText, type CartLine, type Portion } from "@/components/pos/cart-line";
import { clearDraft, switchTableDraft, type Drafts } from "@/lib/pos-drafts";
import { CheckoutPanel } from "@/components/pos/checkout-panel";
import { EditBillDialog } from "@/components/orders/edit-bill-dialog";
import { AutoKotChip } from "@/components/pos/auto-kot-chip";
import { useAutoPrintStatus, useBillPrint, useKotAutoPrintSetting } from "@/hooks/use-kot-auto-print";
import { KitchenProgressWidget } from "@/components/pos/kitchen-progress-widget";
import { ModifierPickerDialog } from "@/components/pos/modifier-picker-dialog";
import { PosTablePicker } from "@/components/pos/pos-table-picker";
import { RunningOrders } from "@/components/pos/running-orders";
import { RemoveItemDialog } from "@/components/pos/remove-item-dialog";
import { OrderDetailDialog } from "@/components/orders/order-detail-dialog";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { CancelOrderDialog, useCanCancelOrders } from "@/components/orders/cancel-order-dialog";
import { ProductGrid } from "@/components/pos/product-grid";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useBranch } from "@/hooks/use-branch";
import { useCategories, useMenuItems, type MenuItem } from "@/hooks/use-menu";
import { estimateTakeawayCharge } from "@/lib/takeaway-estimate";
import {
  useAddOrderItems,
  useCreateOrder,
  useOpenOrdersForTable,
  useOpenOrdersWithoutTable,
  useAcceptOrder,
  useOrder,
  useUpdateOrderItem,
  useRemoveOrderItem,
  type CreatedOrder,
  type OpenOrder,
} from "@/hooks/use-orders";
import { useFloors, type RestaurantTable } from "@/hooks/use-tables";
import { api, ApiError } from "@/lib/api";
import { correctionMessage, openCorrectionKotPrint, openOrderTicketsPrint, type KitchenCorrection } from "@/lib/print";
import { formatCurrency } from "@/lib/format";
import { repeatSavedLine } from "@/lib/order-lines";
import { cn } from "@/lib/utils";
import { tokenOf } from "@/lib/token";
import { useBranchFeatures } from "@/hooks/use-settings";
import { appMenuItem, useFoodApps } from "@/hooks/use-food-apps";
import { useI18n } from "@/lib/i18n/context";

export default function PosPage() {
  return (
    <Suspense fallback={null}>
      <PosPageInner />
    </Suspense>
  );
}

function PosPageInner() {
  const { t } = useI18n();
  const { branchId, isLoading: branchLoading } = useBranch();
  const { note, clear: clearNote, toast } = useNoteToast();
  const floorsQuery = useFloors(branchId);
  const floors = floorsQuery.data;
  const tables = floors?.flatMap((f) => f.tables) ?? [];
  const searchParams = useSearchParams();
  const preselectedTableId = searchParams.get("tableId") ?? "";
  // /pos?orderId=…: straight to payment (from Orders → Take payment).
  const preselectedOrderId = searchParams.get("orderId") ?? "";

  const [lines, setLines] = useState<CartLine[]>([]);
  const [orderType, setOrderType] = useState<PosOrderType>("DINE_IN");
  const [delivery, setDelivery] = useState<DeliveryDetails>({ address: "", pincode: "", phone: "" });
  // Takeaway / delivery: the guest's number and name, taken with the order.
  const [guest, setGuest] = useState<GuestDetails>({ phone: "", name: "" });
  const [scheduledFor, setScheduledFor] = useState("");
  // A food-app order (Zomato, Swiggy... punched in by hand): the app and its order id.
  const [appId, setAppIdRaw] = useState<string | null>(null);
  const [appRef, setAppRef] = useState("");
  const [tableId, setTableIdRaw] = useState(preselectedTableId);
  // Unsent cart per table, so switching tables never moves or loses items.
  const [drafts, setDrafts] = useState<Drafts<CartLine>>({});
  const setTableId = (next: string) => {
    if (next === tableId) return;
    setHeldOrderId(null);
    const r = switchTableDraft(drafts, tableId, next, lines);
    setDrafts(r.drafts);
    setLines(r.lines);
    setSelectedBillId(null);
    setTableIdRaw(next);
  };
  const [selectedBillId, setSelectedBillId] = useState<string | null>(null);
  const [pickerItem, setPickerItem] = useState<MenuItem | null>(null);
  const [activeOrder, setActiveOrder] = useState<CreatedOrder | null>(null);
  const [activeCustomer, setActiveCustomer] = useState<OpenOrder["customer"]>(null);
  // /pos?tableId=... can change while this page stays mounted.
  const [seenPreselected, setSeenPreselected] = useState(preselectedTableId);
  if (preselectedTableId !== seenPreselected) {
    setSeenPreselected(preselectedTableId);
    if (preselectedTableId && !activeOrder) setTableId(preselectedTableId);
  }
  // Phones show the menu full-screen and the cart/checkout as an overlay; from
  // lg up both sit side by side and this flag is ignored.
  const [cartOpen, setCartOpen] = useState(false);

  // Mirror the cart to the customer-facing display (/customer-display).
  useEffect(() => {
    if (activeOrder) return;
    publishDisplay(
      lines.length === 0
        ? { kind: "idle" }
        : {
            kind: "cart",
            lines: lines.map((l) => ({
              name: l.modifierLabel ? `${l.name} (${l.modifierLabel})` : l.name,
              quantity: l.quantity,
              total: l.unitPrice * l.quantity,
            })),
            subtotal: lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0),
          },
    );
  }, [lines, activeOrder]);

  const createOrder = useCreateOrder(branchId);
  const addOrderItems = useAddOrderItems(branchId);
  const openBillsQuery = useOpenOrdersForTable(
    branchId,
    orderType === "DINE_IN" ? tableId || null : null,
  );
  const existingOrders = openBillsQuery.data;
  // A table can carry several open bills; the user picks which one gets the
  // new items (default: the newest). Until the table's bills are loaded we do
  // not know whether this is a new bill or a new round, so submitting waits.
  const checkingTable =
    orderType === "DINE_IN" && !!tableId && (openBillsQuery.isPending || openBillsQuery.isFetching);
  // A running takeaway / delivery order opened from the POS: its items show in
  // the cart like a table's, new items go on as the next round.
  const [heldOrderId, setHeldOrderId] = useState<string | null>(null);
  const heldQuery = useOrder(branchId, orderType !== "DINE_IN" ? heldOrderId : null);
  const heldOrder =
    heldQuery.data && heldQuery.data.status === "OPEN" ? (heldQuery.data as unknown as OpenOrder) : undefined;
  const existingOrder =
    orderType === "DINE_IN"
      ? (existingOrders?.find((o) => o.id === selectedBillId) ?? existingOrders?.[0])
      : heldOrder;
  const [editBillOpen, setEditBillOpen] = useState(false);
  // The saved order being cancelled from the POS (open bill or a running card).
  const [cancelTarget, setCancelTarget] = useState<{ id: string; orderNumber: string } | null>(null);
  const canCancel = useCanCancelOrders();
  const { data: me } = useCurrentUser();
  const canEditBill = hasPermission(me?.user, "orders.edit");
  const canAccept = hasPermission(me?.user, "orders.accept");
  const acceptOrder = useAcceptOrder(branchId);
  // A pending online order opened for a look before accepting / rejecting.
  const [viewOrderId, setViewOrderId] = useState<string | null>(null);
  // A saved line being taken off the open bill (guest changed their mind).
  const [removeItem, setRemoveItem] = useState<{ id: string; nameSnapshot: string; quantity: number } | null>(null);

  const addLine = (
    menuItemId: string,
    name: string,
    unitPrice: number,
    modifierIds: string[],
    modifierLabel: string,
    portion?: Portion,
    toKitchen = true,
    counterSlip = true,
    note?: string,
  ) => {
    const key = cartLineKey(menuItemId, modifierIds, portion);
    setLines((prev) => {
      const existing = prev.find((l) => l.key === key);
      if (existing) {
        return prev.map((l) => (l.key === key ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [
        ...prev,
        { key, menuItemId, name, unitPrice, quantity: 1, modifierIds, modifierLabel, portion, toKitchen, counterSlip, ...(note ? { note } : {}) },
      ];
    });
  };

  // "+" on a saved line: one more of exactly that line, as a new round, so
  // the kitchen gets a ticket for just the extra one when it's saved.
  const repeatSaved = (item: NonNullable<OpenOrder["items"]>[number]) => {
    const found = menuItems?.find((m) => m.id === item.menuItemId);
    const menu = found ? (appMenuItem(found, app) ?? undefined) : undefined;
    const line = repeatSavedLine(item, menu);
    if (line && menu) {
      addLine(
        line.menuItemId,
        line.name,
        line.unitPrice,
        line.modifierIds,
        line.modifierLabel,
        line.portion,
        menu.sendToKitchen !== false,
        menu.counterSlip !== false,
        line.note,
      );
    } else if (menu) {
      // Couldn't tell which option it was: let staff pick it again.
      setPickerItem(menu);
    } else {
      toast.error(`${item.nameSnapshot} is not on the menu any more`);
    }
  };

  // "−" on a saved line: one fewer on that round; the last one goes through
  // the remove dialog (with a reason), as the bin does.
  const updateOrderItem = useUpdateOrderItem(branchId);
  const removeOrderItem = useRemoveOrderItem(branchId);
  const lessSaved = (item: NonNullable<OpenOrder["items"]>[number]) => {
    if (!existingOrder) return;
    // − is just a quantity change: it never asks for a reason (only the bin does). The button is
    // disabled when one is left, so a round of 1 here means other rounds of the dish remain.
    const done = {
      onSuccess: (res: { kitchenCorrection?: KitchenCorrection | null }) => {
          const c = res.kitchenCorrection;
          if (c && branchId) {
            // The kitchen's paper KOT is now wrong: offer a correction slip, never print it unasked.
            toast.info(correctionMessage(c), {
              action: { label: "Print correction KOT", onClick: () => void openCorrectionKotPrint(existingOrder.id, branchId, c) },
            });
          } else {
            toast.success(`One less ${item.nameSnapshot}`);
          }
      },
      onError: (err: unknown) => toast.error(err instanceof ApiError ? err.message : "Could not change the quantity"),
    };
    if (item.quantity <= 1) {
      removeOrderItem.mutate({ orderId: existingOrder.id, itemId: item.id }, done);
    } else {
      updateOrderItem.mutate({ orderId: existingOrder.id, itemId: item.id, quantity: item.quantity - 1 }, done);
    }
  };

  const handleSelect = (menuItem: MenuItem) => {
    const item = appMenuItem(menuItem, app);
    if (!item) {
      toast.error(`${menuItem.name} is switched off on ${app?.name}`);
      return;
    }
    if (item.modifierGroups.length > 0 || item.halfPrice != null || item.variants?.length > 0) {
      setPickerItem(item);
      return;
    }
    addLine(item.id, item.name, Number(item.price), [], "", undefined, item.sendToKitchen !== false, item.counterSlip !== false);
  };

  const handleModifierConfirm = (modifierIds: string[], modifierLabel: string, portion?: Portion) => {
    if (!pickerItem) return;
    const modifierTotal = modifierIds.reduce((sum, id) => {
      const mod = pickerItem.modifierGroups
        .flatMap((g) => g.modifierGroup.modifiers)
        .find((m) => m.id === id);
      return sum + (mod ? Number(mod.priceAdjustment) : 0);
    }, 0);
    const base =
      portion?.customPrice ??
      (portion?.kind === "HALF" ? Number(pickerItem.halfPrice) : Number(pickerItem.price));
    addLine(
      pickerItem.id,
      portion ? `${pickerItem.name} (${portionText(portion)})` : pickerItem.name,
      base + modifierTotal,
      modifierIds,
      modifierLabel,
      portion,
      pickerItem.sendToKitchen !== false,
      pickerItem.counterSlip !== false,
    );
  };

  const updateQuantity = (key: string, delta: number) => {
    setLines((prev) =>
      prev
        .map((l) => (l.key === key ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0),
    );
  };

  const removeLine = (key: string) => setLines((prev) => prev.filter((l) => l.key !== key));
  const setLineNote = (key: string, note: string) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, note } : l)));

  const [submittingPrint, setSubmittingPrint] = useState(false);
  const { data: features } = useBranchFeatures(branchId);
  const foodAppsQuery = useFoodApps(branchId);
  const activeApps = (foodAppsQuery.data ?? []).filter((a) => a.isActive);
  const app = (foodAppsQuery.data ?? []).find((a) => a.id === appId) ?? null;
  // The menu as sold on the app (its prices; items switched off there hidden).
  const appView = (item: MenuItem) => appMenuItem(item, app);
  const setAppId = (next: string | null) => {
    if (next === appId) return;
    // App prices differ from the counter's: unsent items are taken out
    // rather than kept at the wrong price.
    if (lines.length > 0 && !existingOrder) {
      setLines([]);
      toast.info("Cart cleared: prices differ on the food app");
    }
    if (next) setOrderType("TAKEAWAY");
    setAppRef("");
    setAppIdRaw(next);
  };
  // Takeaway (packing) charge for the cart: items already on the bill + the new round.
  const { data: menuItems } = useMenuItems(branchId);
  const { data: menuCategories } = useCategories(branchId);
  const takeawayCharge = app ? 0 : estimateTakeawayCharge({
    orderType,
    onDelivery: !!features?.takeawayChargeOnDelivery,
    perOrder: features?.takeawayChargePerOrder ?? 0,
    units: [
      ...(existingOrder?.items ?? [])
        .filter((i) => i.status !== "CANCELLED")
        .map((i) => ({ menuItemId: (i as { menuItemId?: string }).menuItemId ?? "", quantity: i.quantity })),
      ...lines.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity })),
    ],
    items: new Map((menuItems ?? []).map((m) => [m.id, m])),
    categoryCharge: new Map(
      (menuCategories ?? []).map((c) => [c.id, c.takeawayCharge == null ? null : Number(c.takeawayCharge)]),
    ),
  });
  const tokenText = (o: { orderNumber: string }) => {
    const t = features?.tokenEnabled ? tokenOf(o.orderNumber) : null;
    return t ? ` · Token ${t}` : "";
  };
  // When a device has auto-print on (the PC with the KOT printer), every new
  // ticket prints there by itself, so saving here doesn't print as well: a
  // phone printing would mark the ticket printed (the PC would skip it), and
  // on the PC itself it would race its own auto-print into a double KOT.
  const { enabled: autoPrintHere } = useKotAutoPrintSetting(branchId);
  const { data: printerStatus } = useAutoPrintStatus(branchId);
  const printBill = useBillPrint(branchId);
  const printerPcOnline = !autoPrintHere && !!printerStatus?.printerOnline;
  const autoKot = autoPrintHere || printerPcOnline;
  const handleSubmit = (print: boolean) => {
    if (checkingTable) return;
    setSubmittingPrint(print);
    const sentTableId = tableId;
    const kitchenItems = lines.some((l) => l.toKitchen !== false);
    const counterItems = lines.some((l) => l.toKitchen === false && l.counterSlip !== false);
    // After saving: print this round's KOT here if asked, then a dine-in
    // table goes back to the table grid; takeaway / delivery go on to payment.
    const afterSave = (order: CreatedOrder, verb: string) => {
      setDrafts((d) => clearDraft(d, sentTableId));
      if (print && branchId && !autoKot) {
        // Kitchen items → KOT on the kitchen printer; counter items (water,
        // soft drinks) → a counter slip on the counter printer.
        void openOrderTicketsPrint(order.id, branchId, { onlyNew: true, kitchen: kitchenItems, counter: counterItems });
      }
      const sentToPc = printerPcOnline && (kitchenItems || counterItems) ? " · KOT printing on the counter PC" : "";
      if (orderType === "DINE_IN") {
        const t = tables.find((x) => x.id === sentTableId);
        toast.success(`${verb} #${order.orderNumber}${t ? ` · ${t.name ?? `T${t.number}`}` : ""}${tokenText(order)}${sentToPc}`);
        goToTables(true);
        return;
      }
      toast.success(`${verb} #${order.orderNumber}${tokenText(order)}${sentToPc}`);
      // Sent: the cart is empty again (it would otherwise go out twice).
      setLines([]);
      setActiveCustomer(order.customer ?? null);
      setGuest({ phone: "", name: "" });
      setAppRef("");
      setActiveOrder(order);
      setCartOpen(true);
    };
    const items = lines.map((l) => ({
      menuItemId: l.menuItemId,
      quantity: l.quantity,
      modifierIds: l.modifierIds,
      ...(l.note?.trim() ? { kitchenNote: l.note.trim() } : {}),
      ...(l.portion?.kind === "VARIANT"
        ? { variant: l.portion.customLabel, customPrice: l.portion.customPrice }
        : l.portion
        ? {
            portion: l.portion.kind,
            customPrice: l.portion.customPrice,
            ...(l.portion.kind === "CUSTOM" ? { customLabel: l.portion.customLabel } : {}),
          }
        : {}),
    }));

    if (existingOrder) {
      addOrderItems.mutate(
        { orderId: existingOrder.id, dto: { items } },
        {
          onSuccess: (order) => afterSave(order, "Added to order"),
          onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not add items"),
        },
      );
      return;
    }

    if (app) {
      createOrder.mutate(
        {
          type: "TAKEAWAY",
          aggregatorAccountId: app.id,
          ...(appRef.trim() ? { aggregatorRef: appRef.trim() } : {}),
          items,
        },
        {
          onSuccess: (order) => afterSave(order, `${app.name} order`),
          onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not create order"),
        },
      );
      return;
    }

    createOrder.mutate(
      {
        type: orderType,
        tableId: orderType === "DINE_IN" ? tableId : undefined,
        ...(orderType === "DELIVERY" ? { delivery: { ...delivery, phone: guest.phone.trim() } } : {}),
        ...(orderType !== "DINE_IN" && guest.phone.replace(/\D/g, "").length >= 6
          ? {
              customer: {
                phone: guest.phone.trim(),
                ...(guest.name.trim() ? { name: guest.name.trim() } : {}),
                ...(orderType === "DELIVERY" && delivery.address.trim() ? { address: delivery.address.trim() } : {}),
              },
            }
          : {}),
        ...(orderType !== "DINE_IN" && guest.name.trim() ? { guestName: guest.name.trim() } : {}),
        ...(orderType !== "DINE_IN" && scheduledFor
          ? { scheduledFor: new Date(scheduledFor).toISOString() }
          : {}),
        items,
      },
      {
        onSuccess: (order) => afterSave(order, "Saved order"),
        onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not create order"),
      },
    );
  };

  const viewExistingOrder = () => {
    if (existingOrder) {
      setActiveCustomer(existingOrder.customer);
      setActiveOrder(existingOrder);
      setCartOpen(true);
    }
  };

  const resetForNewOrder = () => {
    setHeldOrderId(null);
    setActiveOrder(null);
    setCartOpen(false);
    // The sent cart is gone; other tables' unsent drafts stay.
    setLines([]);
    setSelectedBillId(null);
    setTableIdRaw("");
    setActiveCustomer(null);
    setDelivery({ address: "", pincode: "", phone: "" });
    setGuest({ phone: "", name: "" });
    setScheduledFor("");
    setAppIdRaw(null);
    setAppRef("");
  };

  // Back to the table grid. `sent`: the cart was just saved, so drop it
  // instead of keeping it as this table's draft.
  const goToTables = (sent = false) => {
    setHeldOrderId(null);
    setActiveOrder(null);
    setActiveCustomer(null);
    setCartOpen(false);
    setSelectedBillId(null);
    if (sent) {
      setLines([]);
      setTableIdRaw("");
    } else {
      setTableId("");
    }
    if (orderType !== "DINE_IN") setOrderType("DINE_IN");
    setAppIdRaw(null);
    setAppRef("");
  };

  const handleTablePick = (table: RestaurantTable) => setTableId(table.id);

  // Payment screen's Back: to the order (items, add more, print bill), not
  // all the way out.
  const backFromPayment = () => {
    const o = activeOrder;
    setActiveOrder(null);
    if (o && orderType !== "DINE_IN") setHeldOrderId(o.id);
  };

  // A running takeaway / delivery order, opened like a table.
  const openHeld = (order: OpenOrder) => {
    if (order.type === "TAKEAWAY" || order.type === "DELIVERY") setOrderType(order.type);
    setAppIdRaw(order.aggregatorAccountId ?? null);
    setLines([]);
    setActiveOrder(null);
    setHeldOrderId(order.id);
    setCartOpen(true);
  };

  const runningQuery = useOpenOrdersWithoutTable(branchId);
  const openForPayment = (order: OpenOrder) => {
    if (order.type === "TAKEAWAY" || order.type === "DELIVERY") setOrderType(order.type);
    setAppIdRaw(order.aggregatorAccountId ?? null);
    setActiveCustomer(order.customer);
    setActiveOrder(order);
    setCartOpen(true);
  };
  // Opened once per link, not on every re-render.
  const seenOrderId = useRef("");
  useEffect(() => {
    if (!preselectedOrderId || preselectedOrderId === seenOrderId.current || !branchId) return;
    seenOrderId.current = preselectedOrderId;
    api
      .get<OpenOrder>(`/orders/${preselectedOrderId}?branchId=${branchId}`)
      .then((o) => {
        if (o.status !== "OPEN") {
          toast.error(`Order #${o.orderNumber} is already ${o.status.toLowerCase()}`);
          return;
        }
        if (o.tableId) setTableIdRaw(o.tableId);
        openForPayment(o);
      })
      .catch((err) => toast.error(err instanceof ApiError ? err.message : "Could not open the order"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedOrderId, branchId]);

  // Shortcuts from the table grid: act on the table's open bill directly.
  const tableShortcut = async (table: RestaurantTable, action: "kot" | "bill") => {
    if (!branchId) return;
    try {
      const [order] = await api.get<OpenOrder[]>(`/orders?branchId=${branchId}&tableId=${table.id}`);
      if (!order) {
        toast.error("No open order on this table");
        return;
      }
      if (action === "kot") {
        void openOrderTicketsPrint(order.id, branchId);
        return;
      }
      // Bill: the table's order — items, Print bill, Settle & pay.
      setTableId(table.id);
      setCartOpen(true);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not load the table's order");
    }
  };

  // Click-to-order: for a fresh dine-in ticket, land on a visual table grid
  // first — the rest of the flow (menu, cart, bill-or-add-more) is
  // unchanged once a table's picked. Takeaway orders and orders already
  // mid-flow (tableId set, or viewing/paying an order) skip straight past
  // it, same as arriving here from the Tables page's own "New order" link
  // (?tableId=... pre-fills this and never shows the picker).
  const showTablePicker = orderType === "DINE_IN" && !tableId && !activeOrder;

  return (
    <div
      className={cn(
        "flex flex-col gap-4 lg:h-[calc(100dvh-8rem)]",
        // Phones: the table grid scrolls with the page; the menu + cart keep a fixed frame.
        !showTablePicker && "h-[calc(100dvh-10rem)]",
      )}
    >
      <StatusNote note={note} onClear={clearNote} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <KitchenProgressWidget branchId={branchId} />
        </div>
        <AutoKotChip branchId={branchId} />
        <a
          href="/customer-display"
          target="_blank"
          rel="noreferrer"
          className="hidden shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium sm:inline-flex text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          title="Opens the customer-facing screen in a new window — drag it to the second monitor"
        >
          <MonitorSmartphone className="h-3.5 w-3.5" />
          Customer display
        </a>
      </div>

      <BranchNotice />
      <OrderDetailDialog
        branchId={branchId}
        orderId={viewOrderId}
        open={!!viewOrderId}
        onOpenChange={(o) => !o && setViewOrderId(null)}
      />
      {existingOrder && (
        <RemoveItemDialog
          branchId={branchId}
          orderId={existingOrder.id}
          item={removeItem}
          onlyItem={(existingOrder.items ?? []).filter((i) => i.status !== "CANCELLED").length <= 1}
          onOpenChange={(o) => !o && setRemoveItem(null)}
        />
      )}
      {cancelTarget && (
        <CancelOrderDialog
          branchId={branchId}
          orderId={cancelTarget.id}
          orderNumber={cancelTarget.orderNumber}
          open
          onOpenChange={(o) => !o && setCancelTarget(null)}
          onCancelled={() => {
            toast.success(`Order #${cancelTarget.orderNumber} cancelled`);
            if (existingOrder?.id === cancelTarget.id) {
              if (orderType === "DINE_IN") goToTables(true);
              else resetForNewOrder();
            }
            setCancelTarget(null);
          }}
        />
      )}

      {showTablePicker ? (
        <Card className="flex flex-col gap-3 p-5 max-lg:overflow-visible max-lg:rounded-none max-lg:border-0 max-lg:bg-transparent max-lg:p-0 max-lg:shadow-none max-lg:ring-0 lg:flex-1 lg:overflow-hidden">
          {/* Orders without a table start here too. */}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <Button type="button" variant="outline" className="h-11 gap-1.5 sm:h-10" onClick={() => setOrderType("TAKEAWAY")}>
              <ShoppingBag className="h-4 w-4" /> {t("pos.takeawayOrder")}
            </Button>
            <Button type="button" variant="outline" className="h-11 gap-1.5 sm:h-10" onClick={() => setOrderType("DELIVERY")}>
              <Bike className="h-4 w-4" /> {t("pos.deliveryOrder")}
            </Button>
            {activeApps.map((a) => (
              <Button
                key={a.id}
                type="button"
                variant="outline"
                className="h-11 gap-1.5 sm:h-10"
                onClick={() => setAppId(a.id)}
                title="Manual entry: punch the order exactly as received on the app"
              >
                <Store className="h-4 w-4" style={a.color ? { color: a.color } : undefined} /> {a.name}
              </Button>
            ))}
          </div>
          <RunningOrders
            orders={runningQuery.data ?? []}
            showToken={!!features?.tokenEnabled}
            onPrintBill={(o) => void printBill(o.id)}
            onPay={openForPayment}
            onOpen={openHeld}
            onCancel={canCancel ? (o) => setCancelTarget({ id: o.id, orderNumber: o.orderNumber }) : undefined}
            onView={(o) => setViewOrderId(o.id)}
            accepting={acceptOrder.isPending ? acceptOrder.variables : null}
            onAccept={
              canAccept
                ? (o) =>
                    acceptOrder.mutate(o.id, {
                      onSuccess: () => toast.success(`Order #${o.orderNumber} accepted — sent to the kitchen`),
                      onError: (err) => toast.error(err instanceof Error ? err.message : "Could not accept the order"),
                    })
                : undefined
            }
          />
          <div className="lg:min-h-0 lg:flex-1">
          <PosTablePicker
            floors={floors ?? []}
            onSelect={handleTablePick}
            onPrintKot={(t) => void tableShortcut(t, "kot")}
            onViewBill={(t) => void tableShortcut(t, "bill")}
            isLoading={floorsQuery.isLoading || branchLoading}
            error={floorsQuery.isError ? floorsQuery.error : null}
            onRetry={() => void floorsQuery.refetch()}
            retrying={floorsQuery.isFetching}
          />
          </div>
        </Card>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-6 overflow-hidden lg:grid-cols-[1fr_320px] xl:grid-cols-[1fr_360px]">
          <Card className="min-h-0 overflow-hidden p-3 sm:p-5">
            <ProductGrid
              branchId={branchId}
              onSelect={handleSelect}
              itemView={app ? appView : undefined}
              quantityOf={(id) => lines.filter((l) => l.menuItemId === id).reduce((n, l) => n + l.quantity, 0)}
            />
          </Card>

          <Card
            className={cn(
              "min-h-0 overflow-hidden p-5",
              cartOpen
                ? "max-lg:fixed max-lg:inset-0 max-lg:z-40 max-lg:rounded-none max-lg:p-4 max-lg:pt-[max(1rem,env(safe-area-inset-top))] max-lg:pb-[max(1rem,env(safe-area-inset-bottom))]"
                : "max-lg:hidden",
            )}
          >
            <button
              type="button"
              onClick={() => setCartOpen(false)}
              className="mb-3 -ml-1 flex items-center gap-1 text-sm font-medium text-muted-foreground lg:hidden"
            >
              <ChevronLeft className="h-4 w-4" />
              {t("pos.backToMenu")}
            </button>
            {/* flex-1, not h-full: the "Back to menu" row above must not push
                the bottom buttons out of the (clipped) card. */}
            <div className="flex min-h-0 flex-1 flex-col">
            {activeOrder ? (
              <CheckoutPanel
                order={activeOrder}
                branchId={branchId}
                initialCustomer={activeCustomer}
                onDone={resetForNewOrder}
                onBack={backFromPayment}
              />
            ) : (
              <CartPanel
                lines={lines}
                takeawayCharge={takeawayCharge}
                orderType={orderType}
                onOrderTypeChange={(t) => {
                  setHeldOrderId(null);
                  setAppId(null);
                  setOrderType(t);
                }}
                apps={activeApps}
                app={app}
                onAppChange={(id) => {
                  setHeldOrderId(null);
                  setAppId(id);
                }}
                appRef={appRef}
                onAppRefChange={setAppRef}
                tables={tables}
                tableId={tableId}
                onTableChange={setTableId}
                onIncrement={(key) => updateQuantity(key, 1)}
                onDecrement={(key) => updateQuantity(key, -1)}
                onRemove={removeLine}
                onNoteChange={setLineNote}
                branchId={branchId}
                guest={guest}
                onGuestChange={setGuest}
                onSubmit={handleSubmit}
                isSubmitting={createOrder.isPending || addOrderItems.isPending}
                submittingPrint={submittingPrint}
                onBackToTables={() => goToTables()}
                existingOrder={existingOrder}
                onPayExisting={viewExistingOrder}
                onPrintKot={() => existingOrder && branchId && void openOrderTicketsPrint(existingOrder.id, branchId)}
                onPrintBill={() => existingOrder && void printBill(existingOrder.id)}
                openBills={existingOrders?.map((o) => ({ id: o.id, orderNumber: o.orderNumber }))}
                selectedBillId={existingOrder?.id ?? null}
                onSelectBill={setSelectedBillId}
                checkingTable={checkingTable}
                delivery={delivery}
                onDeliveryChange={setDelivery}
                scheduledFor={scheduledFor}
                onScheduledForChange={setScheduledFor}
                onEditBill={existingOrder ? () => setEditBillOpen(true) : undefined}
                onRemoveItem={existingOrder && canEditBill && !(existingOrder.payments?.length) ? setRemoveItem : undefined}
                onLessItem={existingOrder && canEditBill && !(existingOrder.payments?.length) ? lessSaved : undefined}
                onRepeatItem={existingOrder ? repeatSaved : undefined}
                onCancelOrder={
                  existingOrder && canCancel && !(existingOrder.payments?.length)
                    ? () => setCancelTarget({ id: existingOrder.id, orderNumber: existingOrder.orderNumber })
                    : undefined
                }
              />
            )}
            </div>
            {existingOrder && (
              <EditBillDialog
                branchId={branchId}
                orderId={existingOrder.id}
                open={editBillOpen}
                onOpenChange={setEditBillOpen}
              />
            )}
          </Card>
        </div>
      )}

      {!showTablePicker && !cartOpen && (lines.length > 0 || activeOrder || existingOrder) && (
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 flex h-14 items-center justify-between rounded-2xl bg-primary px-4 text-primary-foreground shadow-lg active:scale-[0.98] lg:hidden"
          style={{ backgroundImage: "var(--gradient-primary)" }}
        >
          <span className="flex items-center gap-2 text-sm font-semibold">
            <ShoppingCart className="h-5 w-5" />
            {activeOrder
              ? `Order #${activeOrder.orderNumber} — pay`
              : lines.length > 0
                ? t("pos.viewCart", { count: lines.reduce((n, l) => n + l.quantity, 0) })
                : `Open bill #${existingOrder?.orderNumber} — view`}
          </span>
          {!activeOrder && lines.length > 0 && (
            <span className="text-sm font-semibold tabular-nums">
              {formatCurrency(lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0))}
            </span>
          )}
        </button>
      )}

      <ModifierPickerDialog
        item={pickerItem}
        open={!!pickerItem}
        onOpenChange={(open) => !open && setPickerItem(null)}
        onConfirm={handleModifierConfirm}
        allowCustom
      />
    </div>
  );
}
