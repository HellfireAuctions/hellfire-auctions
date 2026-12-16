-- Rewards: welcome, auction win, bid streak and birthday bonuses also count toward tiers. Adds the running total and
-- fills it in from bonuses already paid. Only adds a column.
ALTER TABLE "RewardsMember" ADD COLUMN "tierBonus" INTEGER NOT NULL DEFAULT 0;

UPDATE "RewardsMember" m
SET "tierBonus" = COALESCE((
  SELECT SUM(l."delta") FROM "RewardsLedger" l
  WHERE l."shop" = m."shop" AND l."customerId" = m."customerId"
    AND l."kind" IN ('signup', 'win', 'streak', 'birthday') AND l."delta" > 0
), 0);
