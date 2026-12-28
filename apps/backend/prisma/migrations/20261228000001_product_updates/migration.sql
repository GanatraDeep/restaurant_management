-- CreateEnum
CREATE TYPE "ProductUpdateAudience" AS ENUM ('OWNERS', 'EVERYONE');

-- CreateTable
CREATE TABLE "product_updates" (
    "id" TEXT NOT NULL,
    "releaseId" TEXT,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "audience" "ProductUpdateAudience" NOT NULL DEFAULT 'OWNERS',
    "publishedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_updates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_update_reads" (
    "updateId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_update_reads_pkey" PRIMARY KEY ("updateId","userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "product_updates_releaseId_key" ON "product_updates"("releaseId");

-- CreateIndex
CREATE INDEX "product_updates_publishedAt_idx" ON "product_updates"("publishedAt");

-- CreateIndex
CREATE INDEX "product_update_reads_userId_idx" ON "product_update_reads"("userId");

-- AddForeignKey
ALTER TABLE "product_updates" ADD CONSTRAINT "product_updates_releaseId_fkey" FOREIGN KEY ("releaseId") REFERENCES "app_releases"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_update_reads" ADD CONSTRAINT "product_update_reads_updateId_fkey" FOREIGN KEY ("updateId") REFERENCES "product_updates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

