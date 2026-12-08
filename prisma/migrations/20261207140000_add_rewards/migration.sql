-- Rewards (loyalty points). New tables only; nothing existing is changed.

-- CreateTable
CREATE TABLE "RewardsProgram" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "pointsPerDollar" INTEGER NOT NULL DEFAULT 1,
    "pointsPerCredit" INTEGER NOT NULL DEFAULT 500,
    "winBonus" INTEGER NOT NULL DEFAULT 50,
    "streakBonus" INTEGER NOT NULL DEFAULT 200,
    "streakWeeks" INTEGER NOT NULL DEFAULT 4,
    "referralBonus" INTEGER NOT NULL DEFAULT 100,
    "reviewBonus" INTEGER NOT NULL DEFAULT 25,
    "expiryMonths" INTEGER NOT NULL DEFAULT 12,
    "tiers" JSONB,
    "look" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RewardsProgram_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RewardsMember" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "points" INTEGER NOT NULL DEFAULT 0,
    "lifetimePoints" INTEGER NOT NULL DEFAULT 0,
    "tier" TEXT,
    "streakWeeks" INTEGER NOT NULL DEFAULT 0,
    "lastBidWeek" TEXT,
    "lastActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RewardsMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RewardsLedger" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "refId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION,
    "orderId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RewardsLedger_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RewardsProgram_shop_key" ON "RewardsProgram"("shop");

-- CreateIndex
CREATE UNIQUE INDEX "RewardsMember_shop_customerId_key" ON "RewardsMember"("shop", "customerId");

-- CreateIndex
CREATE INDEX "RewardsMember_shop_lifetimePoints_idx" ON "RewardsMember"("shop", "lifetimePoints");

-- CreateIndex
CREATE UNIQUE INDEX "RewardsLedger_shop_kind_refId_key" ON "RewardsLedger"("shop", "kind", "refId");

-- CreateIndex
CREATE INDEX "RewardsLedger_shop_customerId_createdAt_idx" ON "RewardsLedger"("shop", "customerId", "createdAt");
