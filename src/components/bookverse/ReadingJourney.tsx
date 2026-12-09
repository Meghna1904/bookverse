import { useId, useMemo, useState, type CSSProperties, type PointerEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Gauge, TrendingUp } from "lucide-react";
import { formatDayKey } from "@/lib/bookverse";
import { dayNumber, offsetDay, readingInsights, readingPhases, type ReadingPaceInterval } from "@/lib/reading-pace";
import { reveal, spring, stagger } from "@/lib/motion";
import { AnimatedNumber, JournalTabs } from "./JournalMotion";

const modes = [
  { value: "progress", label: "Progress", icon: <TrendingUp aria-hidden size={15} /> },
  { value: "pace", label: "Pace", icon: <Gauge aria-hidden size={15} /> },
  { value: "calendar", label: "Calendar", icon: <CalendarDays aria-hidden size={15} /> },
];
const percent = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 });
const calendarMonth = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
const calendarDay = new Intl.DateTimeFormat(undefined, { dateStyle: "full", timeZone: "UTC" });
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const coveringCheckpoint = (intervals: ReadingPaceInterval[], date: string) => intervals.find(
  (entry) => entry.pages > entry.dailyPages && entry.fromDay && entry.fromDay <= date && date < entry.dayKey,
);

export function ReadingJourney({ intervals, startedDay, finishedDay, pageCount }: {
  intervals: ReadingPaceInterval[];
  startedDay?: string | null;
  finishedDay: string | null;
  pageCount?: number | null;
}) {
  const [mode, setMode] = useState("progress");
  const [chosenDay, setChosenDay] = useState<string>();
  const reduced = useReducedMotion();
  const insights = useMemo(() => readingInsights(intervals, finishedDay), [intervals, finishedDay]);
  const phases = useMemo(() => readingPhases(intervals, startedDay ?? null), [intervals, startedDay]);
  const first = intervals[0];
  const last = intervals[intervals.length - 1];
  if (!first || !last) return <div className="journal-empty">{pageCount ? `0 of ${pageCount} pages logged.` : "No pages were logged for this reading record."}</div>;

  const selectedDay = chosenDay ?? last.dayKey;
  const chartDay = intervals.some((interval) => interval.dayKey === selectedDay) ? selectedDay : last.dayKey;
  const activeDay = mode === "calendar" ? selectedDay : chartDay;
  const active = intervals.find((interval) => interval.dayKey === activeDay);
  const covered = active ? undefined : coveringCheckpoint(intervals, activeDay);
  const activeIndex = intervals.findIndex((interval) => interval.dayKey === chartDay);
  const firstDay = startedDay && startedDay < first.dayKey ? startedDay : first.fromDay ?? first.dayKey;
  const lastDay = finishedDay && finishedDay > last.dayKey ? finishedDay : last.dayKey;
  const hasPercent = last.cumulativeShare !== null;
  const duration = startedDay && finishedDay && finishedDay >= startedDay && startedDay <= first.dayKey
    ? dayNumber(finishedDay) - dayNumber(startedDay) + 1 : null;
  const hasDaily = intervals.some((interval) => interval.dailyPages > 0);
  const hasCheckpoints = intervals.some((interval) => interval.dailyPages < interval.pages);

  const stepLog = (direction: number) => {
    const next = intervals.findIndex((interval) => interval.dayKey >= activeDay);
    const current = intervals[next]?.dayKey === activeDay;
    const target = next === -1 ? intervals.length - 1 : current ? next + direction : next + Math.min(0, direction);
    if (intervals[target]) setChosenDay(intervals[target].dayKey);
  };

  return (
    <div className="journey">
      <motion.div className="journey-coverage" initial={reduced ? false : { opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} transition={reveal}>
        <div>
          <strong><AnimatedNumber value={last.cumulativePages} />{pageCount && hasPercent ? ` of ${pageCount}` : ""} pages logged</strong>
          {pageCount && hasPercent && last.cumulativePages < pageCount && <span>{pageCount - last.cumulativePages} pages unaccounted for</span>}
        </div>
        <div className="journey-coverage-side">
          {hasPercent && <strong>{Math.round((last.cumulativeShare ?? 0) * 100)}% coverage</strong>}
          {duration !== null && <span>{duration} calendar {duration === 1 ? "day" : "days"}</span>}
        </div>
      </motion.div>
      {hasPercent && <div className="journey-coverage-rule" aria-hidden><motion.span initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: last.cumulativeShare ?? 0 }} transition={reveal} /></div>}

      <section className="journal-sheet" aria-label="Explore reading progress">
        <JournalTabs compact label="Reading visualization" options={modes} value={mode} onChange={setMode}>
          <div className="journey-plot">
            {mode === "calendar" ? (
              <JourneyCalendar intervals={intervals} selected={activeDay} firstDay={firstDay} lastDay={lastDay} onSelect={setChosenDay} />
            ) : (
              <JourneyPlot key={mode} intervals={intervals} firstDay={firstDay} lastDay={lastDay}
                activeIndex={activeIndex} mode={mode} onSelect={setChosenDay} />
            )}
          </div>
        </JournalTabs>
        <div className="journey-legend">
          {hasDaily && <span><i className="journey-mark daily" />Dated reading log</span>}
          {hasCheckpoints && <span><i className="journey-mark checkpoint" />Progress checkpoint</span>}
          {mode === "progress" && hasCheckpoints && <span>Dashed lines mark gaps between updates.</span>}
          {mode === "pace" && <span>Bars show pages per day where the interval is known.</span>}
          {mode === "calendar" && hasCheckpoints && <span><i className="journey-mark interval" />Inside a checkpoint interval</span>}
        </div>

        <div className="journey-inspector">
          <div className="journey-stepper" role="group" aria-label="Browse logged dates">
            <button type="button" className="journal-icon" aria-label="Previous logged date" disabled={activeDay <= first.dayKey} onClick={() => stepLog(-1)}><ChevronLeft size={17} /></button>
            <time dateTime={activeDay}>{calendarDay.format(new Date(`${activeDay}T00:00:00Z`))}</time>
            <button type="button" className="journal-icon" aria-label="Next logged date" disabled={activeDay >= last.dayKey} onClick={() => stepLog(1)}><ChevronRight size={17} /></button>
          </div>
          <div className="journey-readout" aria-live="polite" aria-atomic="true">
            <span className="sr-only">{calendarDay.format(new Date(`${activeDay}T00:00:00Z`))}. </span>
            {active ? (
              <>
                {active.dailyPages > 0 && <p><strong>{active.dailyPages} pages</strong> logged for this date.</p>}
                {active.pages > active.dailyPages && (
                  <p><strong>{active.pages - active.dailyPages} pages</strong>{active.share !== null && !active.dailyPages ? ` · ${percent.format(active.share)} of the book` : ""}{" "}
                    {active.days && active.days > 1 && active.fromDay
                      ? `logged across ${active.days} days (${formatDayKey(active.fromDay)} – ${formatDayKey(active.dayKey)}).`
                      : "recorded at this checkpoint."}
                  </p>
                )}
                <p className="journey-total">{active.cumulativePages} pages logged by this date{active.cumulativeShare !== null && ` · ${percent.format(active.cumulativeShare)}`}</p>
              </>
            ) : covered ? (
              <p>Within the interval ending <button type="button" className="journey-log-link" onClick={() => setChosenDay(covered.dayKey)}>{formatDayKey(covered.dayKey)}</button>. Pages for this date weren’t recorded separately.</p>
            ) : <p>No reading log for this date.</p>}
          </div>
        </div>
      </section>

      {hasPercent ? <BookQuarters intervals={intervals} onSelect={(day) => { setMode("progress"); setChosenDay(day); }} /> : (
        <p className="journey-scale-note">{pageCount ? "Logged pages exceed the edition’s page count. The charts use page totals." : "Add the edition’s page count to see percentages and book quarters."}</p>
      )}

      {phases.length > 0 && (
        <section className="journey-phases" aria-labelledby="journey-phases-title">
          <h3 id="journey-phases-title">Pace through the book</h3>
          <p>Timing is estimated from the checkpoints that bracket each section.</p>
          <dl>{phases.map(({ label, end, days, logged, length }) => (
            <div key={label}><dt>{label}</dt><dd>{days
              ? <>{days.min === days.max ? days.min : `${days.min}–${days.max}`} {days.max === 1 ? "day" : "days"}<small>{estimatedRate(length, days)}</small></>
              : end ? `Logged by ${formatDayKey(end)}` : `${logged} of ${length} pages logged`}</dd></div>
          ))}</dl>
        </section>
      )}

      {insights.length > 0 && (
        <section className="journey-margins" aria-labelledby="journey-margins-title">
          <h3 id="journey-margins-title">Notes in the margins</h3>
          <motion.ul initial={reduced ? false : "hidden"} animate="shown" variants={{ shown: { transition: { staggerChildren: stagger } } }}>
            {insights.map((insight) => (
              <motion.li key={insight.title} variants={{ hidden: { opacity: 0, y: 6 }, shown: { opacity: 1, y: 0, transition: reveal } }}>
                <button type="button" onClick={() => { setMode(insight.title === "Longest gap between logs" ? "calendar" : "pace"); setChosenDay(insight.day); }}>
                  <span><strong>{insight.title}</strong><ArrowUpRight size={15} aria-hidden /></span>
                  <p>{insight.detail}</p>
                </button>
              </motion.li>
            ))}
          </motion.ul>
        </section>
      )}
    </div>
  );
}

function estimatedRate(pages: number, days: { min: number; max: number }) {
  const low = Math.round(pages / days.max);
  const high = Math.round(pages / days.min);
  return `${low === high ? low : `${low}–${high}`} pages/day`;
}

function JourneyPlot({ intervals, firstDay, lastDay, activeIndex, mode, onSelect }: {
  intervals: ReadingPaceInterval[];
  firstDay: string;
  lastDay: string;
  activeIndex: number;
  mode: string;
  onSelect: (date: string) => void;
}) {
  const reduced = useReducedMotion();
  const rangeId = useId();
  const maskId = useId();
  const rangeTint = useId();
  const progress = mode === "progress";
  const percentScale = progress && intervals[0].cumulativeShare !== null;
  const checkpointRate = (entry: ReadingPaceInterval) => entry.days ? (entry.pages - entry.dailyPages) / entry.days : 0;
  const values = intervals.map((entry) => progress
    ? entry.cumulativeShare ?? entry.cumulativePages
    : Math.max(entry.dailyPages, checkpointRate(entry)));
  const biggest = values.reduce((max, value) => Math.max(max, value), 1);
  const step = biggest <= 4 ? 1 : 10 ** Math.floor(Math.log10(biggest / 4));
  const max = percentScale ? 1 : Math.ceil(biggest / (4 * step)) * 4 * step;
  const start = dayNumber(firstDay);
  const span = dayNumber(lastDay) - start;
  const x = (date: string) => span ? 2 + (dayNumber(date) - start) / span * 96 : 50;
  const y = (value: number) => 92 - value / max * 84;
  const points = intervals.map((entry, index) => ({ x: x(entry.dayKey), y: y(values[index]), entry }));
  const active = points[activeIndex];
  const lines = { solid: "", dashed: "" };
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const point = points[index];
    const daily = point.entry.pages === point.entry.dailyPages;
    const continuous = daily && dayNumber(point.entry.dayKey) - dayNumber(previous.entry.dayKey) === 1;
    lines[continuous ? "solid" : "dashed"] += `M ${previous.x} ${previous.y} H ${point.x} V ${point.y} `;
  }

  const inspect = (event: PointerEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const cursor = (event.clientX - bounds.left) / bounds.width * 100;
    const nearest = points.reduce((best, point) => Math.abs(point.x - cursor) < Math.abs(best.x - cursor) ? point : best);
    if (nearest.entry.dayKey !== active.entry.dayKey) onSelect(nearest.entry.dayKey);
  };

  return (
    <>
      <div className="journey-axis-title">{progress ? percentScale ? "Share of book logged" : "Cumulative pages logged" : "Pages per day"}</div>
      <div className="journey-graph">
        <div className="journey-axis" aria-hidden>
          {[1, .75, .5, .25, 0].map((fraction) => <span key={fraction}>{percentScale ? percent.format(fraction) : Math.round(fraction * max)}</span>)}
        </div>
        <svg className="journey-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"
          onPointerMove={(event) => { if (event.pointerType === "mouse") inspect(event); }} onPointerDown={inspect}>
          <defs><linearGradient id={rangeTint} x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox"><stop className="journey-range-start" /><stop offset="100%" className="journey-range-end" /></linearGradient></defs>
          {active.entry.fromDay && active.entry.fromDay < active.entry.dayKey && (
            <motion.rect initial={false} animate={{ x: x(active.entry.fromDay), width: active.x - x(active.entry.fromDay) }}
              transition={reduced ? { duration: 0 } : { duration: .12 }} y="8" height="84" fill={`url(#${rangeTint})`} />
          )}
          {[1, .75, .5, .25, 0].map((fraction) => <line key={fraction} className="journey-gridline" x1="0" x2="100" y1={y(fraction * max)} y2={y(fraction * max)} vectorEffect="non-scaling-stroke" />)}
          <line className="journey-crosshair" x1={active.x} x2={active.x} y1="8" y2="92" vectorEffect="non-scaling-stroke" />
          {progress ? (
            <>
              {lines.dashed && <>
                {!reduced && <defs><mask id={maskId} maskUnits="userSpaceOnUse" x="-1" y="0" width="102" height="100">
                  <motion.path d={lines.dashed} fill="none" stroke="white" strokeWidth="4" vectorEffect="non-scaling-stroke"
                    initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={reveal} />
                </mask></defs>}
                <path d={lines.dashed} className="journey-path-dashed" vectorEffect="non-scaling-stroke" mask={reduced ? undefined : `url(#${maskId})`} />
              </>}
              {lines.solid && <motion.path d={lines.solid} className="journey-path" vectorEffect="non-scaling-stroke"
                initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={reveal} />}
            </>
          ) : (
            <motion.g initial={reduced ? false : { scaleY: 0.02, opacity: 0 }} animate={{ scaleY: 1, opacity: 1 }}
              transition={reveal} style={{ transformOrigin: "0% 92%", transformBox: "view-box" }}>
              {points.map((point, index) => {
                const width = Math.min(5, 55 / points.length, 75 / Math.max(span, 1));
                const entry = point.entry;
                const datedY = y(entry.dailyPages);
                const checkpointY = y(checkpointRate(entry));
                const mixed = datedY < 92 && checkpointY < 92;
                const barWidth = mixed ? width * .46 : width;
                return (
                  <g key={entry.dayKey} opacity={index === activeIndex ? 1 : 0.7}>
                    <rect x={point.x - width / 2} y={checkpointY} width={barWidth} height={92 - checkpointY} className="journey-bar-checkpoint" />
                    <rect x={mixed ? point.x + width * .04 : point.x - width / 2} y={datedY} width={barWidth} height={92 - datedY} className="journey-bar-daily" />
                  </g>
                );
              })}
            </motion.g>
          )}
        </svg>
        <div className="journey-points" aria-hidden>
          {points.map((point, index) => (progress || !point.entry.days || index === activeIndex) && (
            <i key={point.entry.dayKey} className={`journey-mark ${point.entry.dailyPages === point.entry.pages ? "daily" : "checkpoint"}${index === activeIndex ? " selected" : ""}`}
              style={{ left: `${point.x}%`, top: `${point.y}%` }} />
          ))}
        </div>
        <div className="journey-date-axis" aria-hidden>
          {Array.from(new Set(span >= 8 ? [firstDay, offsetDay(firstDay, Math.round(span / 2)), lastDay] : [firstDay, lastDay])).map((day) => <span key={day}>{formatDayKey(day)}</span>)}
        </div>
      </div>
      <div className="journey-slider">
        <label htmlFor={rangeId}>Explore dates</label>
        <input id={rangeId} type="range" min={0} max={Math.max(1, intervals.length - 1)} value={activeIndex}
          style={{ "--scrub": `${activeIndex / Math.max(1, intervals.length - 1) * 100}%` } as CSSProperties}
          disabled={intervals.length === 1} aria-valuetext={`${formatDayKey(active.entry.dayKey)}, ${active.entry.pages} pages logged`}
          onChange={(event) => onSelect(intervals[Number(event.target.value)].dayKey)} />
      </div>
    </>
  );
}

function JourneyCalendar({ intervals, selected, firstDay, lastDay, onSelect }: {
  intervals: ReadingPaceInterval[]; selected: string; firstDay: string; lastDay: string; onSelect: (day: string) => void;
}) {
  const month = selected.slice(0, 7);
  const start = new Date(`${month}-01T00:00:00Z`);
  const year = start.getUTCFullYear();
  const monthIndex = start.getUTCMonth();
  const dayCount = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const offset = (start.getUTCDay() + 6) % 7;
  const byDate = new Map(intervals.map((entry) => [entry.dayKey, entry]));
  const changeMonth = (direction: number) => {
    const next = new Date(Date.UTC(year, monthIndex + direction, 1)).toISOString().slice(0, 10);
    onSelect(next < firstDay ? firstDay : next);
  };
  return (
    <div className="journey-calendar">
      <div className="journey-month">
        <button type="button" className="journal-icon" onClick={() => changeMonth(-1)} disabled={month <= firstDay.slice(0, 7)} aria-label="Previous month"><ChevronLeft size={18} /></button>
        <p>{calendarMonth.format(start)}</p>
        <button type="button" className="journal-icon" onClick={() => changeMonth(1)} disabled={month >= lastDay.slice(0, 7)} aria-label="Next month"><ChevronRight size={18} /></button>
      </div>
      <div className="journey-days">
        {weekdays.map((day) => <span className="journey-weekday" key={day}>{day}</span>)}
        {Array.from({ length: offset }, (_, index) => <span key={`blank-${index}`} />)}
        {Array.from({ length: dayCount }, (_, index) => {
          const key = `${month}-${String(index + 1).padStart(2, "0")}`;
          const entry = byDate.get(key);
          const covered = !entry && coveringCheckpoint(intervals, key);
          return (
            <button type="button" key={key} aria-pressed={key === selected} disabled={key < firstDay || key > lastDay} data-interval={covered ? "true" : undefined}
              aria-label={`${calendarDay.format(new Date(`${key}T00:00:00Z`))}${entry ? `, ${entry.pages} pages logged` : covered ? ", inside a checkpoint interval" : ", no log"}`}
              onClick={() => onSelect(key)}>
              {index + 1}
              <span className="journey-day-marks" aria-hidden>
                {entry && entry.dailyPages > 0 && <i className="journey-mark daily" />}
                {entry && entry.pages > entry.dailyPages && <i className="journey-mark checkpoint" />}
                {covered && <i className="journey-mark interval" />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function BookQuarters({ intervals, onSelect }: { intervals: ReadingPaceInterval[]; onSelect: (day: string) => void }) {
  const reduced = useReducedMotion();
  const coverage = intervals[intervals.length - 1].cumulativeShare ?? 0;
  return (
    <section className="journey-quarters" aria-labelledby="journey-quarters-title">
      <div><h3 id="journey-quarters-title">The book in quarters</h3><p>How much of each quarter the page logs account for.</p></div>
      <div className="journey-folio">
        {["First", "Second", "Third", "Final"].map((label, index) => {
          const threshold = (index + 1) / 4;
          const fill = Math.max(0, Math.min(1, coverage * 4 - index));
          const entry = intervals.find((interval) => (interval.cumulativeShare ?? 0) >= threshold);
          return (
            <button type="button" key={label} className="journey-leaf" disabled={!entry} onClick={() => entry && onSelect(entry.dayKey)}
              aria-label={`${label} quarter, ${percent.format(fill)} logged${entry ? ` by ${formatDayKey(entry.dayKey)}` : ""}`}>
              <span className="journey-leaf-lines" aria-hidden>
                <motion.span initial={reduced ? false : { scaleY: 0 }} animate={{ scaleY: fill }} transition={reduced ? { duration: 0 } : spring} />
              </span>
              <span>{label} quarter</span>
              <small>{entry ? <>{formatDayKey(entry.dayKey)} <ArrowDownRight aria-hidden size={12} /></> : `${percent.format(fill)} logged`}</small>
            </button>
          );
        })}
      </div>
    </section>
  );
}
