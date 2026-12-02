"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDeleteCategory, type MenuCategory } from "@/hooks/use-menu";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

/**
 * Deleting a category: an empty one just goes; one with items asks whether
 * to move them to another category or delete them too.
 */
export function DeleteCategoryDialog({
  branchId,
  category,
  categories,
  onClose,
  onDeleted,
}: {
  branchId: string | null;
  category: MenuCategory;
  categories: MenuCategory[];
  onClose: () => void;
  onDeleted: () => void;
}) {
  const count = category._count.items;
  const others = categories.filter((c) => c.id !== category.id);
  const [mode, setMode] = useState<"move" | "delete">(others.length ? "move" : "delete");
  const [moveTo, setMoveTo] = useState(others[0]?.id ?? "");
  const del = useDeleteCategory(branchId);

  const submit = () => {
    del.mutate(
      { id: category.id, ...(count ? (mode === "move" ? { moveTo } : { deleteItems: true }) : {}) },
      {
        onSuccess: () => {
          const target = others.find((c) => c.id === moveTo)?.name;
          toast.success(
            count && mode === "move" ? `"${category.name}" deleted — ${count} item${count === 1 ? "" : "s"} moved to ${target}` : `"${category.name}" deleted`,
          );
          onDeleted();
          onClose();
        },
        onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not delete the category"),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete &ldquo;{category.name}&rdquo;?</DialogTitle>
          <DialogDescription>
            {count
              ? `This category has ${count} item${count === 1 ? "" : "s"}. What should happen to ${count === 1 ? "it" : "them"}?`
              : "The category is empty. This cannot be undone."}
          </DialogDescription>
        </DialogHeader>

        {count > 0 && (
          <div className="flex flex-col gap-2">
            {others.length > 0 && (
              <label className={cn("flex cursor-pointer flex-col gap-2 rounded-lg border p-3", mode === "move" ? "border-primary bg-accent/40" : "border-border")}>
                <span className="flex items-center gap-2 text-sm font-medium">
                  <input type="radio" name="del-mode" checked={mode === "move"} onChange={() => setMode("move")} className="accent-[var(--primary)]" />
                  Move the items to another category
                </span>
                {mode === "move" && (
                  <div className="flex flex-col gap-1.5 pl-6">
                    <Label className="sr-only" htmlFor="move-to">Move to</Label>
                    <Select value={moveTo} onValueChange={(v) => setMoveTo(v ?? "")}>
                      <SelectTrigger id="move-to" className="w-full">
                        <SelectValue>{others.find((c) => c.id === moveTo)?.name ?? "Pick a category"}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {others.map((c) => (
                          <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </label>
            )}
            <label className={cn("flex cursor-pointer flex-col gap-1 rounded-lg border p-3", mode === "delete" ? "border-destructive bg-destructive/5" : "border-border")}>
              <span className="flex items-center gap-2 text-sm font-medium">
                <input type="radio" name="del-mode" checked={mode === "delete"} onChange={() => setMode("delete")} className="accent-[var(--destructive)]" />
                Delete the items too
              </span>
              <span className="pl-6 text-xs text-muted-foreground">
                Items that are already on past bills can&apos;t be deleted — move those instead, and turn them Off if you no longer sell them.
              </span>
            </label>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="destructive" disabled={del.isPending || (count > 0 && mode === "move" && !moveTo)} onClick={submit}>
            {del.isPending ? "Deleting…" : "Delete category"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
