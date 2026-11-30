type Entry = Record<string, unknown> & { id: string };
const isEntry = (item: unknown): item is Entry =>
  !!item && typeof item === "object" && "id" in item && typeof item.id === "string";

/** Older clients omit Adventure when republishing. Only an explicit change clears the tag. */
export function mergeTripPublication(previous: unknown, incoming: unknown[], append: boolean): unknown[] {
  const saved = new Map<string, Entry>((Array.isArray(previous) ? previous : [])
    .filter(isEntry).map(item => [item.id, item]));
  const result = append ? new Map(saved) : new Map<string, Entry>();
  for (const item of incoming.filter(isEntry)) {
    const keepAdventure = item.adventure === undefined && saved.get(item.id)?.adventure === true;
    result.set(item.id, keepAdventure ? { ...item, adventure: true } : item);
  }
  if (result.size > 250) throw new RangeError("PUBLIC_MEDIA_LIMIT");
  return [...result.values()];
}
