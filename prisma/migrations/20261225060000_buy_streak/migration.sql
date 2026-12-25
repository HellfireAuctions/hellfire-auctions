-- "Buy 5 days in a row, get $5" (its own tables, so nothing about existing rewards changes).
CREATE TABLE "RewardsBuyStreak" (
    "shop" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "days" INTEGER NOT NULL DEFAULT 5,
    "minSpend" DOUBLE PRECISION NOT NULL DEFAULT 5,
    "credit" DOUBLE PRECISION NOT NULL DEFAULT 5,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RewardsBuyStreak_pkey" PRIMARY KEY ("shop")
);
CREATE TABLE "RewardsBuyDay" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "refunds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RewardsBuyDay_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RewardsBuyDay_shop_orderId_key" ON "RewardsBuyDay"("shop", "orderId");
CREATE INDEX "RewardsBuyDay_shop_customerId_day_idx" ON "RewardsBuyDay"("shop", "customerId", "day");
