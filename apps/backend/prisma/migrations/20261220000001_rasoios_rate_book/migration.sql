-- Rasoi OS costing: rate book (supplier per ingredient), rate history, sold per month.
ALTER TABLE "sops" ADD COLUMN "soldPerMonth" INTEGER;

CREATE TABLE "ingredient_rates" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "basis" TEXT NOT NULL,
    "rate" DECIMAL(12,2),
    "vendorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ingredient_rates_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ingredient_rate_changes" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "rate" DECIMAL(12,2) NOT NULL,
    "basis" TEXT NOT NULL,
    "vendorName" TEXT,
    "source" TEXT NOT NULL,
    "note" TEXT,
    "byName" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ingredient_rate_changes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ingredient_rates_restaurantId_nameKey_key" ON "ingredient_rates"("restaurantId", "nameKey");
CREATE INDEX "ingredient_rate_changes_restaurantId_nameKey_at_idx" ON "ingredient_rate_changes"("restaurantId", "nameKey", "at");

ALTER TABLE "ingredient_rates" ADD CONSTRAINT "ingredient_rates_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ingredient_rates" ADD CONSTRAINT "ingredient_rates_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ingredient_rate_changes" ADD CONSTRAINT "ingredient_rate_changes_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
