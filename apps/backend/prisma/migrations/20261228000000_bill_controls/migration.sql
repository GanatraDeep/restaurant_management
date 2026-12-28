-- Bill controls (per restaurant) and reopened paid bills.
ALTER TABLE "restaurants" ADD COLUMN "billControls" JSONB;
ALTER TABLE "orders" ADD COLUMN "reopenedAt" TIMESTAMP(3);
