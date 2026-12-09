export type ShelfView = "spine" | "cover" | "stack" | "catalogue";

export function shelfRows<T>(items: T[], available: number, size: (item: T) => number, gap: number, bookend = 0) {
  const rows: T[][] = [];
  let row: T[] = [];
  let used = 0;
  for (const item of items) {
    const width = size(item);
    if (row.length && used + gap + width + bookend > available) {
      rows.push(row);
      row = [];
      used = 0;
    }
    used += (row.length ? gap : 0) + width;
    row.push(item);
  }
  if (row.length) rows.push(row);
  return rows;
}

export function shelfStacks<T>(items: T[], height: number, thickness: (item: T) => number) {
  return shelfRows(items, height, thickness, 2);
}

export function reorderShelf(ids: string[], moving: string, target: string, after: boolean) {
  if (moving === target || !ids.includes(moving) || !ids.includes(target)) return ids;
  const next = ids.filter((id) => id !== moving);
  next.splice(next.indexOf(target) + (after ? 1 : 0), 0, moving);
  return next;
}

export function readShelfOrders(): Record<string, string[]> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem("bookverse-shelf-order-v1") ?? "{}");
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {};
    return Object.fromEntries(Object.entries(stored).filter(([, ids]) => Array.isArray(ids) && ids.every((id) => typeof id === "string")));
  } catch { return {}; }
}

export function saveShelfOrders(value: Record<string, string[]>) {
  try { localStorage.setItem("bookverse-shelf-order-v1", JSON.stringify(value)); }
  catch { /* Reordering remains available for this visit when browser storage is disabled. */ }
}
