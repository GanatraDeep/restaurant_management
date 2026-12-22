-- CreateTable
CREATE TABLE "bill_print_requests" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "adjustments" JSONB,
    "requestedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "printedAt" TIMESTAMP(3),

    CONSTRAINT "bill_print_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "bill_print_requests_branchId_printedAt_createdAt_idx" ON "bill_print_requests"("branchId", "printedAt", "createdAt");

-- AddForeignKey
ALTER TABLE "bill_print_requests" ADD CONSTRAINT "bill_print_requests_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bill_print_requests" ADD CONSTRAINT "bill_print_requests_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

