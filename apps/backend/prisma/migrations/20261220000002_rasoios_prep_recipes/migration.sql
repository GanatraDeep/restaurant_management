-- Prep recipes (misos): batch recipes used inside dishes, costed per kg / L / portion.
ALTER TABLE "sops" ADD COLUMN "isPrep" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "sops" ADD COLUMN "batchQty" DOUBLE PRECISION;
ALTER TABLE "sops" ADD COLUMN "batchUnit" TEXT;
ALTER TABLE "sops" ADD COLUMN "batchPortions" DOUBLE PRECISION;
