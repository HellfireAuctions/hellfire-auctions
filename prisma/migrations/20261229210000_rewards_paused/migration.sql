-- Rewards: since when a store's program is stopped (turned off, or back on the free plan). Points are kept.
ALTER TABLE "RewardsProgram" ADD COLUMN "pausedAt" TIMESTAMP(3);
