import type { PublicMediaCatalog } from "../r2/types";
import { publishedTripMedia } from "./detail";
import { publicAsset, type SceneItem } from "../studio/sections";

export interface AdventureTrip {
  slug: string;
  title: string;
  href?: string;
  moments: { id: string; url: string; kind: "photo" | "video"; place: string; poster?: string }[];
}

/** Resolve choices against the current trip so removed or unpublished media cannot reappear. */
export function adventureTrip(slug: string, title: string, publication: unknown, choices: SceneItem[] = [],
  photos: { id: string; url: string }[] = []): AdventureTrip | null {
  const approved = publishedTripMedia({ publication }).filter(item => publicAsset(item.url));
  const marked = approved.filter(item => item.adventure === true);
  const candidates = new Map([
    ...photos.filter(photo => publicAsset(photo.url)).map(photo => ({
      id: `photo-${photo.id}`, url: photo.url, kind: "photo" as const, place: "",
    })), ...approved,
  ].map(item => [item.url, item] as const));
  const selected = choices.flatMap(choice => {
    const item = choice.tripSlug === slug && choice.src ? candidates.get(choice.src) : undefined;
    return item && item.kind === choice.kind ? [item] : [];
  });
  const moments = [...new Map([...selected, ...marked].map(item => [item.url, item])).values()].map(item => ({
    id: item.id, url: item.url, kind: item.kind, place: item.place === "Unassigned" ? "" : item.place,
    ...("poster" in item && publicAsset(item.poster) ? { poster: item.poster } : {}),
  }));
  return moments.length ? { slug, title, href: `/trips/${encodeURIComponent(slug)}`, moments } : null;
}

/** The visitor's explicitly opened public catalog can also supply adventure photos and films. */
export function withAdventureCatalog(trips: AdventureTrip[], catalog: PublicMediaCatalog | null) {
  if (!catalog) return trips;
  const groups = new Map(trips.map(trip => [trip.slug, { ...trip, moments: [...trip.moments] }]));
  for (const item of catalog.items) {
    const name = item.collection.trim();
    if (!name || !item.tags.some(tag => tag.trim().toLowerCase() === "adventure")) continue;
    const key = groups.has(name) ? name : `catalog:${name}`;
    const group: AdventureTrip = groups.get(key) ?? {slug:key, title:name, moments:[]};
    if (group.moments.some(moment => moment.url === item.url)) continue;
    group.moments.push({id:`catalog-${item.id}`, url:item.url, place:item.title, poster:item.thumbnailUrl,
      kind:item.mimeType.startsWith("video/") ? "video" : "photo"});
    groups.set(key, group);
  }
  return [...groups.values()];
}
