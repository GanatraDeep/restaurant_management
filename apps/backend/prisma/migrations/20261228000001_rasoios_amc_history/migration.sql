-- Past services / renewals of AMC and licence items.
ALTER TABLE "compliance_items" ADD COLUMN "history" JSONB NOT NULL DEFAULT '[]';
