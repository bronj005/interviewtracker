"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { addDays } from "@/lib/dates";
import { countShownOn, formatDayLabel, formatTime, isShown } from "@/lib/upcoming";
import type { UpcomingData } from "@/types";

/** One-line "Today 2 · Tomorrow 3 · Next: …" strip linking to the Upcoming page. */
export function UpcomingBanner() {
  const [data, setData] = useState<UpcomingData | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api
      .getUpcoming()
      .then((d) => {
        if (!cancelled) {
          setData(d);
          setNow(Date.now());
        }
      })
      .catch(() => {
        /* the banner is optional: stay hidden on errors */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!data || data.connected === 0) return null;

  const next = data.events.find((e) => isShown(e) && new Date(e.end ?? e.start).getTime() >= now);

  return (
    <Link
      href="/upcoming"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 border-2 border-ink bg-amber-100 px-3 py-2 text-sm text-neutral-900 shadow-[3px_3px_0_0_var(--shadow)] hover:bg-amber-200 dark:bg-amber-950 dark:text-amber-100 dark:hover:bg-amber-900"
    >
      <span className="font-black">
        <span aria-hidden="true">📅</span> Today {countShownOn(data.events, data.today)} · Tomorrow{" "}
        {countShownOn(data.events, addDays(data.today, 1))}
      </span>
      {next && (
        <span className="min-w-0 truncate">
          Next: {next.date === data.today ? "" : `${formatDayLabel(next.date)}, `}
          {formatTime(next.start)} · {next.title}
        </span>
      )}
      <span className="ml-auto font-bold">See all →</span>
    </Link>
  );
}
