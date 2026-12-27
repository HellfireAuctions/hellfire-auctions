-- Store calendar (its own tables; nothing existing changes).
CREATE TABLE "CalendarSettings" (
    "shop" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "heading" TEXT NOT NULL DEFAULT 'Calendar',
    "intro" TEXT NOT NULL DEFAULT '',
    "showAuctions" BOOLEAN NOT NULL DEFAULT true,
    "timezone" TEXT NOT NULL DEFAULT 'America/New_York',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CalendarSettings_pkey" PRIMARY KEY ("shop")
);
CREATE TABLE "CalendarEvent" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'EVENT',
    "startDay" TEXT NOT NULL,
    "endDay" TEXT NOT NULL,
    "startTime" TEXT,
    "endTime" TEXT,
    "repeat" TEXT NOT NULL DEFAULT 'NONE',
    "repeatUntil" TEXT,
    "link" TEXT,
    "location" TEXT,
    "notes" TEXT,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CalendarEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CalendarEvent_shop_startDay_idx" ON "CalendarEvent"("shop", "startDay");
