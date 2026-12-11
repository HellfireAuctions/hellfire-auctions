-- Rewards: welcome bonus, birthday bonus, referrals (both people earn), and an email setting for rewards notices.
-- Only adds columns with safe defaults; nothing existing is changed or removed.

ALTER TABLE "RewardsProgram" ADD COLUMN "signupBonus" INTEGER NOT NULL DEFAULT 50;
ALTER TABLE "RewardsProgram" ADD COLUMN "birthdayBonus" INTEGER NOT NULL DEFAULT 100;
ALTER TABLE "RewardsProgram" ADD COLUMN "friendBonus" INTEGER NOT NULL DEFAULT 100;

ALTER TABLE "RewardsMember" ADD COLUMN "referralCode" TEXT;
ALTER TABLE "RewardsMember" ADD COLUMN "birthday" TEXT;
ALTER TABLE "RewardsMember" ADD COLUMN "birthdaySetAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "RewardsMember_shop_referralCode_key" ON "RewardsMember"("shop", "referralCode");

ALTER TABLE "NotificationPref" ADD COLUMN "rewards" BOOLEAN NOT NULL DEFAULT true;
