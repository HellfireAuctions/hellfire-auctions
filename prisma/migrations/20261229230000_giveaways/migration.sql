-- Giveaways for every store: two new tables (nothing existing changes).
CREATE TABLE "Giveaway" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "game" TEXT NOT NULL,
    "title" TEXT,
    "prize" TEXT NOT NULL DEFAULT '',
    "details" TEXT,
    "names" JSONB NOT NULL DEFAULT '[]',
    "winners" INTEGER NOT NULL DEFAULT 1,
    "seconds" INTEGER NOT NULL DEFAULT 30,
    "quick" BOOLEAN NOT NULL DEFAULT false,
    "mediaId" TEXT,
    "closesAt" TIMESTAMP(3),
    "playsAt" TIMESTAMP(3),
    "drawnAt" TIMESTAMP(3),
    "startsAt" TIMESTAMP(3),
    "result" JSONB,
    "notifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Giveaway_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "GiveawayEntry" (
    "id" TEXT NOT NULL,
    "giveawayId" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GiveawayEntry_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Giveaway_shop_createdAt_idx" ON "Giveaway"("shop", "createdAt");
CREATE INDEX "Giveaway_drawnAt_playsAt_idx" ON "Giveaway"("drawnAt", "playsAt");
CREATE UNIQUE INDEX "GiveawayEntry_giveawayId_customerId_key" ON "GiveawayEntry"("giveawayId", "customerId");
CREATE INDEX "GiveawayEntry_shop_customerId_idx" ON "GiveawayEntry"("shop", "customerId");
ALTER TABLE "GiveawayEntry" ADD CONSTRAINT "GiveawayEntry_giveawayId_fkey" FOREIGN KEY ("giveawayId") REFERENCES "Giveaway"("id") ON DELETE CASCADE ON UPDATE CASCADE;
