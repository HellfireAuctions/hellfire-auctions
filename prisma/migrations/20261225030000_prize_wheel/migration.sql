-- First-order prize wheel (its own tables, so nothing about existing rewards changes).
CREATE TABLE "RewardsWheel" (
    "shop" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "odds" JSONB,
    "minOrder" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RewardsWheel_pkey" PRIMARY KEY ("shop")
);
CREATE TABLE "RewardsSpin" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderName" TEXT,
    "name" TEXT,
    "email" TEXT,
    "respins" INTEGER NOT NULL DEFAULT 0,
    "prize" TEXT,
    "detail" TEXT,
    "delivered" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "spunAt" TIMESTAMP(3),
    CONSTRAINT "RewardsSpin_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RewardsSpin_shop_customerId_key" ON "RewardsSpin"("shop", "customerId");
CREATE UNIQUE INDEX "RewardsSpin_shop_code_key" ON "RewardsSpin"("shop", "code");
CREATE INDEX "RewardsSpin_shop_createdAt_idx" ON "RewardsSpin"("shop", "createdAt");
