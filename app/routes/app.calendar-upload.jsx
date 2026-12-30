import { authenticate } from "../shopify.server";
import { calendarAllowed, calendarRules } from "../calendar.server";
import { finishUpload, startUpload } from "../calendar-media.server";

// Called by the calendar form while a picture or video is being added. Only the signed-in store owner can reach it.
export const action = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  if (!calendarAllowed(session.shop)) return Response.json({ error: "Not found" }, { status: 404 });
  if (!(await calendarRules(session.shop)).extras) return Response.json({ error: "Pictures and videos come with the paid plans." });
  const form = await request.formData();
  try {
    if (form.get("step") === "start") return Response.json(await startUpload(admin, { name: form.get("name"), type: form.get("type"), size: form.get("size") }));
    if (form.get("step") === "finish") return Response.json(await finishUpload(admin, { source: form.get("source"), resource: form.get("resource"), alt: form.get("alt") }));
    return Response.json({ error: "Unknown step" }, { status: 400 });
  } catch (error) {
    console.error("[calendar] upload failed:", error?.message || error);
    return Response.json({ error: "Shopify didn't accept that file. Please try again, or try a different one." });
  }
};
