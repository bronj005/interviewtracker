import { z } from "zod";
import { PROFILE_COLORS } from "@/lib/colors";
import { NOTE_MAX_LENGTH } from "@/lib/constants";
import { isValidISODate } from "@/lib/dates";
import { METRIC_KEYS } from "@/lib/metrics";

const isoDate = z
  .string()
  .refine(isValidISODate, { message: "Date must be a valid YYYY-MM-DD value" });

const profileName = z
  .string()
  .trim()
  .min(1, "Name is required")
  .max(40, "Name must be 40 characters or less");

const profileColor = z.enum(PROFILE_COLORS, { message: "Pick a color from the palette" });

export const createProfileSchema = z.object({
  name: profileName,
  color: profileColor.optional(),
});

export const updateProfileSchema = z
  .object({ name: profileName.optional(), color: profileColor.optional() })
  .refine((v) => v.name !== undefined || v.color !== undefined, {
    message: "Nothing to update",
  });

export const adjustCountSchema = z.object({
  profileId: z.string().min(1, "profileId is required"),
  date: isoDate,
  metric: z.enum(METRIC_KEYS),
  delta: z
    .number()
    .int()
    .min(-50)
    .max(50)
    .refine((n) => n !== 0, { message: "delta cannot be 0" }),
});

export const saveNoteSchema = z.object({
  profileId: z.string().min(1, "profileId is required"),
  date: isoDate,
  note: z
    .string()
    .trim()
    .max(NOTE_MAX_LENGTH, `Note must be ${NOTE_MAX_LENGTH} characters or less`),
});

export const countsRangeSchema = z
  .object({ from: isoDate, to: isoDate })
  .refine((v) => v.from <= v.to, { message: "`from` must be on or before `to`" });

export type CreateProfileInput = z.infer<typeof createProfileSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type AdjustCountInput = z.infer<typeof adjustCountSchema>;
export type SaveNoteInput = z.infer<typeof saveNoteSchema>;

/** Calendar hosts the server is allowed to download feeds from. */
const CALENDAR_HOSTS = ["calendar.google.com", "outlook.office365.com", "outlook.live.com", "outlook.office.com"];

const calendarUrl = z
  .string()
  .trim()
  .min(1, "Paste the calendar link")
  .max(2000, "That link is too long")
  .transform((value) => value.replace(/^webcals?:\/\//i, "https://"))
  .refine(
    (value) => {
      try {
        const url = new URL(value);
        return (
          url.protocol === "https:" &&
          (CALENDAR_HOSTS.includes(url.hostname) || /(^|\.)icloud\.com$/.test(url.hostname))
        );
      } catch {
        return false;
      }
    },
    { message: "Paste the Google Calendar \"Secret address in iCal format\" (starts with https://calendar.google.com)" },
  );

export const setCalendarSchema = z.object({ url: calendarUrl.nullable() });

export const eventOverrideSchema = z.object({
  uid: z.string().min(1).max(1000),
  show: z.boolean().nullable(),
});
