export const rouletteModes = [
  ["surprise", "Surprise Me"],
  ["forgotten", "Forgotten Stories"],
  ["priority", "Priority Pick"],
  ["quick", "Quick Escape"],
  ["together", "Read Together"],
  ["genre", "Genre Roulette"],
] as const;

export type RouletteMode = typeof rouletteModes[number][0];
export type WishPriority = "next" | "soon" | "someday";
export type RouletteEntry = {
  id: string;
  book: { pageCount?: number | null; genre?: string | null };
  wishes: readonly { readerId: string; priority: WishPriority; addedAt: number }[];
};
export type RouletteSettings = {
  readerId?: string;
  household: readonly string[];
  priority: string;
  mode: RouletteMode;
  pageLimit: number;
  genre: string;
};

const priorityWeight: Record<WishPriority, number> = { next: 6, soon: 3, someday: 1 };
const month = 30 * 24 * 60 * 60 * 1000;
export const knownPageCount = (pages?: number | null) => typeof pages === "number" && Number.isFinite(pages) && pages > 0;
export const genreKey = (genre?: string | null) => genre?.trim().toLocaleLowerCase() ?? "";

export function roulettePool<T extends RouletteEntry>(entries: readonly T[], settings: RouletteSettings, now = Date.now()) {
  const { readerId, household, priority, mode, pageLimit, genre } = settings;
  let missingPages = 0;
  let missingGenres = 0;
  const eligible = entries.flatMap((entry) => {
    const wish = entry.wishes.find((wish) => wish.readerId === readerId);
    if (!wish || (priority !== "all" && wish.priority !== priority)) return [];
    if (mode === "quick") {
      if (!knownPageCount(entry.book.pageCount)) { missingPages++; return []; }
      if (!Number.isInteger(pageLimit) || pageLimit < 1 || entry.book.pageCount! >= pageLimit) return [];
    }
    if (mode === "genre") {
      const match = genreKey(entry.book.genre);
      if (!match) { missingGenres++; return []; }
      if (!genre || match !== genreKey(genre)) return [];
    }
    if (mode === "together" && (household.length < 2 || !household.every((id) => entry.wishes.some((wish) => wish.readerId === id)))) return [];
    const age = Number.isFinite(wish.addedAt) && wish.addedAt > 0 ? Math.max(0, (now - wish.addedAt) / month) : 0;
    const weight = mode === "forgotten" ? 1 + Math.min(age, 36)
      : mode === "priority" ? priorityWeight[wish.priority] ?? 1 : 1;
    return [{ entry, weight }];
  });
  return { eligible, missingPages, missingGenres };
}

export function drawBook<T extends RouletteEntry>(
  eligible: readonly { entry: T; weight: number }[],
  history: readonly string[],
  random = Math.random,
) {
  const seen = new Set(history);
  const unused = eligible.filter(({ entry }) => !seen.has(entry.id));
  const last = history[history.length - 1];
  const alternatives = eligible.filter(({ entry }) => entry.id !== last);
  const pool = unused.length ? unused : alternatives.length ? alternatives : eligible;
  if (!pool.length) return undefined;
  let point = random() * pool.reduce((total, candidate) => total + candidate.weight, 0);
  for (const candidate of pool) {
    point -= candidate.weight;
    if (point < 0) return candidate.entry;
  }
  return pool[pool.length - 1].entry;
}

const wrap = (value: number, period: number) => ((value % period) + period) % period;

export function frontBookIndex(turn: number, size: number) {
  return size ? wrap(Math.round(turn), size) : -1;
}

export function landingTurn(current: number, winnerIndex: number, size: number, laps = 3) {
  if (!size || winnerIndex < 0 || winnerIndex >= size) return undefined;
  const next = Math.ceil(current);
  return next + wrap(winnerIndex - next, size) + laps * size;
}
