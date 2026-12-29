import { proxyAuth } from "../proxy-auth.server";
import { calendarAllowed, calendarPageData, previewOk } from "../calendar.server";
import { calendarPage } from "../calendar-page";

// The store's calendar page: /apps/hellfire-auctions/calendar. No shopper data is read or shown here.
export const loader = async ({ request }) => {
  const { session } = await proxyAuth(request);
  const url = new URL(request.url);
  const shop = session?.shop || url.searchParams.get("shop");
  const headers = { "Content-Type": "application/liquid", "Cache-Control": "private, no-store" };
  if (shop && calendarAllowed(shop)) {
    const preview = previewOk(shop, url.searchParams.get("preview"));
    const { settings, view } = await calendarPageData(shop, new Date(), preview);
    if (settings.enabled || preview) return new Response(calendarPage({ settings, view, preview }), { headers });
  }
  return new Response(`{% layout 'theme' %}<div class="page-width" style="padding:40px 20px"><p>The calendar isn't available right now.</p></div>`, { headers });
};
