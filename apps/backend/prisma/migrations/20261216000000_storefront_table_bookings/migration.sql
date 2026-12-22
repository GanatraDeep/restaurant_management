-- AlterTable
ALTER TABLE "branches" ADD COLUMN     "storefrontBookingNote" TEXT,
ADD COLUMN     "storefrontBookings" BOOLEAN NOT NULL DEFAULT false;

