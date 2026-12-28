import { handleError, ok, readJson } from "@/lib/http";
import { setCalendarSchema } from "@/lib/validation";
import { setCalendarUrl, testCalendarUrl } from "@/server/calendar";

type Context = { params: Promise<{ id: string }> };

/** Connects (url) or disconnects (null) a profile's calendar. The link is never sent back. */
export async function PUT(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const { url } = setCalendarSchema.parse(await readJson(request));
    const upcoming = url ? await testCalendarUrl(url) : 0;
    await setCalendarUrl(id, url);
    return ok({ hasCalendar: url !== null, upcoming });
  } catch (error) {
    return handleError(error);
  }
}
