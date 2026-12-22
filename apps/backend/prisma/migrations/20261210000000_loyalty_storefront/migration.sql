-- AlterTable
ALTER TABLE "branches" ADD COLUMN     "storefrontDelivery" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "storefrontListed" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "storefrontPaused" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "storefrontPayMode" TEXT NOT NULL DEFAULT 'BOTH',
ADD COLUMN     "storefrontTakeaway" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "customers" ADD COLUMN     "addresses" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "lastVisitAt" TIMESTAMP(3),
ADD COLUMN     "lifetimeSpend" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "referralCode" TEXT,
ADD COLUMN     "referredById" TEXT,
ADD COLUMN     "visitCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "fromStorefront" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "loyaltyPointsEarned" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "loyaltyPointsRequested" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "loyaltyRewardId" TEXT;

-- AlterTable
ALTER TABLE "platform_settings" ADD COLUMN     "storefrontMode" TEXT NOT NULL DEFAULT 'FREE',
ADD COLUMN     "storefrontPriceMinor" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "restaurants" ADD COLUMN     "storefrontBlocked" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "storefrontGranted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "storefrontPaidAt" TIMESTAMP(3),
ADD COLUMN     "storefrontPaidUntil" TIMESTAMP(3),
ADD COLUMN     "storefrontSlug" TEXT;

-- CreateTable
CREATE TABLE "loyalty_programs" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "name" TEXT NOT NULL DEFAULT 'Rewards',
    "mode" TEXT NOT NULL DEFAULT 'POINTS',
    "earnPerCurrency" INTEGER NOT NULL DEFAULT 100,
    "pointValue" DECIMAL(8,2) NOT NULL DEFAULT 1,
    "cashbackPercent" DECIMAL(5,2) NOT NULL DEFAULT 5,
    "minBillToEarn" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "earnOn" TEXT[] DEFAULT ARRAY['DINE_IN', 'TAKEAWAY', 'DELIVERY', 'QR_ORDER', 'KIOSK', 'PHONE', 'STOREFRONT']::TEXT[],
    "minPointsToRedeem" INTEGER NOT NULL DEFAULT 0,
    "maxRedeemPercent" INTEGER NOT NULL DEFAULT 100,
    "expiryDays" INTEGER,
    "signupBonus" INTEGER NOT NULL DEFAULT 0,
    "birthdayBonus" INTEGER NOT NULL DEFAULT 0,
    "anniversaryBonus" INTEGER NOT NULL DEFAULT 0,
    "firstOnlineBonus" INTEGER NOT NULL DEFAULT 0,
    "referrerBonus" INTEGER NOT NULL DEFAULT 0,
    "refereeBonus" INTEGER NOT NULL DEFAULT 0,
    "notifyWhatsApp" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "loyalty_programs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loyalty_tiers" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "minSpend" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "minVisits" INTEGER NOT NULL DEFAULT 0,
    "earnMultiplier" DECIMAL(4,2) NOT NULL DEFAULT 1,
    "color" TEXT NOT NULL DEFAULT 'silver',
    "perks" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "loyalty_tiers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loyalty_rewards" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "pointsCost" INTEGER NOT NULL,
    "value" DECIMAL(12,2) NOT NULL,
    "imageUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "loyalty_rewards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loyalty_transactions" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "points" INTEGER NOT NULL DEFAULT 0,
    "amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "remaining" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3),
    "orderId" TEXT,
    "key" TEXT,
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "loyalty_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "storefronts" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "template" TEXT NOT NULL DEFAULT 'cafe',
    "theme" JSONB NOT NULL DEFAULT '{}',
    "tagline" TEXT,
    "about" TEXT,
    "bannerUrl" TEXT,
    "bannerTitle" TEXT,
    "bannerSubtitle" TEXT,
    "announcement" TEXT,
    "sections" JSONB NOT NULL DEFAULT '[]',
    "featuredItemIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "instagram" TEXT,
    "facebook" TEXT,
    "whatsapp" TEXT,
    "contactPhone" TEXT,
    "contactEmail" TEXT,
    "seoTitle" TEXT,
    "seoDescription" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "storefronts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "loyalty_programs_branchId_key" ON "loyalty_programs"("branchId");

-- CreateIndex
CREATE INDEX "loyalty_tiers_branchId_idx" ON "loyalty_tiers"("branchId");

-- CreateIndex
CREATE INDEX "loyalty_rewards_branchId_isActive_idx" ON "loyalty_rewards"("branchId", "isActive");

-- CreateIndex
CREATE INDEX "loyalty_transactions_branchId_createdAt_idx" ON "loyalty_transactions"("branchId", "createdAt");

-- CreateIndex
CREATE INDEX "loyalty_transactions_customerId_createdAt_idx" ON "loyalty_transactions"("customerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "loyalty_transactions_customerId_key_key" ON "loyalty_transactions"("customerId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "storefronts_restaurantId_key" ON "storefronts"("restaurantId");

-- CreateIndex
CREATE UNIQUE INDEX "customers_branchId_referralCode_key" ON "customers"("branchId", "referralCode");

-- CreateIndex
CREATE UNIQUE INDEX "restaurants_storefrontSlug_key" ON "restaurants"("storefrontSlug");

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_referredById_fkey" FOREIGN KEY ("referredById") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loyalty_programs" ADD CONSTRAINT "loyalty_programs_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loyalty_tiers" ADD CONSTRAINT "loyalty_tiers_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loyalty_rewards" ADD CONSTRAINT "loyalty_rewards_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loyalty_transactions" ADD CONSTRAINT "loyalty_transactions_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "storefronts" ADD CONSTRAINT "storefronts_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

