-- Rasoi OS: a selling price per channel (Zomato, walk-in…) and per version (Jain).
ALTER TABLE "sops" ADD COLUMN "channelPrices" JSONB NOT NULL DEFAULT '[]';
