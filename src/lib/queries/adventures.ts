import prisma from "../prisma";
import { adventureTrip } from "../public-trips/adventures";
import type { SectionContent } from "../studio/sections";

/** Fetch publication metadata without reading private records, GPS tracks or inline originals. */
export async function getAdventureTrips(content: SectionContent) {
  const choices = content.mode === "curated" ? content.items : [];
  const slugs = [...new Set(choices.flatMap(item => item.tripSlug ? [item.tripSlug] : []))];
  const [trips, photos] = await Promise.all([
    prisma.$queryRaw<{slug: string; title: string; publication: unknown}[]>`
      SELECT "slug", "title", "routeData"->'publication' AS "publication" FROM "Trip"
      WHERE "slug" = ANY(${slugs}::text[]) OR "routeData"->'publication'->'media' @> '[{"adventure":true}]'::jsonb
      ORDER BY "startDate" DESC NULLS LAST, "createdAt" DESC, "slug" ASC`,
    slugs.length ? prisma.$queryRaw<{slug: string; id: string; url: string}[]>`
      SELECT t."slug", p."id", CASE WHEN p."url" LIKE 'data:image/%' THEN '/api/public/studio-photo/'||p."id"
        ELSE p."url" END AS url FROM "Photo" p JOIN "Trip" t ON t."id"=p."tripId"
      WHERE t."slug" = ANY(${slugs}::text[])` : [],
  ]);
  return trips.flatMap(trip => adventureTrip(trip.slug, trip.title, trip.publication, choices,
    photos.filter(photo => photo.slug === trip.slug)) ?? []);
}
