-- Rewards tiers now go by money spent (goods only), not points. Adds the running total and fills it in from
-- the orders and refunds already recorded. Only adds a column; nothing existing is removed.

ALTER TABLE "RewardsMember" ADD COLUMN "lifetimeSpend" DOUBLE PRECISION NOT NULL DEFAULT 0;

UPDATE "RewardsMember" m
SET "lifetimeSpend" = GREATEST(0, COALESCE((
  SELECT SUM(CASE WHEN l."kind" = 'order' THEN l."amount" WHEN l."kind" = 'refund' THEN -l."amount" ELSE 0 END)
  FROM "RewardsLedger" l
  WHERE l."shop" = m."shop" AND l."customerId" = m."customerId" AND l."amount" IS NOT NULL
), 0));
