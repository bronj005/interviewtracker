export type MetricKey = "calls" | "round1" | "round2" | "round3";

export type MetricValues = Record<MetricKey, number>;

export interface Profile {
  id: string;
  name: string;
  color: string;
}

export interface ProfileWithTotals extends Profile {
  totals: MetricValues;
}

/** What the Profiles page needs: totals plus whether a calendar link is saved (never the link). */
export interface ProfileSettings extends ProfileWithTotals {
  hasCalendar: boolean;
}

export interface DailyCount extends MetricValues {
  profileId: string;
  /** "YYYY-MM-DD" */
  date: string;
  note: string | null;
}

/** A calendar event shown on the Upcoming page (calendar links themselves never reach the browser). */
export interface UpcomingEvent {
  /** iCal UID: the key used to hide / force-show an event. */
  uid: string;
  title: string;
  /** ISO timestamps (UTC). */
  start: string;
  end: string | null;
  /** Day of the start in the app's timezone, "YYYY-MM-DD". */
  date: string;
  joinUrl: string | null;
  location: string | null;
  organizer: string | null;
  /** Profiles whose calendar contains this event (the same invite can reach two accounts). */
  profileIds: string[];
  /** Auto-detected as an interview (video link or interview words in the title). */
  detected: boolean;
  /** Manual correction: true = always show, false = hidden, null = none. */
  override: boolean | null;
}

export interface CalendarFeedError {
  profileId: string;
  message: string;
}

export interface UpcomingData {
  /** Today in the app's timezone, "YYYY-MM-DD". */
  today: string;
  /** How many profiles have a calendar link. */
  connected: number;
  events: UpcomingEvent[];
  errors: CalendarFeedError[];
}
