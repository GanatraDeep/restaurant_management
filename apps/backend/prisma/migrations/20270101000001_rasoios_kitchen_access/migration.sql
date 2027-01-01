-- Per-role kitchen access grid (null = derived from sop.view / sop.manage).
ALTER TABLE "roles" ADD COLUMN "kitchenAccess" JSONB;

-- Machine translations of kitchen content, shared by source text.
CREATE TABLE "translation_cache" (
    "id" TEXT NOT NULL,
    "lang" TEXT NOT NULL,
    "sourceHash" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "resultHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "translation_cache_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "translation_cache_lang_sourceHash_key" ON "translation_cache"("lang", "sourceHash");
CREATE INDEX "translation_cache_lang_resultHash_idx" ON "translation_cache"("lang", "resultHash");
