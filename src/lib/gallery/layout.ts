import type { GalleryAsset } from "./types";
export interface GalleryPlacement {
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface GalleryDateHeading {
  key: string;
  label: string;
  y: number;
  indices: number[];
}
export function galleryDay(timestamp: number) {
  const d = new Date(timestamp);
  return Number.isFinite(d.getTime())
    ? `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
    : "unknown";
}
/** Lay out each day in reading order using the selected column count. */
export function galleryLayout(
  items: GalleryAsset[],
  width: number,
  columns: number,
  gap: number,
  groupDates = false,
) {
  const usable = Number.isFinite(width) ? Math.max(1, width) : 1,
    count = Math.max(
      2,
      Math.min(6, Number.isFinite(columns) ? Math.round(columns) : 4),
    ),
    gutter = Math.max(
      0,
      Math.min(Number.isFinite(gap) ? gap : 0, usable / (count * 2)),
    ),
    columnWidth = (usable - gutter * (count - 1)) / count,
    placements: GalleryPlacement[] = [],
    headers: GalleryDateHeading[] = [];
  let y = 0,
    start = 0;
  while (start < items.length) {
    let end = start + 1;
    const day = galleryDay(items[start].date);
    if (groupDates)
      while (end < items.length && galleryDay(items[end].date) === day) end++;
    else end = items.length;
    if (groupDates) {
      if (start) y += 20;
      const date = new Date(items[start].date);
      headers.push({
        key: day + ":" + start,
        label:
          day === "unknown"
            ? "Undated"
            : date.toLocaleDateString(undefined, {
                weekday: "short",
                month: "long",
                day: "numeric",
                year: "numeric",
              }),
        y,
        indices: Array.from({ length: end - start }, (_, i) => start + i),
      });
      y += 44;
    }
    const step = columnWidth + gutter;
    for (let i = start; i < end; i++) {
      const offset = i - start;
      placements.push({
        index: i,
        x: (offset % count) * step,
        y: y + Math.floor(offset / count) * step,
        width: columnWidth,
        height: columnWidth,
      });
    }
    y += Math.ceil((end - start) / count) * step - gutter;
    start = end;
  }
  return { placements, headers, height: Math.max(0, y) };
}
