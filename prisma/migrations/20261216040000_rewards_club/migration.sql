-- Hellfire Club purchases earn rewards points (default 2x).
ALTER TABLE "RewardsProgram" ADD COLUMN "clubMultiplier" DOUBLE PRECISION NOT NULL DEFAULT 2;

CREATE TABLE "RewardsPending" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "kind" TEXT NOT NULL,
    "refId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimedAt" TIMESTAMP(3),
    CONSTRAINT "RewardsPending_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RewardsPending_shop_kind_refId_key" ON "RewardsPending"("shop", "kind", "refId");
CREATE INDEX "RewardsPending_shop_email_idx" ON "RewardsPending"("shop", "email");
