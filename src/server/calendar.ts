import "server-only";
import { APP_TIMEZONE, addDays, todayISO } from "@/lib/dates";
import { HttpError } from "@/lib/http";
import { parseICal, zonedTimeToUtc, type CalendarEvent } from "@/lib/ical";
import { prisma } from "@/lib/db";
import type { CalendarFeedError, UpcomingData, UpcomingEvent } from "@/types";

/** How far ahead the Upcoming page looks. */
const LOOKAHEAD_DAYS = 90;
/** Feeds are re-downloaded at most this often (per server instance) unless a refresh is forced. */
const CACHE_TTL_MS = 2 * 60_000;
const FETCH_TIMEOUT_MS = 12_000;
const MAX_FEED_BYTES = 25 * 1024 * 1024;

const VIDEO_LINK_RE =
  /https?:\/\/(?:[\w-]+\.)*(?:meet\.google\.com|zoom\.us|teams\.microsoft\.com|teams\.live\.com|webex\.com|meet\.jit\.si|whereby\.com|gotomeet(?:ing)?\.com|chime\.aws)\/[^\s<>"'\\)]*/i;

/** Words that mark an event as interview-related when they appear in its title. */
const INTERVIEW_TITLE_RE =
  /\b(interviews?|round|r[1-4]|l[1-3]|hr|screening|technical|tech|discussion|assessment|coding|recruit\w*|hiring|managerial|telephonic|f2f|face[ -]to[ -]face|virtual)\b/i;

// ---------------------------------------------------------------------------
// Feed download + cache
// ---------------------------------------------------------------------------

type FeedResult = { ok: true; events: CalendarEvent[] } | { ok: false; message: string };

const feedCache = new Map<string, { at: number; result: FeedResult }>();

async function downloadFeed(url: string): Promise<FeedResult> {
  let res: Response;
  try {
    res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { Accept: "text/calendar, */*" },
    });
  } catch {
    return { ok: false, message: "Couldn't reach the calendar. Try refreshing in a minute." };
  }

  if (res.status === 404 || res.status === 401 || res.status === 403) {
    return {
      ok: false,
      message: "Calendar link stopped working (it may have been reset). Paste a new one in Profiles.",
    };
  }
  if (!res.ok) return { ok: false, message: `Calendar server error (${res.status}). Try again later.` };

  const length = Number(res.headers.get("content-length") ?? 0);
  if (length > MAX_FEED_BYTES) return { ok: false, message: "Calendar is too large to read." };

  const text = await res.text();
  if (!text.includes("BEGIN:VCALENDAR")) {
    return {
      ok: false,
      message: "That link isn't an iCal calendar. Use the \"Secret address in iCal format\".",
    };
  }
  return { ok: true, events: parseICal(text, APP_TIMEZONE) };
}

async function loadFeed(url: string, force: boolean): Promise<FeedResult> {
  const cached = feedCache.get(url);
  if (!force && cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.result;
  const result = await downloadFeed(url);
  feedCache.set(url, { at: Date.now(), result });
  return result;
}

// ---------------------------------------------------------------------------
// Classification
// ---------------------------------------------------------------------------

function findJoinUrl(e: CalendarEvent): string | null {
  if (e.conference) return e.conference;
  for (const field of [e.location, e.url, e.description]) {
    const match = field?.match(VIDEO_LINK_RE);
    if (match) return match[0];
  }
  return null;
}

function looksLikeInterview(e: CalendarEvent, joinUrl: string | null): boolean {
  if (joinUrl) return true;
  if (INTERVIEW_TITLE_RE.test(e.title)) return true;
  return /\binterview/i.test(e.description ?? "");
}

/** "YYYY-MM-DD" of an instant in the app's timezone. */
function dateInAppZone(ms: number): string {
  return todayISO(new Date(ms));
}

function dayStartMs(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return zonedTimeToUtc(y, m, d, 0, 0, 0, APP_TIMEZONE);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** All non-cancelled, timed events from today through the lookahead window, across every profile. */
export async function getUpcoming({ force = false } = {}): Promise<UpcomingData> {
  const today = todayISO();
  const windowStart = dayStartMs(today);
  const windowEnd = dayStartMs(addDays(today, LOOKAHEAD_DAYS + 1));

  const [profiles, overrides] = await Promise.all([
    prisma.profile.findMany({
      where: { calendarUrl: { not: null } },
      select: { id: true, calendarUrl: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.eventOverride.findMany({ select: { uid: true, show: true } }),
  ]);
  const overrideByUid = new Map(overrides.map((o) => [o.uid, o.show]));

  const results = await Promise.all(profiles.map((p) => loadFeed(p.calendarUrl!, force)));

  const errors: CalendarFeedError[] = [];
  const byKey = new Map<string, UpcomingEvent>();

  results.forEach((result, i) => {
    const profileId = profiles[i].id;
    if (!result.ok) {
      errors.push({ profileId, message: result.message });
      return;
    }
    for (const e of result.events) {
      if (e.cancelled || e.allDay) continue;
      if ((e.end ?? e.start) < windowStart || e.start >= windowEnd) continue;

      // The same invite can land in two accounts: merge it and list both profiles.
      const key = `${e.uid}|${e.start}`;
      const existing = byKey.get(key);
      if (existing) {
        if (!existing.profileIds.includes(profileId)) existing.profileIds.push(profileId);
        continue;
      }

      const joinUrl = findJoinUrl(e);
      byKey.set(key, {
        uid: e.uid,
        title: e.title,
        start: new Date(e.start).toISOString(),
        end: e.end === null ? null : new Date(e.end).toISOString(),
        date: dateInAppZone(e.start),
        joinUrl,
        location: e.location && !VIDEO_LINK_RE.test(e.location) ? e.location : null,
        organizer: e.organizer,
        profileIds: [profileId],
        detected: looksLikeInterview(e, joinUrl),
        override: overrideByUid.get(e.uid) ?? null,
      });
    }
  });

  const events = [...byKey.values()].sort((a, b) => a.start.localeCompare(b.start));
  return { today, connected: profiles.length, events, errors };
}

/**
 * Checks that a calendar link can be downloaded and parsed before it is saved.
 * Returns how many events lie in the upcoming window.
 */
export async function testCalendarUrl(url: string): Promise<number> {
  const result = await downloadFeed(url);
  if (!result.ok) throw new HttpError(400, result.message);
  feedCache.set(url, { at: Date.now(), result });

  const start = dayStartMs(todayISO());
  return result.events.filter((e) => !e.cancelled && !e.allDay && (e.end ?? e.start) >= start).length;
}

export async function setCalendarUrl(profileId: string, url: string | null): Promise<void> {
  const previous = await prisma.profile.findUnique({ where: { id: profileId }, select: { calendarUrl: true } });
  if (!previous) throw new HttpError(404, "Profile not found");
  await prisma.profile.update({ where: { id: profileId }, data: { calendarUrl: url } });
  if (previous.calendarUrl) feedCache.delete(previous.calendarUrl);
}

/** show = true: always list as interview; false: hide; null: back to automatic detection. */
export async function setEventOverride(uid: string, show: boolean | null): Promise<void> {
  if (show === null) {
    await prisma.eventOverride.deleteMany({ where: { uid } });
  } else {
    await prisma.eventOverride.upsert({ where: { uid }, create: { uid, show }, update: { show } });
  }
}
