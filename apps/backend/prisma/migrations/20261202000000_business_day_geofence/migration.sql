-- Business day / shift timings
ALTER TABLE "branches" ADD COLUMN "dayEndTime" TEXT NOT NULL DEFAULT '00:00';
ALTER TABLE "branches" ADD COLUMN "weeklyHours" JSONB;
ALTER TABLE "branches" ADD COLUMN "hoursOverrides" JSONB;

-- QR ordering geofence
ALTER TABLE "branches" ADD COLUMN "geoFenceEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "branches" ADD COLUMN "geoLat" DOUBLE PRECISION;
ALTER TABLE "branches" ADD COLUMN "geoLng" DOUBLE PRECISION;
ALTER TABLE "branches" ADD COLUMN "geoRadiusM" INTEGER NOT NULL DEFAULT 150;
ALTER TABLE "branches" ADD COLUMN "geoFenceScope" TEXT NOT NULL DEFAULT 'BOTH';
