type ReadingArrival = { bookId: string; readerIds: string[] };

const storageKey = "bookverse-reading-arrivals";
export const readingArrivalEvent = "bookverse-reading-arrival";
let pending: ReadingArrival[] = [];

export function pendingReadingArrivals(): ReadingArrival[] {
  try {
    const saved = sessionStorage.getItem(storageKey);
    const arrivals = saved ? JSON.parse(saved) : undefined;
    if (Array.isArray(arrivals)) pending = arrivals.filter((entry): entry is ReadingArrival =>
      typeof entry?.bookId === "string" && Array.isArray(entry.readerIds));
  } catch { /* Keep the handoff in memory if storage is unavailable. */ }
  return pending;
}

function saveArrivals(arrivals: ReadingArrival[]) {
  pending = arrivals;
  try { sessionStorage.setItem(storageKey, JSON.stringify(arrivals)); }
  catch { /* The current tab can still use the in-memory handoff. */ }
}

export function queueReadingArrival(bookId: string, readerIds: string[]) {
  const arrivals = pendingReadingArrivals();
  const existing = arrivals.find((entry) => entry.bookId === bookId);
  saveArrivals([
    { bookId, readerIds: Array.from(new Set([...readerIds, ...(existing?.readerIds ?? [])])) },
    ...arrivals.filter((entry) => entry.bookId !== bookId),
  ]);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(readingArrivalEvent));
}

export function finishReadingArrival(bookId: string) {
  saveArrivals(pendingReadingArrivals().filter((entry) => entry.bookId !== bookId));
}
