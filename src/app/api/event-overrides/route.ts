import { handleError, ok, readJson } from "@/lib/http";
import { eventOverrideSchema } from "@/lib/validation";
import { setEventOverride } from "@/server/calendar";

/** { uid, show: false } hides an event, true always shows it, null restores auto-detection. */
export async function PUT(request: Request) {
  try {
    const { uid, show } = eventOverrideSchema.parse(await readJson(request));
    await setEventOverride(uid, show);
    return ok({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
