-- Rewards: a store's double-points event (e.g. Black Friday: 2x points on orders between two times). Only adds columns.
ALTER TABLE "RewardsProgram" ADD COLUMN "eventName" TEXT;
ALTER TABLE "RewardsProgram" ADD COLUMN "eventMultiplier" DOUBLE PRECISION NOT NULL DEFAULT 1;
ALTER TABLE "RewardsProgram" ADD COLUMN "eventStart" TIMESTAMP(3);
ALTER TABLE "RewardsProgram" ADD COLUMN "eventEnd" TIMESTAMP(3);
