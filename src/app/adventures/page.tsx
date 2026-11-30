import type { Metadata } from "next";
import PublicPage from "@/components/world/PublicPage";
import { AdventureCollection } from "@/components/world/Adventures";
import { readSections } from "@/lib/studio/server";
import { getAdventureTrips } from "@/lib/queries/adventures";

export const revalidate = 300;
export const metadata: Metadata = { title: "Adventures", description: "Adventure photos and videos from my trips." };

export default async function AdventuresPage() {
  const sections = await readSections();
  const trips = await getAdventureTrips(sections.adventures.content).catch(() => null);
  return <PublicPage title="Adventures" kicker="Photos and films from my adventures, trip by trip.">
    <AdventureCollection trips={trips}/>
  </PublicPage>;
}
