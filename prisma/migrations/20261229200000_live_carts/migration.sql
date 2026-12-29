-- Live carts: one row per store that turned it on (its own table; nothing existing changes).
CREATE TABLE "LiveCartBook" (
    "shop" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "carts" JSONB NOT NULL DEFAULT '{}',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LiveCartBook_pkey" PRIMARY KEY ("shop")
);
