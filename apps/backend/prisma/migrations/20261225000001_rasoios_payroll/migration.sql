-- CreateEnum
CREATE TYPE "EmpPayType" AS ENUM ('MONTHLY', 'DAILY', 'HOURLY');

-- CreateEnum
CREATE TYPE "EmpPunchSource" AS ENUM ('SELF', 'PIN', 'MANUAL');

-- CreateEnum
CREATE TYPE "EmpDayKind" AS ENUM ('PAID_LEAVE', 'UNPAID_LEAVE', 'HOLIDAY', 'ABSENT');

-- CreateEnum
CREATE TYPE "EmpLedgerType" AS ENUM ('ADVANCE', 'RECOVERY', 'BONUS', 'DUE', 'FINE', 'OTHER_EARNING', 'OTHER_DEDUCTION');

-- CreateEnum
CREATE TYPE "PayRunStatus" AS ENUM ('DRAFT', 'FINALIZED', 'PAID');

-- CreateTable
CREATE TABLE "employees" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "userId" TEXT,
    "code" TEXT,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "designation" TEXT,
    "joinedOn" DATE,
    "leftOn" DATE,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "pinHash" TEXT,
    "payType" "EmpPayType" NOT NULL DEFAULT 'MONTHLY',
    "rate" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "monthDays" INTEGER NOT NULL DEFAULT 0,
    "weeklyOffs" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "deductAbsent" BOOLEAN NOT NULL DEFAULT false,
    "shiftHours" DECIMAL(5,2) NOT NULL DEFAULT 9,
    "overtimeRate" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "pfEnabled" BOOLEAN NOT NULL DEFAULT false,
    "pfPercent" DECIMAL(5,2) NOT NULL DEFAULT 12,
    "pfEmployerPercent" DECIMAL(5,2) NOT NULL DEFAULT 12,
    "pfWageCap" DECIMAL(12,2) NOT NULL DEFAULT 15000,
    "esiEnabled" BOOLEAN NOT NULL DEFAULT false,
    "esiPercent" DECIMAL(5,2) NOT NULL DEFAULT 0.75,
    "esiEmployerPercent" DECIMAL(5,2) NOT NULL DEFAULT 3.25,
    "tdsPercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "professionalTax" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "insurance" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "components" JSONB NOT NULL DEFAULT '[]',
    "bankName" TEXT,
    "bankAccount" TEXT,
    "ifsc" TEXT,
    "upiId" TEXT,
    "pan" TEXT,
    "uan" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "emp_punches" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "inAt" TIMESTAMP(3) NOT NULL,
    "outAt" TIMESTAMP(3),
    "source" "EmpPunchSource" NOT NULL DEFAULT 'SELF',
    "note" TEXT,
    "editedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "emp_punches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "emp_days" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "kind" "EmpDayKind" NOT NULL,
    "note" TEXT,

    CONSTRAINT "emp_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "emp_ledger" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "type" "EmpLedgerType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "note" TEXT,
    "installment" DECIMAL(12,2),
    "refId" TEXT,
    "runId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "emp_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pay_runs" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "status" "PayRunStatus" NOT NULL DEFAULT 'DRAFT',
    "totalGross" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "totalDeductions" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "totalNet" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "totalEmployerCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "roundNet" BOOLEAN NOT NULL DEFAULT true,
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finalizedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "paidVia" TEXT,

    CONSTRAINT "pay_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pay_run_lines" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "payType" "EmpPayType" NOT NULL,
    "rate" DECIMAL(12,2) NOT NULL,
    "periodDays" INTEGER NOT NULL,
    "payableDays" DECIMAL(6,2) NOT NULL,
    "presentDays" INTEGER NOT NULL,
    "hours" DECIMAL(8,2) NOT NULL,
    "overtimeHours" DECIMAL(8,2) NOT NULL,
    "gross" DECIMAL(12,2) NOT NULL,
    "deductions" DECIMAL(12,2) NOT NULL,
    "net" DECIMAL(12,2) NOT NULL,
    "employerCost" DECIMAL(12,2) NOT NULL,
    "earnings" JSONB NOT NULL,
    "deductionItems" JSONB NOT NULL,
    "employer" JSONB NOT NULL,
    "attendance" JSONB NOT NULL,
    "adjustments" JSONB NOT NULL DEFAULT '[]',
    "warnings" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "pay_run_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "employees_userId_key" ON "employees"("userId");

-- CreateIndex
CREATE INDEX "employees_branchId_isActive_idx" ON "employees"("branchId", "isActive");

-- CreateIndex
CREATE INDEX "emp_punches_branchId_inAt_idx" ON "emp_punches"("branchId", "inAt");

-- CreateIndex
CREATE INDEX "emp_punches_employeeId_inAt_idx" ON "emp_punches"("employeeId", "inAt");

-- CreateIndex
CREATE UNIQUE INDEX "emp_days_employeeId_date_key" ON "emp_days"("employeeId", "date");

-- CreateIndex
CREATE INDEX "emp_ledger_employeeId_date_idx" ON "emp_ledger"("employeeId", "date");

-- CreateIndex
CREATE INDEX "emp_ledger_runId_idx" ON "emp_ledger"("runId");

-- CreateIndex
CREATE INDEX "pay_runs_branchId_periodStart_idx" ON "pay_runs"("branchId", "periodStart");

-- CreateIndex
CREATE UNIQUE INDEX "pay_run_lines_runId_employeeId_key" ON "pay_run_lines"("runId", "employeeId");

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emp_punches" ADD CONSTRAINT "emp_punches_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emp_punches" ADD CONSTRAINT "emp_punches_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emp_days" ADD CONSTRAINT "emp_days_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emp_ledger" ADD CONSTRAINT "emp_ledger_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emp_ledger" ADD CONSTRAINT "emp_ledger_runId_fkey" FOREIGN KEY ("runId") REFERENCES "pay_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pay_runs" ADD CONSTRAINT "pay_runs_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pay_run_lines" ADD CONSTRAINT "pay_run_lines_runId_fkey" FOREIGN KEY ("runId") REFERENCES "pay_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pay_run_lines" ADD CONSTRAINT "pay_run_lines_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

