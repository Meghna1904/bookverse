export type ReadingPaceInterval = {
  dayKey: string;
  days: number | null;
  pages: number;
  share: number | null;
  dailyPages: number;
  fromDay: string | null;
  cumulativePages: number;
  cumulativeShare: number | null;
};

const DAY_MS = 86_400_000;
export const dayNumber = (key: string) => Date.parse(`${key}T00:00:00Z`) / DAY_MS;
export const offsetDay = (key: string, days: number) =>
  new Date((dayNumber(key) + days) * DAY_MS).toISOString().slice(0, 10);

export function sessionPageCounts({ pages, dailyPages, completionPages }: {
  pages: number; dailyPages?: number | null; completionPages?: number | null;
}) {
  const credited = Math.min(pages, Math.max(0, completionPages ?? 0));
  const recorded = pages - credited;
  const daily = Math.min(recorded, Math.max(0, dailyPages ?? 0));
  return { credited, recorded, daily, checkpoint: recorded - daily };
}

export function readingPace(
  sessions: { dayKey: string; pages: number; dailyPages?: number | null; completionPages?: number | null }[],
  startDay: string | null,
  finishDay: string,
  pageCount: number | null,
): ReadingPaceInterval[] {
  const pagesByDay = new Map<string, { pages: number; dailyPages: number }>();
  for (const session of sessions) {
    const { dayKey } = session;
    const { recorded, daily } = sessionPageCounts(session);
    if (!Number.isFinite(recorded) || recorded <= 0 || !Number.isFinite(dayNumber(dayKey)) || dayKey > finishDay) continue;
    if (startDay && dayKey < startDay) continue;
    const day = pagesByDay.get(dayKey) ?? { pages: 0, dailyPages: 0 };
    day.pages += recorded;
    day.dailyPages += daily;
    pagesByDay.set(dayKey, day);
  }

  const dates = [...pagesByDay].sort(([a], [b]) => a.localeCompare(b));
  const loggedPages = dates.reduce((sum, [, entry]) => sum + entry.pages, 0);
  const canShowPercent = pageCount !== null && pageCount > 0 && loggedPages <= pageCount;
  let previousCheckpoint: string | null = null;
  let cumulativePages = 0;
  return dates.map(([dayKey, { pages, dailyPages }]) => {
    const fromDay = pages === dailyPages ? dayKey : previousCheckpoint
      ? offsetDay(previousCheckpoint, 1)
      : dates.length > 1 ? startDay : null;
    const days = fromDay ? dayNumber(dayKey) - dayNumber(fromDay) + 1 : null;
    if (pages > dailyPages) previousCheckpoint = dayKey;
    cumulativePages += pages;
    return {
      dayKey, days, pages, dailyPages, fromDay, cumulativePages,
      share: canShowPercent ? pages / pageCount : null,
      cumulativeShare: canShowPercent ? cumulativePages / pageCount : null,
    };
  });
}

export function readingInsights(intervals: ReadingPaceInterval[], finishedDay: string | null) {
  const insights: { title: string; detail: string; day: string }[] = [];
  const first = intervals[0];
  const last = intervals[intervals.length - 1];
  if (!first || !last || intervals.length < 2) return insights;
  const format = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, {
    month: "short", day: "numeric",
  });

  if (finishedDay && last.cumulativeShare !== null && dayNumber(finishedDay) - dayNumber(first.dayKey) >= 3) {
    const windowStart = offsetDay(finishedDay, -2);
    const finalShare = intervals.reduce((total, interval) => {
      if (interval.dayKey < windowStart || interval.dayKey > finishedDay) return total;
      const verifiedFraction = interval.fromDay && interval.fromDay >= windowStart
        ? 1 : interval.dailyPages / interval.pages;
      return total + (interval.share ?? 0) * verifiedFraction;
    }, 0);
    if (finalShare >= 0.1) insights.push({
      title: "Final sprint",
      detail: `At least ${Math.round(finalShare * 100)}% of the book was logged in the final 3 days.`,
      day: last.dayKey,
    });
  }

  const bounded = intervals.filter((entry) => entry.days !== null);
  const pace = (entry: ReadingPaceInterval) => entry.pages / (entry.days ?? 1);
  const rates = bounded.map(pace).sort((a, b) => a - b);
  const middle = Math.floor(rates.length / 2);
  const median = rates.length % 2 ? rates[middle] : (rates[middle - 1] + rates[middle]) / 2;
  const slow = bounded.filter((entry) => (entry.days ?? 0) > 1 && pace(entry) < median * 0.6)
    .reduce<ReadingPaceInterval | null>((slowest, entry) => !slowest || pace(entry) < pace(slowest) ? entry : slowest, null);
  const burst = bounded.reduce<ReadingPaceInterval | null>(
    (fastest, entry) => !fastest || pace(entry) > pace(fastest) ? entry : fastest, null,
  );
  if (burst && bounded.length > 1) insights.push({
    title: "Fastest recorded stretch",
    detail: `${burst.share === null ? `${burst.pages} pages` : `${Math.round(burst.share * 100)}% of the book`} over ${burst.days} ${burst.days === 1 ? "day" : "days"}, through ${format(burst.dayKey)}.`,
    day: burst.dayKey,
  });

  let gap = 0;
  let gapEnd: ReadingPaceInterval | undefined;
  let turn: ReadingPaceInterval | undefined;
  let acceleration = 0;
  for (let index = 1; index < intervals.length; index += 1) {
    const before = intervals[index - 1];
    const after = intervals[index];
    const distance = dayNumber(after.dayKey) - dayNumber(before.dayKey) - 1;
    if (distance > gap) { gap = distance; gapEnd = after; }
    if (!before.days || !after.days || !after.fromDay || after.fromDay <= before.dayKey) continue;
    const gain = pace(after) - pace(before);
    if (pace(after) >= pace(before) * 1.5 && gain > acceleration) {
      acceleration = gain;
      turn = after;
    }
  }
  if (slow && bounded.length >= 3) insights.push({
    title: "Slow stretch",
    detail: `${slow.pages} pages across ${slow.days} days through ${format(slow.dayKey)}.`,
    day: slow.dayKey,
  });
  if (gapEnd && gap >= 1) insights.push({
    title: "Longest gap between logs",
    detail: `${gap} ${gap === 1 ? "day" : "days"} without an update before ${format(gapEnd.dayKey)}.`,
    day: gapEnd.dayKey,
  });
  if (turn) insights.push({
    title: "Turning point",
    detail: `Logged pace rose to ${Math.round(pace(turn))} pages per day by ${format(turn.dayKey)}.`,
    day: turn.dayKey,
  });
  return insights;
}

export function readingPhases(intervals: ReadingPaceInterval[], start: string | null) {
  const first = intervals[0];
  const last = intervals[intervals.length - 1];
  if (!first?.share || last?.cumulativeShare == null) return [];
  const pageCount = Math.round(first.pages / first.share);
  const boundary = (share: number) => intervals.find((entry) => (entry.cumulativeShare ?? 0) + Number.EPSILON >= share);

  return [
    { label: "First 25%", from: 0, to: .25 },
    { label: "Middle 50%", from: .25, to: .75 },
    { label: "Final 25%", from: .75, to: 1 },
  ].map(({ label, from, to }) => {
    const previous = from > 0 ? boundary(from) : undefined;
    const end = boundary(to);
    const fromEarliest = previous?.fromDay ?? (from === 0 ? start : null);
    const fromLatest = previous?.dayKey ?? (from === 0 ? start : null);
    const canBound = end?.fromDay && fromEarliest && fromLatest && fromEarliest <= end.dayKey;
    const days = canBound ? {
      min: Math.max(1, dayNumber(end.fromDay!) - dayNumber(fromLatest) + 1),
      max: Math.max(1, dayNumber(end.dayKey) - dayNumber(fromEarliest) + 1),
    } : null;
    const length = Math.ceil(pageCount * to) - Math.ceil(pageCount * from);
    const logged = Math.max(0, Math.min(length, last.cumulativePages - Math.ceil(pageCount * from)));
    return { label, end: end?.dayKey, days, logged, length };
  });
}
