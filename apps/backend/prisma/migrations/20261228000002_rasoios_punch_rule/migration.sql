-- Where staff may punch in / out: anywhere, kitchen Wi-Fi only, or within a radius.
ALTER TABLE "branches" ADD COLUMN "punchRule" TEXT NOT NULL DEFAULT 'ANY';
ALTER TABLE "branches" ADD COLUMN "punchLat" DOUBLE PRECISION;
ALTER TABLE "branches" ADD COLUMN "punchLng" DOUBLE PRECISION;
ALTER TABLE "branches" ADD COLUMN "punchRadiusM" INTEGER NOT NULL DEFAULT 100;
ALTER TABLE "branches" ADD COLUMN "punchNetworks" JSONB NOT NULL DEFAULT '[]';
