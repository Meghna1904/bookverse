import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, BookOpen, RotateCcw, Star } from "lucide-react";
import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { coverPaletteFromImage } from "@/lib/cover-palette";
import { catalogueDescription, resolveCatalogueBook } from "@/lib/book-map-catalogue";
import { editionArt, type EditionBook } from "@/lib/edition-art";
import { errorMessage } from "@/lib/bookverse";
import { bookSpring, reveal, rouletteSpinMotion } from "@/lib/motion";
import { drawBook, frontBookIndex, genreKey, knownPageCount, landingTurn, rouletteModes, roulettePool, type RouletteEntry, type RouletteMode } from "@/lib/reading-roulette";
import { useBookTransition } from "./BookTransitionProvider";
import { VolumeFaces } from "./EditionVolume";
import "./reading-roulette.css";

export type RouletteBook = RouletteEntry & {
  book: EditionBook & { description?: string | null; externalRef?: string | null; rating?: number | null; ratingCount?: number | null };
};

type Spin = { books: RouletteBook[]; winnerId: string; target: number; readerId: string; phase: "spinning" | "result" };
type StartChoice = "individual" | "together";
type Props = {
  books: RouletteBook[];
  readers: readonly { userId: string; displayName: string }[];
  readerId?: string;
  priority: string;
  onLock: (locked: boolean) => void;
  onPreview: (bookId: string) => void;
  onStart: (bookId: string, readerIds: string[]) => Promise<unknown>;
};

const WheelVolumes = memo(function WheelVolumes({ books, winnerId }: { books: RouletteBook[]; winnerId?: string }) {
  return books.map(({ id, book }, index) => (
    <div key={id} className="roulette-volume" data-volume={id} data-winner={id === winnerId || undefined}
      style={{ "--ordinal": index } as CSSProperties}>
      <div className="roulette-volume-body"><VolumeFaces book={book} sampleCloth={false} /></div>
    </div>
  ));
});

export function ReadingRoulette({ books, readers, readerId, priority, onLock, onPreview, onStart }: Props) {
  const reduced = useReducedMotion();
  const { openBook } = useBookTransition();
  const turn = useMotionValue(0);
  const stage = useRef<HTMLDivElement>(null);
  const resultRegion = useRef<HTMLDivElement>(null);
  const skipControl = useRef<HTMLButtonElement>(null);
  const controller = useRef<{ stop: () => void } | undefined>(undefined);
  const flight = useRef<Spin | null>(null);
  const pointer = useRef<{ id: number; x: number; y: number; from: number; lastX: number; time: number; velocity: number; moved: boolean; volume?: string } | null>(null);
  const starting = useRef(false);
  const round = useRef<string[]>([]);
  const latest = useRef({ ids: "", front: "" });
  const [hasHistory, setHasHistory] = useState(false);
  const [mode, setMode] = useState<RouletteMode>("surprise");
  const [pageLimit, setPageLimit] = useState("280");
  const [genre, setGenre] = useState("");
  const [spin, setSpin] = useState<Spin | null>(null);
  const [front, setFront] = useState<string>();
  const [dragging, setDragging] = useState(false);
  const [confirmation, setConfirmation] = useState<StartChoice | null>(null);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [ambience, setAmbience] = useState<{ id: string; colour: string }>();
  const owned = books.filter((entry) => entry.wishes.some((wish) => wish.readerId === readerId && (priority === "all" || wish.priority === priority)));
  const genres = [...new Map(owned.flatMap(({ book }) => book.genre?.trim() ? [[genreKey(book.genre), book.genre.trim()] as const] : [])).values()].sort();
  const chosenGenre = genres.includes(genre) ? genre : "";
  const { eligible, missingPages, missingGenres } = roulettePool(books, {
    readerId, priority, mode, pageLimit: Number(pageLimit), genre: chosenGenre,
    household: readers.map(({ userId }) => userId),
  });
  const active = spin?.phase === "spinning";
  const winner = spin?.phase === "result" ? spin.books.find(({ id }) => id === spin.winnerId) : undefined;
  const canStart = Boolean(winner && spin?.readerId === readerId && eligible.some(({ entry }) => entry.id === winner.id));
  const liveWinner = winner && books.find((item) => item.id === winner.id);
  const canTogether = canStart && readers.length > 1 && readers.every(({ userId }) => liveWinner?.wishes.some((wish) => wish.readerId === userId));
  const shown = spin?.books ?? books;
  const shownIds = shown.map(({ id }) => id).join("|");
  const frontEntry = shown.find(({ id }) => id === front) ?? shown[0];

  useMotionValueEvent(turn, "change", (value) => stage.current?.style.setProperty("--turn", String(value)));
  useLayoutEffect(() => {
    if (flight.current || latest.current.ids === shownIds) return;
    controller.current?.stop();
    const ids = shownIds ? shownIds.split("|") : [];
    const index = Math.max(0, ids.indexOf(latest.current.front));
    turn.jump(index);
    stage.current?.style.setProperty("--turn", String(index));
    latest.current = { ids: shownIds, front: ids[index] ?? "" };
    const frame = requestAnimationFrame(() => setFront(ids[index]));
    return () => cancelAnimationFrame(frame);
  }, [shownIds, turn]);
  useEffect(() => () => controller.current?.stop(), []);

  const winnerId = winner?.id;
  const winnerCover = winner?.book.coverUrl;
  useEffect(() => {
    if (!winnerId || !winnerCover) return;
    let alive = true;
    void coverPaletteFromImage(winnerCover).then((colour) => {
      if (alive && colour) setAmbience({ id: winnerId, colour });
    });
    return () => { alive = false; };
  }, [winnerId, winnerCover]);

  const finish = (plan: Spin) => {
    if (flight.current !== plan) return;
    controller.current?.stop();
    const landed = plan.books[frontBookIndex(plan.target, plan.books.length)];
    if (!landed || landed.id !== plan.winnerId) {
      flight.current = null;
      setSpin(null);
      onLock(false);
      setFailure("The wheel couldn’t settle. Try another spin.");
      return;
    }
    const result: Spin = { ...plan, phase: "result" };
    flight.current = result;
    turn.jump(plan.target);
    latest.current.front = landed.id;
    round.current.push(landed.id);
    setHasHistory(true);
    setFront(landed.id);
    setSpin(result);
    onLock(false);
    requestAnimationFrame(() => resultRegion.current?.focus({ preventScroll: true }));
  };

  const startSpin = () => {
    if (flight.current?.phase === "spinning" || starting.current || pointer.current || !readerId) return;
    const pick = drawBook(eligible, round.current);
    if (!pick) return;
    controller.current?.stop();
    const snapshot = [...books];
    // If a live update changed the roster after the previous pick, re-anchor before spinning.
    const oldTurn = turn.get();
    const anchored = snapshot.findIndex(({ id }) => id === front);
    const current = shownIds === snapshot.map(({ id }) => id).join("|") || anchored < 0 ? oldTurn : anchored;
    turn.jump(current);
    const target = landingTurn(current, snapshot.findIndex(({ id }) => id === pick.id), snapshot.length);
    if (target === undefined) return;
    const plan: Spin = { books: snapshot, winnerId: pick.id, target, readerId, phase: "spinning" };
    flight.current = plan;
    setSpin(plan);
    setFailure(undefined);
    setConfirmation(null);
    if (reduced) { finish(plan); return; }
    onLock(true);
    requestAnimationFrame(() => skipControl.current?.focus({ preventScroll: true }));
    controller.current = animate(turn, target, { ...rouletteSpinMotion, onComplete: () => finish(plan) });
  };

  const dismiss = () => {
    if (starting.current) return;
    flight.current = null;
    setSpin(null);
    setConfirmation(null);
    setFailure(undefined);
  };

  const move = (target: number) => {
    if (!shown.length || flight.current || starting.current) return;
    controller.current?.stop();
    const settle = () => {
      const id = shown[frontBookIndex(target, shown.length)]?.id;
      latest.current.front = id ?? "";
      setFront(id);
    };
    if (reduced) { turn.jump(target); settle(); }
    else controller.current = animate(turn, target, { ...bookSpring, onComplete: settle });
  };

  const beginDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0 || flight.current || shown.length < 2) return;
    const volume = (event.target as HTMLElement).closest<HTMLElement>("[data-volume]")?.dataset.volume;
    controller.current?.stop();
    pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY, from: turn.get(),
      lastX: event.clientX, time: event.timeStamp, velocity: 0, moved: false, volume };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const drag = (event: PointerEvent<HTMLDivElement>) => {
    const contact = pointer.current;
    if (!contact || event.pointerId !== contact.id) return;
    const dx = event.clientX - contact.x;
    if (!contact.moved) {
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(event.clientY - contact.y)) return;
      contact.moved = true;
      setDragging(true);
    }
    contact.velocity = (event.clientX - contact.lastX) / Math.max(8, event.timeStamp - contact.time);
    contact.lastX = event.clientX;
    contact.time = event.timeStamp;
    turn.set(contact.from - dx / 57);
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>, cancelled = false) => {
    const contact = pointer.current;
    if (!contact || event.pointerId !== contact.id) return;
    pointer.current = null;
    setDragging(false);
    if (!contact.moved && !cancelled && contact.volume) onPreview(contact.volume);
    const coast = reduced || cancelled || !contact.moved || event.timeStamp - contact.time > 100
      ? 0 : Math.max(-5, Math.min(5, contact.velocity * 2.6));
    move(Math.round(turn.get() - coast));
  };

  const beginReading = async () => {
    if (!winner || !canStart || !readerId || !confirmation || starting.current) return;
    if (confirmation === "together" && !canTogether) return;
    const source = stage.current?.querySelector<HTMLElement>("[data-winner] .cover-shell");
    const targets = confirmation === "together" ? readers.map(({ userId }) => userId) : [readerId];
    starting.current = true;
    setSaving(true);
    setFailure(undefined);
    try {
      await onStart(winner.id, targets);
      openBook(winner.id, { book: winner.book, source, focus: stage.current });
      flight.current = null;
      setSpin(null);
      setConfirmation(null);
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      starting.current = false;
      setSaving(false);
    }
  };

  const tint = ambience?.id === winnerId ? ambience?.colour : winner ? editionArt(winner.book).accent : undefined;
  const noMatch = mode === "genre" && !chosenGenre ? "Choose a genre to spin."
    : mode === "quick" && (!Number.isInteger(Number(pageLimit)) || Number(pageLimit) < 1) ? "Enter a positive page limit."
    : "No eligible books for this reader and these filters.";
  const excluded = mode === "quick" && missingPages ? missingPages + " without a page count excluded."
    : mode === "genre" && missingGenres ? missingGenres + " without a genre excluded." : "";

  return (
    <section className="reading-roulette" aria-labelledby="roulette-title" style={{ "--roulette-tint": tint ?? "var(--forest)" } as CSSProperties}>
      <header className="roulette-heading">
        <h2 id="roulette-title">Reading Roulette</h2>
        {hasHistory && <button type="button" className="roulette-text-button" disabled={active || saving} onClick={() => {
          round.current = [];
          setHasHistory(false);
          dismiss();
        }}><RotateCcw size={14} aria-hidden /> Reset round</button>}
      </header>
      <div className="roulette-scene" data-result={Boolean(winner) || undefined}>
        <div className="roulette-ambient" aria-hidden="true" />
        <div ref={stage} className="roulette-orbit" data-dragging={dragging || undefined}
          style={{ "--slots": Math.max(1, shown.length) } as CSSProperties}
          tabIndex={shown.length ? 0 : undefined} role="group" aria-label="Wishlist carousel. Use arrow keys to browse and Enter to preview."
          aria-busy={active || undefined}
          onPointerDown={beginDrag} onPointerMove={drag} onPointerUp={(event) => endDrag(event)}
          onPointerCancel={(event) => endDrag(event, true)} onLostPointerCapture={(event) => endDrag(event, true)}
          onKeyDown={(event) => {
            if (active || saving || !shown.length) return;
            if (!spin && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
              event.preventDefault();
              move(Math.round(turn.get()) + (event.key === "ArrowRight" ? 1 : -1));
            } else if (event.key === "Enter" && frontEntry && (!winner || canStart)) {
              event.preventDefault();
              onPreview(frontEntry.id);
            }
          }}>
          <div className="roulette-plinth" aria-hidden="true" />
          <div className="roulette-volumes" aria-hidden="true" onClick={() => {
            if (!spin && shown.length === 1 && frontEntry) onPreview(frontEntry.id);
          }}><WheelVolumes books={shown} winnerId={winnerId} /></div>
          {!shown.length && <p className="roulette-empty">No books match the Wishlist filters.</p>}
        </div>
        {!spin && shown.length > 0 && <div className="roulette-browse">
          <button type="button" aria-label="Previous book" disabled={shown.length < 2} onClick={() => move(Math.round(turn.get()) - 1)}><ArrowLeft size={17} /></button>
          <button type="button" className="roulette-front-title" onClick={() => frontEntry && onPreview(frontEntry.id)}>{frontEntry?.book.title ?? "Preview book"}</button>
          <button type="button" aria-label="Next book" disabled={shown.length < 2} onClick={() => move(Math.round(turn.get()) + 1)}><ArrowRight size={17} /></button>
        </div>}
      </div>

      {winner && <motion.div key={winner.id} ref={resultRegion} role="group" tabIndex={-1} aria-label="Roulette result" className="roulette-result" initial={reduced ? false : { opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} transition={reveal}>
        <WinnerDetails book={winner.book} />
        {!canStart && <p className="roulette-message" role="status">This book is no longer eligible in the current wishlist.</p>}
        {confirmation && canStart && (confirmation !== "together" || canTogether) ? <div className="roulette-confirm">
          <p>Start reading for {confirmation === "together" ? readers.map((reader) => reader.displayName).join(" and ") : readers.find((reader) => reader.userId === readerId)?.displayName ?? "this reader"}?</p>
          <Button type="button" disabled={saving} onClick={() => void beginReading()}>{saving ? "Starting…" : "Confirm start"}</Button>
          <Button type="button" variant="ghost" disabled={saving} onClick={() => setConfirmation(null)}>Cancel</Button>
        </div> : <div className="roulette-actions">
          <Button type="button" disabled={!canStart || saving} onClick={() => setConfirmation("individual")}>Start Reading</Button>
          {canTogether && <Button type="button" variant="outline" disabled={saving} onClick={() => setConfirmation("together")}>Read Together</Button>}
          <Button type="button" variant="ghost" disabled={!canStart || saving} onClick={() => onPreview(winner.id)}>Preview Book</Button>
          <Button type="button" variant="outline" disabled={!eligible.length || saving} onClick={startSpin}>Spin Again</Button>
          <Button type="button" variant="ghost" disabled={saving} onClick={dismiss}>Not Today</Button>
        </div>}
      </motion.div>}

      <div className="roulette-controls">
        <fieldset disabled={active || saving} className="roulette-fields">
          <label>Roulette mode<select value={mode} onChange={(event) => { setMode(event.target.value as RouletteMode); dismiss(); }}>
            {rouletteModes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          {mode === "quick" && <label>Pages under<input type="number" min="1" step="1" value={pageLimit} onChange={(event) => { setPageLimit(event.target.value); dismiss(); }} /></label>}
          {mode === "genre" && <label>Genre<select value={chosenGenre} onChange={(event) => { setGenre(event.target.value); dismiss(); }}>
            <option value="">Choose genre</option>
            {genres.map((value) => <option key={value} value={value}>{value}</option>)}
          </select></label>}
        </fieldset>
        <div className="roulette-launch">
          {active ? <Button type="button" variant="outline" ref={skipControl} onClick={() => { if (flight.current?.phase === "spinning") finish(flight.current); }}>Skip spin</Button> : !winner && (
            <Button type="button" disabled={!eligible.length || dragging} onClick={startSpin}><BookOpen size={17} /> Spin the Wheel</Button>
          )}
        </div>
        <p className="roulette-message" role="status">
          {active ? "The books are turning…" : eligible.length ? eligible.length + (eligible.length === 1 ? " eligible book." : " eligible books.") : noMatch} {excluded}
        </p>
        {failure && <p className="roulette-message text-destructive" role="alert">{failure}</p>}
      </div>
    </section>
  );
}

function WinnerDetails({ book }: { book: RouletteBook["book"] }) {
  const [metadata, setMetadata] = useState<{ rating?: number; ratingCount?: number; synopsis?: string }>();
  const art = editionArt(book);
  useEffect(() => {
    const workId = book.externalRef?.match(/\/works\/(OL\d+W)/)?.[1];
    if (!workId && !book.isbn?.replace(/[^\dX]/gi, "").match(/^(?:\d{9}[\dX]|\d{13})$/i)) return;
    if (book.rating && book.ratingCount && book.description) return;
    let alive = true;
    void resolveCatalogueBook({ title: book.title, author: book.author ?? "", isbn: book.isbn ?? undefined, workId })
      .then(async (match) => {
        if (alive) setMetadata({ rating: match.rating, ratingCount: match.ratingCount });
        if (!book.description && match.workId) {
          const synopsis = await catalogueDescription(match.workId);
          if (alive) setMetadata({ rating: match.rating, ratingCount: match.ratingCount, synopsis });
        }
      }).catch(() => {});
    return () => { alive = false; };
  }, [book]);
  const savedRating = Boolean(book.rating && book.ratingCount);
  const rate = savedRating ? book.rating : metadata?.rating;
  const count = savedRating ? book.ratingCount : metadata?.ratingCount;
  const synopsis = (book.description || metadata?.synopsis)?.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return (
    <div className="roulette-result-details" data-title-type={art.type} aria-live="polite">
      <h3>{art.titleLines && art.titleLines.join(" ").toLowerCase() === book.title.trim().toLowerCase()
        ? <>{art.titleLines[0]} <strong>{art.titleLines[1]}</strong></> : book.title}</h3>
      <p className="roulette-byline">{book.author || "Unknown author"}</p>
      <div className="roulette-book-facts">
        <span>{knownPageCount(book.pageCount) ? book.pageCount + " pages" : "Page count unavailable"}</span>
        {typeof rate === "number" && rate > 0 && rate <= 5 && typeof count === "number" && count > 0
          ? <span><Star size={13} aria-hidden /> {rate.toFixed(1)}/5 · {count.toLocaleString()} {savedRating ? "community ratings" : "Open Library ratings"}</span> : null}
      </div>
      {synopsis && <p className="roulette-synopsis">{synopsis.length > 310 ? synopsis.slice(0, 310).trimEnd() + "…" : synopsis}</p>}
    </div>
  );
}
