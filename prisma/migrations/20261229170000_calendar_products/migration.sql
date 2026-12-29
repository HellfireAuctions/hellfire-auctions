-- A product and a deal text on a calendar event (two new empty columns; nothing existing changes).
ALTER TABLE "CalendarEvent" ADD COLUMN "productId" TEXT;
ALTER TABLE "CalendarEvent" ADD COLUMN "deal" TEXT;
