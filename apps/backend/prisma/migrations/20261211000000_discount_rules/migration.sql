-- CreateEnum
CREATE TYPE "DiscountRuleKind" AS ENUM ('PERCENT', 'FLAT', 'BUY_X_GET_Y');

-- CreateEnum
CREATE TYPE "DiscountRuleTrigger" AS ENUM ('AUTOMATIC', 'CODE');

-- CreateEnum
CREATE TYPE "DiscountRuleScope" AS ENUM ('BILL', 'CATEGORIES', 'ITEMS');

-- CreateEnum
CREATE TYPE "DiscountRuleAudience" AS ENUM ('ALL', 'NEW_CUSTOMERS', 'RETURNING', 'MEMBERS', 'TIERS', 'CUSTOMERS');

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "discountRuleIds" TEXT[];

-- CreateTable
CREATE TABLE "discount_rules" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "trigger" "DiscountRuleTrigger" NOT NULL DEFAULT 'AUTOMATIC',
    "code" TEXT,
    "kind" "DiscountRuleKind" NOT NULL,
    "value" DECIMAL(12,2) NOT NULL,
    "maxDiscount" DECIMAL(12,2),
    "buyQty" INTEGER,
    "getQty" INTEGER,
    "scope" "DiscountRuleScope" NOT NULL DEFAULT 'BILL',
    "categoryIds" TEXT[],
    "menuItemIds" TEXT[],
    "excludeMenuItemIds" TEXT[],
    "audience" "DiscountRuleAudience" NOT NULL DEFAULT 'ALL',
    "tierIds" TEXT[],
    "customerIds" TEXT[],
    "orderSources" TEXT[],
    "validFrom" TIMESTAMP(3),
    "validUntil" TIMESTAMP(3),
    "daysOfWeek" INTEGER[],
    "startMinute" INTEGER,
    "endMinute" INTEGER,
    "minOrderAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "usageLimit" INTEGER,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "perCustomerLimit" INTEGER,
    "stackable" BOOLEAN NOT NULL DEFAULT false,
    "showOnStore" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "discount_rules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "discount_rules_branchId_isActive_idx" ON "discount_rules"("branchId", "isActive");

-- AddForeignKey
ALTER TABLE "discount_rules" ADD CONSTRAINT "discount_rules_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

