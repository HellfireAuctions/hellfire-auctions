-- Rewards: points for sharing the store on social media (once a day). Only adds a column.
ALTER TABLE "RewardsProgram" ADD COLUMN "shareBonus" INTEGER NOT NULL DEFAULT 5;
