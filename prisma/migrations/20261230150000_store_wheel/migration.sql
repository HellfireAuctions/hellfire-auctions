-- The prize wheel for every store: its own prizes, and what was won (new columns only; nothing existing changes).
ALTER TABLE "RewardsWheel" ADD COLUMN "prizes" JSONB;
ALTER TABLE "RewardsWheel" ADD COLUMN "codeDays" INTEGER NOT NULL DEFAULT 90;
ALTER TABLE "RewardsSpin" ADD COLUMN "prizeInfo" JSONB;
