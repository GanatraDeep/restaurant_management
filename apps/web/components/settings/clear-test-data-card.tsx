"use client";

import { T } from "@/lib/i18n/context";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eraser, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api, ApiError } from "@/lib/api";

interface Counts {
  orders: number;
  customers: number;
  items: number;
  categories: number;
  addOns: number;
  reservations: number;
  blocked: string | null;
}

const n = (v: number, one: string, many = `${one}s`) => `${v} ${v === 1 ? one : many}`;

/**
 * Owner only: wipe the bills made while testing (and optionally the test
 * customers and menu) so the branch starts clean with the client's real data.
 */
export function ClearTestDataCard({ branchId, branchName }: { branchId: string | null; branchName: string }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [customers, setCustomers] = useState(true);
  const [menu, setMenu] = useState(true);
  const [confirm, setConfirm] = useState("");
  const counts = useQuery({
    queryKey: ["settings", "test-data", branchId],
    queryFn: () => api.get<Counts>(`/settings/test-data?branchId=${encodeURIComponent(branchId ?? "")}`),
    enabled: !!branchId && open,
  });
  const clear = useMutation({
    mutationFn: () =>
      api.post<{ removed: Record<string, number> }>(`/settings/test-data/clear?branchId=${encodeURIComponent(branchId ?? "")}`, {
        customers,
        menu,
        confirm,
      }),
    onSuccess: () => {
      // Everything on screen may have changed: bills, tables, menu, customers.
      void qc.invalidateQueries();
      toast.success(`${branchName} is clear. Import the real menu and data now.`);
      setOpen(false);
      setConfirm("");
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not clear the data"),
  });
  const c = counts.data;
  const matches = confirm.trim().replace(/\s+/g, " ").toLowerCase() === branchName.trim().replace(/\s+/g, " ").toLowerCase();

  return (
    <Card className="flex flex-col gap-4 border-destructive/30 p-6">
      <div>
        <h2 className="flex items-center gap-2 text-[18px] font-medium text-foreground">
          <Eraser className="h-5 w-5 text-destructive" />{" "}<T s={"Clear test data"} />
        </h2>
        <p className="text-sm text-muted-foreground">
          <T s={"Done testing? Remove the test bills from"} />{" "}<b>{branchName}</b>{" "}<T s={"before going live, and optionally the test customers and menu, then import the real data. Staff, tables, kitchen stations, printers, settings, stock and the Dish Library are kept. Only the owner sees this."} />
        </p>
      </div>
      <div>
        <Button variant="outline" className="gap-1.5 border-destructive/40 text-destructive hover:bg-destructive/5" onClick={() => setOpen(true)}>
          <Eraser className="h-4 w-4" />{" "}<T s={"Clear test data…"} />
        </Button>
      </div>

      <Dialog open={open} onOpenChange={(o) => !clear.isPending && setOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle><T s={"Clear test data from"} />{" "}{branchName}?</DialogTitle>
            <DialogDescription><T s={"This can't be undone. Take a backup first if you're not sure."} /></DialogDescription>
          </DialogHeader>
          {!c ? (
            <p className="text-sm text-muted-foreground">{counts.isError ? "Could not load the counts." : "Counting…"}</p>
          ) : c.blocked ? (
            <p className="flex gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"><TriangleAlert className="h-4 w-4 shrink-0" /> {c.blocked}</p>
          ) : (
            <div className="flex flex-col gap-3 text-sm">
              <div className="rounded-lg border border-border p-3">
                <p className="font-medium"><T s={"Always removed"} /></p>
                <p className="text-muted-foreground">
                  {n(c.orders, "bill")}{" "}<T s={"with their items, KOTs and payments;"} />{" "}{n(c.reservations, "reservation")}<T s={"; table calls and cash closings. Order numbers start again from 0001. Reports start empty."} />
                </p>
              </div>
              <label className="flex cursor-pointer gap-2.5 rounded-lg border border-border p-3">
                <Checkbox checked={customers} onCheckedChange={(v) => setCustomers(!!v)} className="mt-0.5" />
                <span>
                  <span className="font-medium"><T s={"Customers too ("} />{c.customers})</span>
                  <span className="block text-muted-foreground">
                    {customers ? "Customers, their points and gift cards are deleted." : "Customers are kept, with visits, spend and points set back to 0."}
                  </span>
                </span>
              </label>
              <label className="flex cursor-pointer gap-2.5 rounded-lg border border-border p-3">
                <Checkbox checked={menu} onCheckedChange={(v) => setMenu(!!v)} className="mt-0.5" />
                <span>
                  <span className="font-medium"><T s={"Menu too ("} />{n(c.items, "item")}, {n(c.categories, "category", "categories")}, {n(c.addOns, "add-on group")})</span>
                  <span className="block text-muted-foreground"><T s={"So the real menu can be imported fresh. Kitchen stations stay."} /></span>
                </span>
              </label>
              <label className="flex flex-col gap-1.5">
                <span><T s={"Type"} />{" "}<b>{branchName}</b>{" "}<T s={"to confirm"} /></span>
                <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={branchName} autoComplete="off" />
              </label>
              <div className="flex justify-end gap-2">
                <Button variant="outline" disabled={clear.isPending} onClick={() => setOpen(false)}><T s={"Cancel"} /></Button>
                <Button variant="destructive" disabled={!matches || clear.isPending} onClick={() => clear.mutate()}>
                  {clear.isPending ? "Clearing…" : "Clear test data"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
