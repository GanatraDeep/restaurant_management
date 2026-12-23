-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'AGGREGATOR';

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "aggCommission" DECIMAL(12,2),
ADD COLUMN     "aggCommissionTax" DECIMAL(12,2),
ADD COLUMN     "aggExpectedPayout" DECIMAL(12,2),
ADD COLUMN     "aggFee" DECIMAL(12,2),
ADD COLUMN     "aggTaxRetained" DECIMAL(12,2),
ADD COLUMN     "aggregatorAccountId" TEXT,
ADD COLUMN     "aggregatorRef" TEXT;

-- CreateTable
CREATE TABLE "aggregator_accounts" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "commissionPct" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "gstOnCommission" BOOLEAN NOT NULL DEFAULT true,
    "fixedFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "gstByAggregator" BOOLEAN NOT NULL DEFAULT true,
    "hideBillPrices" BOOLEAN NOT NULL DEFAULT false,
    "color" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "aggregator_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aggregator_item_prices" (
    "id" TEXT NOT NULL,
    "aggregatorAccountId" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "price" DECIMAL(12,2),
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "aggregator_item_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aggregator_adjustments" (
    "id" TEXT NOT NULL,
    "aggregatorAccountId" TEXT NOT NULL,
    "orderId" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "note" TEXT,
    "date" DATE NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "aggregator_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aggregator_payouts" (
    "id" TEXT NOT NULL,
    "aggregatorAccountId" TEXT NOT NULL,
    "fromDate" DATE NOT NULL,
    "toDate" DATE NOT NULL,
    "receivedOn" DATE NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "reference" TEXT,
    "note" TEXT,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "aggregator_payouts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "aggregator_accounts_branchId_name_key" ON "aggregator_accounts"("branchId", "name");

-- CreateIndex
CREATE INDEX "aggregator_item_prices_menuItemId_idx" ON "aggregator_item_prices"("menuItemId");

-- CreateIndex
CREATE UNIQUE INDEX "aggregator_item_prices_aggregatorAccountId_menuItemId_key" ON "aggregator_item_prices"("aggregatorAccountId", "menuItemId");

-- CreateIndex
CREATE INDEX "aggregator_adjustments_aggregatorAccountId_date_idx" ON "aggregator_adjustments"("aggregatorAccountId", "date");

-- CreateIndex
CREATE INDEX "aggregator_adjustments_orderId_idx" ON "aggregator_adjustments"("orderId");

-- CreateIndex
CREATE INDEX "aggregator_payouts_aggregatorAccountId_toDate_idx" ON "aggregator_payouts"("aggregatorAccountId", "toDate");

-- CreateIndex
CREATE INDEX "orders_aggregatorAccountId_idx" ON "orders"("aggregatorAccountId");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_aggregatorAccountId_fkey" FOREIGN KEY ("aggregatorAccountId") REFERENCES "aggregator_accounts"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aggregator_accounts" ADD CONSTRAINT "aggregator_accounts_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aggregator_item_prices" ADD CONSTRAINT "aggregator_item_prices_aggregatorAccountId_fkey" FOREIGN KEY ("aggregatorAccountId") REFERENCES "aggregator_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aggregator_item_prices" ADD CONSTRAINT "aggregator_item_prices_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aggregator_adjustments" ADD CONSTRAINT "aggregator_adjustments_aggregatorAccountId_fkey" FOREIGN KEY ("aggregatorAccountId") REFERENCES "aggregator_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aggregator_adjustments" ADD CONSTRAINT "aggregator_adjustments_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aggregator_payouts" ADD CONSTRAINT "aggregator_payouts_aggregatorAccountId_fkey" FOREIGN KEY ("aggregatorAccountId") REFERENCES "aggregator_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

