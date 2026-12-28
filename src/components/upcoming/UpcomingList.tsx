"use client";

import { useEffect, useMemo, useState } from "react";
import { ALL_PROFILES, ProfileFilter } from "@/components/dashboard/ProfileFilter";
import { Box } from "@/components/ui/Box";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ErrorToast } from "@/components/ui/ErrorToast";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import {
  countShownOn,
  formatDayLabel,
  formatTime,
  isShown,
  SECTION_LABELS,
  sectionFor,
  type SectionKey,
} from "@/lib/upcoming";
import { addDays } from "@/lib/dates";
import type { Profile, UpcomingData, UpcomingEvent } from "@/types";

interface UpcomingListProps {
  profiles: Profile[];
  initialData: UpcomingData;
}

const SECTION_ORDER: SectionKey[] = ["today", "tomorrow", "week", "nextWeek", "later"];

export function UpcomingList({ profiles, initialData }: UpcomingListProps) {
  const [data, setData] = useState(initialData);
  const [filter, setFilter] = useState<string>(ALL_PROFILES);
  const [showAll, setShowAll] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set after mount so server and browser render the same markup.
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const profileById = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  const visible = useMemo(
    () =>
      data.events.filter(
        (e) => (showAll || isShown(e)) && (filter === ALL_PROFILES || e.profileIds.includes(filter)),
      ),
    [data.events, showAll, filter],
  );

  const sections = useMemo(() => {
    const map = new Map<SectionKey, UpcomingEvent[]>();
    for (const e of visible) {
      const key = sectionFor(e.date, data.today);
      map.set(key, [...(map.get(key) ?? []), e]);
    }
    return SECTION_ORDER.filter((k) => map.has(k)).map((k) => ({ key: k, events: map.get(k)! }));
  }, [visible, data.today]);

  async function refresh() {
    setRefreshing(true);
    try {
      setData(await api.getUpcoming(true));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRefreshing(false);
    }
  }

  async function setOverride(uid: string, show: boolean) {
    const previous = data;
    setData((d) => ({ ...d, events: d.events.map((e) => (e.uid === uid ? { ...e, override: show } : e)) }));
    try {
      await api.setEventOverride(uid, show);
    } catch (err) {
      setData(previous);
      setError((err as Error).message);
    }
  }

  const todayCount = countShownOn(data.events, data.today);
  const tomorrowCount = countShownOn(data.events, addDays(data.today, 1));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-black tracking-tight sm:text-2xl">Upcoming interviews</h1>
          <p className="text-sm text-ink-muted">
            Today <b className="text-ink">{todayCount}</b> · Tomorrow{" "}
            <b className="text-ink">{tomorrowCount}</b> · From {data.connected} calendar
            {data.connected === 1 ? "" : "s"}
          </p>
        </div>
        <Button onClick={refresh} disabled={refreshing || data.connected === 0}>
          {refreshing ? "Refreshing…" : "↻ Refresh"}
        </Button>
      </div>

      {data.connected === 0 ? (
        <Box className="p-6 text-center">
          <h2 className="text-lg font-black">No calendars connected</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-ink-muted">
            Paste each Gmail account&rsquo;s secret iCal link on its profile. Interviews then show up here
            automatically.
          </p>
          <ButtonLink href="/profiles" variant="primary" className="mt-4">
            Connect calendars
          </ButtonLink>
        </Box>
      ) : (
        <>
          <ProfileFilter profiles={profiles} value={filter} onChange={setFilter} />

          {data.errors.length > 0 && (
            <Box className="space-y-1 border-red-600 p-3 text-sm">
              {data.errors.map((err) => (
                <p key={err.profileId}>
                  <b>{profileById.get(err.profileId)?.name ?? "A profile"}:</b> {err.message}
                </p>
              ))}
            </Box>
          )}

          {sections.length === 0 ? (
            <p className="border-2 border-dashed border-ink-soft p-6 text-center text-sm text-ink-muted">
              No interviews coming up. 🎉
            </p>
          ) : (
            sections.map(({ key, events }) => (
              <Section
                key={key}
                title={SECTION_LABELS[key]}
                highlight={key === "tomorrow"}
                events={events}
                showDates={key !== "today" && key !== "tomorrow"}
                singleDate={key === "today" || key === "tomorrow" ? events[0].date : null}
                now={now}
                profileById={profileById}
                onOverride={setOverride}
              />
            ))
          )}

          <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-ink-muted">
            <input
              type="checkbox"
              checked={showAll}
              onChange={(e) => setShowAll(e.target.checked)}
              className="size-4 accent-current"
            />
            Show all calendar events (including personal and hidden ones)
          </label>
        </>
      )}

      <ErrorToast message={error} onDismiss={() => setError(null)} />
    </div>
  );
}

interface SectionProps {
  title: string;
  highlight: boolean;
  events: UpcomingEvent[];
  showDates: boolean;
  singleDate: string | null;
  now: number | null;
  profileById: Map<string, Profile>;
  onOverride: (uid: string, show: boolean) => void;
}

function Section({ title, highlight, events, showDates, singleDate, now, profileById, onOverride }: SectionProps) {
  const shownCount = events.filter(isShown).length;
  return (
    <section className="space-y-2">
      <h2 className="flex items-baseline gap-2">
        <span
          className={cn(
            "border-2 border-ink px-2 py-0.5 text-sm font-black uppercase tracking-wide",
            highlight ? "bg-amber-300 text-neutral-900" : "bg-ink text-surface",
          )}
        >
          {title}
        </span>
        {singleDate && <span className="text-sm font-semibold text-ink-muted">{formatDayLabel(singleDate)}</span>}
        <span className="ml-auto text-xs font-semibold text-ink-muted">
          {shownCount} interview{shownCount === 1 ? "" : "s"}
        </span>
      </h2>
      <Box>
        <ul>
          {events.map((e, i) => (
            <EventRow
              key={`${e.uid}|${e.start}`}
              event={e}
              first={i === 0}
              showDate={showDates}
              now={now}
              profileById={profileById}
              onOverride={onOverride}
            />
          ))}
        </ul>
      </Box>
    </section>
  );
}

interface EventRowProps {
  event: UpcomingEvent;
  first: boolean;
  showDate: boolean;
  now: number | null;
  profileById: Map<string, Profile>;
  onOverride: (uid: string, show: boolean) => void;
}

function EventRow({ event: e, first, showDate, now, profileById, onOverride }: EventRowProps) {
  const shown = isShown(e);
  const endMs = new Date(e.end ?? e.start).getTime();
  const ended = now !== null && endMs < now;
  const live = now !== null && !ended && new Date(e.start).getTime() <= now;

  return (
    <li
      className={cn(
        "flex flex-col gap-2 p-3 sm:flex-row sm:items-center",
        !first && "border-t-2 border-ink-soft",
        (!shown || ended) && "opacity-55",
      )}
    >
      <div className="w-full shrink-0 sm:w-32">
        {showDate && <div className="text-xs font-bold text-ink-muted">{formatDayLabel(e.date)}</div>}
        <div className="font-black tabular-nums">
          {formatTime(e.start)}
          {e.end && <span className="text-xs font-semibold text-ink-muted"> – {formatTime(e.end)}</span>}
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-bold break-words">{e.title}</span>
          {live && (
            <span className="border-2 border-red-600 bg-red-600 px-1.5 text-[11px] font-black uppercase text-white">
              Now
            </span>
          )}
          {ended && <span className="text-[11px] font-bold uppercase text-ink-muted">Done</span>}
          {!shown && (
            <span className="text-[11px] font-bold uppercase text-ink-muted">
              {e.override === false ? "Hidden" : "Not an interview?"}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
          {e.profileIds.map((id) => {
            const p = profileById.get(id);
            return p ? (
              <span key={id} className="flex items-center gap-1 border border-ink px-1.5 py-0.5 font-semibold text-ink">
                <span className="size-2 border border-ink" style={{ backgroundColor: p.color }} />
                {p.name}
              </span>
            ) : null;
          })}
          {e.organizer && <span className="truncate">· {e.organizer}</span>}
          {e.location && <span className="truncate">· {e.location}</span>}
        </div>
      </div>

      <div className="flex shrink-0 gap-2">
        {e.joinUrl && !ended && (
          <a
            href={e.joinUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center border-2 border-ink bg-emerald-500 px-3 text-xs font-black text-neutral-900 shadow-[2px_2px_0_0_var(--shadow)] hover:bg-emerald-400"
          >
            Join
          </a>
        )}
        {shown ? (
          <Button variant="ghost" className="h-8 text-xs" onClick={() => onOverride(e.uid, false)}>
            Hide
          </Button>
        ) : (
          <Button className="h-8 text-xs" onClick={() => onOverride(e.uid, true)}>
            Show as interview
          </Button>
        )}
      </div>
    </li>
  );
}
