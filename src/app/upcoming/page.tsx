import type { Metadata } from "next";
import { UpcomingList } from "@/components/upcoming/UpcomingList";
import { getUpcoming } from "@/server/calendar";
import { listProfiles } from "@/server/profiles";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Upcoming · Interview Tracker" };

export default async function UpcomingPage() {
  const [profiles, data] = await Promise.all([listProfiles(), getUpcoming()]);
  return <UpcomingList profiles={profiles} initialData={data} />;
}
