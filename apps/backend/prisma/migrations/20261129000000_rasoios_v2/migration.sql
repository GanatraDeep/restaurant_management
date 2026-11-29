-- RasoiOS v2: dish categories, richer dish pages (media, do/don't, notes,
-- per-variant media), food costing, kitchen guides, logs, vendor directory,
-- photo log, delivery vehicle chart, AMC groups/cycles.
-- AlterTable
ALTER TABLE "compliance_items" ADD COLUMN     "cycle" TEXT,
ADD COLUMN     "group" TEXT;

-- AlterTable
ALTER TABLE "playbooks" ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "vehicles" JSONB NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "restaurants" ADD COLUMN     "sopChannels" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "sopFoodCostTarget" INTEGER NOT NULL DEFAULT 28;

-- AlterTable
ALTER TABLE "sops" ADD COLUMN     "allergenNotes" JSONB,
ADD COLUMN     "categoryId" TEXT,
ADD COLUMN     "costExtras" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "cuttingPhotos" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "cuttingVideoUrl" TEXT,
ADD COLUMN     "description" JSONB,
ADD COLUMN     "doList" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "dontList" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "menuPrice" DECIMAL(10,2),
ADD COLUMN     "packingNotes" JSONB,
ADD COLUMN     "photos" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "servingFormat" JSONB,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "variantMedia" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "videoUrl" TEXT;

-- CreateTable
CREATE TABLE "sop_categories" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "code" TEXT,
    "color" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "staffVisible" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sop_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sop_photos" (
    "id" TEXT NOT NULL,
    "sopId" TEXT NOT NULL,
    "branchId" TEXT,
    "variant" TEXT,
    "url" TEXT NOT NULL,
    "note" TEXT,
    "byName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sop_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kitchen_guides" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "section" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" JSONB NOT NULL,
    "color" TEXT,
    "frequency" JSONB,
    "target" JSONB,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "points" JSONB NOT NULL DEFAULT '[]',
    "rows" JSONB NOT NULL DEFAULT '[]',
    "groups" JSONB NOT NULL DEFAULT '[]',
    "doList" JSONB NOT NULL DEFAULT '[]',
    "dontList" JSONB NOT NULL DEFAULT '[]',
    "logKind" TEXT,
    "photos" JSONB NOT NULL DEFAULT '[]',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "starterKey" TEXT,
    "updatedByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "kitchen_guides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kitchen_logs" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "item" TEXT,
    "qty" TEXT,
    "note" TEXT,
    "byName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kitchen_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendors" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contactPerson" TEXT,
    "phone" TEXT,
    "altPhone" TEXT,
    "website" TEXT,
    "notes" TEXT,
    "photoUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendors_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "sop_categories_restaurantId_sortOrder_idx" ON "sop_categories"("restaurantId", "sortOrder");

-- CreateIndex
CREATE INDEX "sop_photos_sopId_createdAt_idx" ON "sop_photos"("sopId", "createdAt");

-- CreateIndex
CREATE INDEX "sop_photos_branchId_createdAt_idx" ON "sop_photos"("branchId", "createdAt");

-- CreateIndex
CREATE INDEX "kitchen_guides_restaurantId_section_sortOrder_idx" ON "kitchen_guides"("restaurantId", "section", "sortOrder");

-- CreateIndex
CREATE INDEX "kitchen_logs_branchId_kind_at_idx" ON "kitchen_logs"("branchId", "kind", "at");

-- CreateIndex
CREATE INDEX "vendors_restaurantId_category_idx" ON "vendors"("restaurantId", "category");

-- CreateIndex
CREATE INDEX "sops_categoryId_idx" ON "sops"("categoryId");

-- AddForeignKey
ALTER TABLE "sops" ADD CONSTRAINT "sops_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "sop_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sop_categories" ADD CONSTRAINT "sop_categories_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sop_photos" ADD CONSTRAINT "sop_photos_sopId_fkey" FOREIGN KEY ("sopId") REFERENCES "sops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kitchen_guides" ADD CONSTRAINT "kitchen_guides_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kitchen_logs" ADD CONSTRAINT "kitchen_logs_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Existing free-text categories become Dish Library sections.
INSERT INTO "sop_categories" ("id", "restaurantId", "name", "sortOrder", "staffVisible", "createdAt", "updatedAt")
SELECT 'sc_' || md5(s."restaurantId" || ':' || s."category"), s."restaurantId",
       jsonb_build_object('en', s."category"), 0, true, now(), now()
FROM (SELECT DISTINCT "restaurantId", "category" FROM "sops" WHERE "category" IS NOT NULL AND "category" <> '') s;

UPDATE "sops" SET "categoryId" = 'sc_' || md5("restaurantId" || ':' || "category")
WHERE "category" IS NOT NULL AND "category" <> '';
