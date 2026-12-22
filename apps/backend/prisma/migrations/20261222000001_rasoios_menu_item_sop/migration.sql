-- Rasoi OS: a POS menu item can be the Dish Library recipe it sells.
ALTER TABLE "menu_items" ADD COLUMN "sopId" TEXT;
CREATE INDEX "menu_items_sopId_idx" ON "menu_items"("sopId");
ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_sopId_fkey" FOREIGN KEY ("sopId") REFERENCES "sops"("id") ON DELETE SET NULL ON UPDATE CASCADE;
