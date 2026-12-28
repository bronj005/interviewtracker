import { addDays, APP_TIMEZONE, parseISODate } from "@/lib/dates";
import type { UpcomingEvent } from "@/types";

/** Listed as an interview: forced on, or auto-detected and not hidden. */
export function isShown(e: UpcomingEvent): boolean {
  return e.override === true || (e.override === null && e.detected);
}

const timeFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: APP_TIMEZONE,
  hour: "numeric",
  minute: "2-digit",
});

/** e.g. "10:00 AM" in the app's timezone (identical on server and browser). */
export function formatTime(iso: string): string {
  return timeFormat.format(new Date(iso));
}

/** e.g. "Tue, 29 Dec" */
export function formatDayLabel(date: string): string {
  return parseISODate(date).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

export type SectionKey = "today" | "tomorrow" | "week" | "nextWeek" | "later";

export const SECTION_LABELS: Record<SectionKey, string> = {
  today: "Today",
  tomorrow: "Tomorrow",
  week: "Later this week",
  nextWeek: "Next week",
  later: "Later",
};

export function sectionFor(date: string, today: string): SectionKey {
  if (date <= today) return "today";
  if (date === addDays(today, 1)) return "tomorrow";
  const dow = (parseISODate(today).getDay() + 6) % 7; // Monday = 0
  const sunday = addDays(today, 6 - dow);
  if (date <= sunday) return "week";
  if (date <= addDays(sunday, 7)) return "nextWeek";
  return "later";
}

export function countShownOn(events: UpcomingEvent[], date: string): number {
  return events.filter((e) => e.date === date && isShown(e)).length;
}
