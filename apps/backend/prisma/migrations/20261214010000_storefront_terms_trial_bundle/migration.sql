-- AlterTable
ALTER TABLE "platform_settings" ADD COLUMN     "storefrontNeedsPlan" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "storefrontTerms" JSONB NOT NULL DEFAULT '[{"months":6},{"months":12}]',
ADD COLUMN     "storefrontTrialDays" INTEGER NOT NULL DEFAULT 30;

-- AlterTable
ALTER TABLE "restaurants" ADD COLUMN     "storefrontTrialEndsAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "subscription_payments" ADD COLUMN     "months" INTEGER;

-- AlterTable
ALTER TABLE "subscription_plans" ADD COLUMN     "bonusWaCreditMinor" INTEGER NOT NULL DEFAULT 0;


-- Current pricing (all editable later in Admin -> Pricing / Plans):
-- storefront at Rs 599 a month, sold as 6-month or 1-year terms on top of
-- the POS plan, with a 30-day free trial every restaurant can claim once.
INSERT INTO "platform_settings" ("id", "storefrontMode", "storefrontPriceMinor", "updatedAt")
VALUES ('default', 'TERMS', 59900, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO UPDATE
SET "storefrontMode" = 'TERMS', "storefrontPriceMinor" = 59900;

-- POS + storefront bundle: Rs 13,999 a year with Rs 100 of WhatsApp credit.
INSERT INTO "subscription_plans" ("id", "name", "description", "priceMinor", "currency", "interval", "trialDays", "features", "bonusWaCreditMinor", "isActive", "sortOrder", "createdAt", "updatedAt")
SELECT 'plan_pos_storefront_bundle', 'POS + Online storefront bundle',
       'The full POS plus your own ordering website, billed yearly.',
       1399900, 'INR', 'YEARLY', 0,
       ARRAY['Everything in the POS', 'Online storefront website', '₹100 WhatsApp bill credit free'],
       10000, true, 100, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "subscription_plans" WHERE "id" = 'plan_pos_storefront_bundle');
