-- Members-only auctions, early access, and auctions bid in reward points.
ALTER TABLE "Auction" ADD COLUMN "pointsOnly" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Auction" ADD COLUMN "minTierRank" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Auction" ADD COLUMN "earlyTierRank" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Auction" ADD COLUMN "earlyHours" INTEGER NOT NULL DEFAULT 0;
