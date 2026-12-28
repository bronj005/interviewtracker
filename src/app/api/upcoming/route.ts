import { handleError, ok } from "@/lib/http";
import { getUpcoming } from "@/server/calendar";

export const dynamic = "force-dynamic";

/** GET ?refresh=1 re-downloads every calendar instead of using the short cache. */
export async function GET(request: Request) {
  try {
    const force = new URL(request.url).searchParams.get("refresh") === "1";
    return ok(await getUpcoming({ force }));
  } catch (error) {
    return handleError(error);
  }
}
