/**
 * Minimal iCalendar (RFC 5545) reader for Google / Outlook "secret address" feeds.
 *
 * Handles what those feeds actually contain: folded lines, escaped text, UTC / TZID /
 * floating / all-day dates, cancelled events and moved instances (RECURRENCE-ID).
 * Repeating events (RRULE) are not expanded: only their first occurrence is read.
 * Interviews are one-off invites, so this keeps the parser small and dependency-free.
 */

export interface CalendarEvent {
  uid: string;
  title: string;
  /** Epoch milliseconds (UTC). */
  start: number;
  end: number | null;
  allDay: boolean;
  location: string | null;
  description: string | null;
  url: string | null;
  /** Google Meet link Google attaches as X-GOOGLE-CONFERENCE. */
  conference: string | null;
  organizer: string | null;
  cancelled: boolean;
}

interface Property {
  name: string;
  params: Record<string, string>;
  value: string;
}

function parseLine(line: string): Property | null {
  // The value starts at the first ':' that is not inside a quoted parameter value.
  let inQuotes = false;
  let colon = -1;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === ":" && !inQuotes) {
      colon = i;
      break;
    }
  }
  if (colon < 0) return null;

  const [rawName, ...rawParams] = line.slice(0, colon).split(";");
  const params: Record<string, string> = {};
  for (const p of rawParams) {
    const eq = p.indexOf("=");
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, "");
  }
  return { name: rawName.toUpperCase(), params, value: line.slice(colon + 1) };
}

function unescapeText(value: string): string {
  return value.replace(/\\([\\;,nN])/g, (_, ch: string) => (ch === "n" || ch === "N" ? "\n" : ch));
}

const offsetFormatters = new Map<string, Intl.DateTimeFormat>();

/** Offset of `timeZone` from UTC at instant `utcMs`, in milliseconds. Throws on unknown zones. */
function zoneOffset(utcMs: number, timeZone: string): number {
  let fmt = offsetFormatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    offsetFormatters.set(timeZone, fmt);
  }
  const parts: Record<string, number> = {};
  for (const { type, value } of fmt.formatToParts(new Date(utcMs))) parts[type] = Number(value);
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/** Converts a wall-clock time in `timeZone` to epoch milliseconds. */
export function zonedTimeToUtc(
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  s: number,
  timeZone: string,
): number {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  const first = guess - zoneOffset(guess, timeZone);
  // A second pass corrects the rare case where the guess sits across a DST change.
  return guess - zoneOffset(first, timeZone);
}

const DATE_RE = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/;

function parseDate(prop: Property, fallbackZone: string): { ms: number; allDay: boolean } | null {
  const m = DATE_RE.exec(prop.value.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];

  if (m[4] === undefined) {
    return { ms: zonedTimeToUtc(y, mo, d, 0, 0, 0, fallbackZone), allDay: true };
  }
  const [h, mi, s] = [Number(m[4]), Number(m[5]), Number(m[6])];
  if (m[7]) return { ms: Date.UTC(y, mo - 1, d, h, mi, s), allDay: false };

  const zone = prop.params.TZID;
  if (zone) {
    try {
      return { ms: zonedTimeToUtc(y, mo, d, h, mi, s, zone), allDay: false };
    } catch {
      // Non-IANA zone name (e.g. Outlook's "India Standard Time"); use the app's zone.
    }
  }
  return { ms: zonedTimeToUtc(y, mo, d, h, mi, s, fallbackZone), allDay: false };
}

const DURATION_RE = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/;

function parseDuration(value: string): number | null {
  const m = DURATION_RE.exec(value.trim());
  if (!m) return null;
  const [w, d, h, mi, s] = m.slice(2).map((v) => Number(v ?? 0));
  const ms = ((((w * 7 + d) * 24 + h) * 60 + mi) * 60 + s) * 1000;
  return m[1] === "-" ? -ms : ms;
}

/** Parses every VEVENT in an iCal document. `fallbackZone` is used for floating times. */
export function parseICal(text: string, fallbackZone: string): CalendarEvent[] {
  const lines = text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const events: CalendarEvent[] = [];

  let current: Record<string, Property> | null = null;
  let nested = 0; // depth of components inside the VEVENT (e.g. VALARM)

  for (const line of lines) {
    if (!line) continue;
    const prop = parseLine(line);
    if (!prop) continue;

    if (prop.name === "BEGIN") {
      if (prop.value.toUpperCase() === "VEVENT" && !current) current = {};
      else if (current) nested++;
      continue;
    }
    if (prop.name === "END") {
      if (current && nested > 0) nested--;
      else if (current && prop.value.toUpperCase() === "VEVENT") {
        const event = toEvent(current, fallbackZone);
        if (event) events.push(event);
        current = null;
      }
      continue;
    }
    if (current && nested === 0 && !(prop.name in current)) current[prop.name] = prop;
  }
  return events;
}

function toEvent(props: Record<string, Property>, fallbackZone: string): CalendarEvent | null {
  const startProp = props.DTSTART;
  if (!startProp) return null;
  const start = parseDate(startProp, fallbackZone);
  if (!start) return null;

  let end: number | null = null;
  if (props.DTEND) end = parseDate(props.DTEND, fallbackZone)?.ms ?? null;
  else if (props.DURATION) {
    const dur = parseDuration(props.DURATION.value);
    if (dur !== null) end = start.ms + dur;
  }

  const text = (name: string) => {
    const value = props[name]?.value;
    return value ? unescapeText(value).trim() || null : null;
  };

  const organizer = props.ORGANIZER;
  const organizerName =
    organizer?.params.CN?.trim() || organizer?.value.replace(/^mailto:/i, "").trim() || null;

  return {
    uid: props.UID?.value.trim() || `${start.ms}-${text("SUMMARY") ?? ""}`,
    title: text("SUMMARY") ?? "(No title)",
    start: start.ms,
    end,
    allDay: start.allDay,
    location: text("LOCATION"),
    description: text("DESCRIPTION"),
    url: props.URL?.value.trim() || null,
    conference: props["X-GOOGLE-CONFERENCE"]?.value.trim() || null,
    organizer: organizerName,
    cancelled: props.STATUS?.value.trim().toUpperCase() === "CANCELLED",
  };
}
