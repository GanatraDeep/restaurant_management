-- AlterTable
ALTER TABLE "branches" ADD COLUMN     "storefrontBookingWhatsApp" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "storefrontTablePicker" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "platform_settings" ADD COLUMN     "waBookingPriceMinor" INTEGER;

-- AlterTable
ALTER TABLE "reservations" ADD COLUMN     "confirmationSentAt" TIMESTAMP(3);

