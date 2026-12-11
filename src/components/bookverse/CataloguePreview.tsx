import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BookCheck, BookOpen, Bookmark, Check, CheckCheck, ChevronDown, Loader2, Settings2, Sparkles, Star, Users, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { api } from "@/lib/data-api";
import { useMutation, useQuery } from "@/lib/data-hooks";
import { bookPayload, errorMessage, type CatalogueBook } from "@/lib/bookverse";
import { mapPath, normalize, sameWork, toMapBook, uniqueBooks, type MapBook } from "@/lib/book-map";
import { findNeighbours } from "@/lib/book-map-catalogue";
import { coverPaletteFromImage } from "@/lib/cover-palette";
import { editionArt, type EditionBook } from "@/lib/edition-art";
import { easeOut } from "@/lib/motion";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { EditionVolume } from "./EditionVolume";
import { useBookTransition } from "./BookTransitionProvider";
import { BookCover, Stars } from "./primitives";
import "./catalogue-preview.css";

export type PreviewBook = CatalogueBook & { rating?: number };
type Reader = { userId: string; displayName: string; isSample?: boolean };
type Panel = "start" | "wishlist" | "read" | "together" | null;
type Effect = "bookmark" | "bookmarks" | "closing" | "opening" | null;

const dateValue = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const stamp = (value: string) => value ? new Date(`${value}T12:00:00`).getTime() : undefined;
const editionOf = (book: PreviewBook): EditionBook => ({
  title: book.title || "Book", author: book.author, isbn: book.isbn, coverUrl: book.coverUrl,
  pageCount: book.pageCount, format: book.format, genre: book.genre,
});
const asPreview = (book: MapBook): PreviewBook => ({ ...book, rating: book.rating });

function ReaderPicker({ readers, selected, onToggle, myUserId }: {
  readers: Reader[]; selected: string[]; onToggle: (id: string) => void; myUserId?: string;
}) {
  if (!readers.length) return <p className="cp-hint-line">Choose your reader on the PIN screen first.</p>;
  return (
    <div className="cp-readers" role="group" aria-label="Readers">
      {readers.map((reader) => {
        const on = selected.includes(reader.userId);
        return <button key={reader.userId} type="button" aria-pressed={on} className="cp-chip" onClick={() => onToggle(reader.userId)}>
          <Check className={on ? undefined : "cp-chip-off"} size={12} />
          {reader.userId === myUserId ? "You" : reader.displayName}
        </button>;
      })}
    </div>
  );
}

export function CataloguePreview({ book, origin, readers: givenReaders, myUserId: givenUser, reason, onExplore, onClose }: {
  book: PreviewBook; origin?: DOMRect | null; readers?: Reader[]; myUserId?: string;
  reason?: string; onExplore?: (book: PreviewBook) => void; onClose: () => void;
}) {
  const bootstrap = useQuery(api.households.bootstrap);
  const household = bootstrap && "hasHousehold" in bootstrap && bootstrap.hasHousehold ? bootstrap : null;
  const readers: Reader[] = givenReaders ?? (household?.members ?? []).map((member) => ({ userId: member.userId, displayName: member.displayName, isSample: member.isSample }));
  const myUserId = givenUser ?? household?.me?.userId;
  const reduced = useReducedMotion();
  const navigate = useNavigate();
  const { openBook } = useBookTransition();
  const startReading = useMutation(api.books.startReading);
  const markAsRead = useMutation(api.books.markAsRead);
  const addWish = useMutation(api.wishlist.add);

  const [shown, setShown] = useState(book);
  const [draft, setDraft] = useState<PreviewBook>(book);
  const [panel, setPanel] = useState<Panel>(null);
  const [priority, setPriority] = useState<"someday" | "soon" | "next">("soon");
  const [startDate, setStartDate] = useState(() => dateValue(new Date()));
  const [currentPage, setCurrentPage] = useState("0");
  const [finishDate, setFinishDate] = useState(() => dateValue(new Date()));
  const [rating, setRating] = useState(0);
  const [notes, setNotes] = useState("");
  const [wishReaders, setWishReaders] = useState<string[]>(myUserId ? [myUserId] : []);
  const [togetherReaders, setTogetherReaders] = useState<string[]>(readers.map((reader) => reader.userId));
  const [busy, setBusy] = useState(false);
  const [wished, setWished] = useState(Boolean((book as MapBook).wished));
  const [effect, setEffect] = useState<Effect>(null);
  const [editing, setEditing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [landed, setLanded] = useState(!origin || Boolean(reduced));
  const [flier, setFlier] = useState<{ from: DOMRect; to: DOMRect } | null>(null);
  const [closing, setClosing] = useState(false);
  const [related, setRelated] = useState<PreviewBook[]>([]);
  const [editions, setEditions] = useState<PreviewBook[]>([]);
  const [relatedState, setRelatedState] = useState<"idle" | "loading" | "done">("idle");
  const [tint, setTint] = useState<{ url: string; color?: string }>();

  const slot = useRef<HTMLDivElement>(null);
  const volume = useRef<HTMLDivElement>(null);

  // A book that is already in the library gets a way back to its reading journal.
  const localId = (book as MapBook).localId ?? (book as MapBook & { _id?: string })._id;
  const savedDetail = useQuery(api.books.bookDetail, localId ? { bookId: localId } : "skip");
  const readRecords = (savedDetail?.records ?? []).filter((record) => record.status === "completed");
  const readByNames = readRecords
    .map((record) => savedDetail?.readers.find((reader) => reader.userId === record.readerId)?.displayName)
    .filter(Boolean)
    .join(" and ");
  const alreadyRead = readRecords.length > 0 || Boolean((book as MapBook).readBy?.length);

  useEffect(() => {
    setDraft(shown);
    setPanel(null);
    setEditing(false);
    setExpanded(false);
    setWished(Boolean((shown as MapBook).wished));
  }, [shown]);

  const readerKey = readers.map((reader) => reader.userId).join("|");
  useEffect(() => {
    setWishReaders((list) => list.length ? list : myUserId ? [myUserId] : []);
    setTogetherReaders((list) => list.length ? list : readers.map((reader) => reader.userId));
  }, [myUserId, readerKey]);

  useEffect(() => {
    const url = shown.coverUrl;
    if (!url) { setTint(undefined); return; }
    let live = true;
    void coverPaletteFromImage(url).then((color) => { if (live && color) setTint({ url, color }); });
    return () => { live = false; };
  }, [shown.coverUrl]);

  const accent = tint && tint.url === shown.coverUrl ? tint.color : undefined;

  // Fly the cover out of the card it was opened from, then hand over to the physical book.
  useEffect(() => {
    if (!origin || reduced) { setLanded(true); return; }
    const frame = requestAnimationFrame(() => {
      if (!slot.current) { setLanded(true); return; }
      setFlier({ from: origin, to: slot.current.getBoundingClientRect() });
    });
    return () => cancelAnimationFrame(frame);
  }, [origin, reduced]);

  // Related books load after the preview settles, so they never block it.
  useEffect(() => {
    setRelated([]);
    setEditions([]);
    setRelatedState("loading");
    let live = true;
    const timer = window.setTimeout(() => {
      void findNeighbours(toMapBook(shown)).then(({ books }) => {
        if (!live) return;
        const work = toMapBook(shown);
        const author = normalize(shown.author);
        const workTitle = normalize(shown.title.split(":")[0]);
        // Cautious work match: canonical ids first, then a near-identical title, a shared cover, or a
        // translation by the same author with no Latin title.
        const sameEdition = (entry: MapBook) => {
          if (sameWork(work, entry)) return true;
          if (entry.coverUrl && work.coverUrl && entry.coverUrl === work.coverUrl) return true;
          const other = normalize(entry.title.split(":")[0]);
          if (other && workTitle) {
            const [short, long] = other.length < workTitle.length ? [other, workTitle] : [workTitle, other];
            if (short.length >= 5 && long.startsWith(short) && long.length - short.length <= 3) return true;
          }
          const names = (entry.author ?? "").split(/,|&|\band\b/i).map((name) => normalize(name)).filter(Boolean);
          const sharesAuthor = Boolean(author && author !== "unknown author" && names.includes(author));
          return Boolean(sharesAuthor && entry.title && !/[a-z]/i.test(entry.title));
        };
        const usable = books.filter((entry) => Boolean(entry.title?.trim()));
        const variants = uniqueBooks(usable.filter(sameEdition)).slice(0, 4);
        const others = uniqueBooks(usable.filter((entry) => !sameEdition(entry)));
        const sameAuthor = others.filter((entry) => normalize(entry.author) === author && author !== "unknown author");
        const rest = others.filter((entry) => !sameAuthor.includes(entry));
        const balanced = [...sameAuthor.slice(0, 3), ...rest];
        setEditions(variants.map(asPreview));
        setRelated(balanced.slice(0, 8).map(asPreview));
        setRelatedState("done");
      }).catch(() => { if (live) { setRelated([]); setEditions([]); setRelatedState("done"); } });
    }, 900);
    return () => { live = false; clearTimeout(timer); };
  }, [shown]);

  const close = () => {
    if (closing) return;
    const target = slot.current?.getBoundingClientRect();
    if (!origin || reduced || !target) { onClose(); return; }
    setClosing(true);
    setFlier({ from: target, to: origin });
    setLanded(false);
  };

  const toggleReader = (list: string[], id: string) =>
    list.includes(id) ? list.filter((value) => value !== id) : [...list, id];

  /** One click, one reader: the fastest way onto the wishlist. */
  const quickWish = async () => {
    if (busy) return;
    if (wished) { toast("This book is already on your wishlist."); return; }
    if (!myUserId) { setPanel("wishlist"); toast.error("Choose your reader on the PIN login screen first."); return; }
    if (!draft.title.trim()) { toast.error("Add a title before saving this book."); return; }
    setBusy(true);
    try {
      await addWish({
        book: bookPayload({ ...draft, title: draft.title.trim(), author: draft.author.trim() || "Unknown author" }),
        readerIds: [myUserId], priority: "soon", updateBookDetails: true,
      });
      setWished(true);
      setEffect("bookmark");
      toast.success("Saved to the wishlist.");
      window.setTimeout(() => setEffect(null), 1000);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const run = async (action: Exclude<Panel, null>) => {
    if (busy) return;
    if (!draft.title.trim()) { toast.error("Add a title before saving this book."); return; }
    const payload = bookPayload({ ...draft, title: draft.title.trim(), author: draft.author.trim() || "Unknown author" });
    const readerIds = action === "together" ? togetherReaders
      : action === "wishlist" ? wishReaders
        : myUserId ? [myUserId] : [];
    if (!readerIds.length) { toast.error("Choose your reader on the PIN login screen first."); return; }
    if (action === "together" && readerIds.length < 2) { toast.error("Choose two readers for shared reading."); return; }
    setBusy(true);
    try {
      if (action === "wishlist") {
        await addWish({ book: payload, readerIds, priority, updateBookDetails: true });
        setWished(true);
        setEffect("bookmark");
        toast.success("Saved to the wishlist.");
        window.setTimeout(close, 820);
      } else if (action === "read") {
        await markAsRead({
          book: payload, readerIds, updateBookDetails: true,
          completionDate: stamp(finishDate), rating: rating || undefined, notes: notes.trim() || undefined,
        });
        setEffect("closing");
        toast.success("Marked as read and added to your shelf.");
        window.setTimeout(close, 820);
      } else if (action === "together") {
        await startReading({
          book: payload, readerIds, mode: "together", updateBookDetails: true,
          startDate: stamp(startDate), currentPage: Number(currentPage) || 0,
        });
        setEffect("bookmarks");
        toast.success("Started reading together. Each reader keeps their own progress.");
        window.setTimeout(close, 1000);
      } else {
        const id = await startReading({
          book: payload, readerIds, mode: "individual", updateBookDetails: true,
          startDate: stamp(startDate), currentPage: Number(currentPage) || 0,
        });
        setEffect("opening");
        window.setTimeout(() => {
          close();
          if (id) openBook(String(id), { book: editionOf(draft), source: volume.current ?? undefined });
        }, 640);
      }
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const switchBook = (next: PreviewBook) => {
    if (busy) return;
    setShown(next);
    volume.current?.focus({ preventScroll: true });
  };

  const edit = (field: string, value: string) =>
    setDraft((current) => ({ ...current, [field]: value || undefined }) as PreviewBook);
  const editNumber = (field: "pageCount" | "publishedYear", value: string) =>
    setDraft((current) => ({ ...current, [field]: value ? Number(value) : undefined }));

  const published = [draft.publishedYear, draft.publisher].filter(Boolean).join(" · ");
  const description = (draft.description ?? "").replace(/<[^>]*>/g, " ").trim();

  return <Dialog open onOpenChange={(open) => { if (!open) close(); }}>
    <DialogContent className="cp-dialog" showCloseButton={false} style={{ "--cp-tint": accent ?? "var(--gold)" } as CSSProperties}>
      <div className="cp-atmos" aria-hidden />
      <button type="button" className="cp-close" aria-label="Close book preview" onClick={close}><X size={18} /></button>

      <div className="cp-grid">
        <div className="cp-stage">
          <div className="cp-slot" ref={slot}>
            <AnimatePresence mode="wait" initial={false}>
              {landed && <motion.div key={shown.title + (shown.isbn ?? shown.coverUrl ?? "")} className="cp-volume" data-effect={effect ?? undefined}
                initial={reduced ? false : { opacity: 0, scale: .96, x: 14 }} animate={effect === "closing" ? { opacity: .35, scale: .9, rotateY: -78, x: 0 } : { opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: .97, x: -14 }}
                transition={effect === "closing" ? { duration: .6, ease: easeOut } : { duration: .45, ease: easeOut }}>
                <EditionVolume book={editionOf(shown)} coverRef={volume} startAngle={-34} minimal />
              </motion.div>}
            </AnimatePresence>
            {effect === "bookmark" && <motion.span className="cp-bookmark" aria-hidden initial={{ y: -54, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: .5, ease: easeOut }} />}
            {effect === "bookmarks" && <>
              <motion.span className="cp-bookmark cp-bookmark-a" aria-hidden initial={{ y: -54, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: .5, ease: easeOut }} />
              <motion.span className="cp-bookmark cp-bookmark-b" aria-hidden initial={{ y: -54, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: .5, ease: easeOut, delay: .16 }} />
            </>}
            {effect === "opening" && <motion.span className="cp-open-flash" aria-hidden initial={{ opacity: .0, scale: .7 }} animate={{ opacity: [0, .5, 0], scale: 1.4 }} transition={{ duration: .7, ease: easeOut }} />}
          </div>
        </div>

        <motion.div className="cp-info" initial={reduced ? false : "hidden"} animate={landed ? "show" : "hidden"}
          variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: .055, delayChildren: .08 } } }}>
          <motion.div variants={fade} className="cp-topline">
            <span className="cp-eyebrow">{draft.genre ?? "Catalogue edition"}</span>
            <details className="cp-menu">
              <summary aria-label="More book options"><Settings2 size={15} /></summary>
              <div>
                <button type="button" onClick={() => setEditing((value) => !value)}>{editing ? "Close editor" : "Edit details"}</button>
                {!onExplore && <button type="button" onClick={() => { close(); navigate(mapPath(toMapBook(draft))); }}>Explore Book Map</button>}
              </div>
            </details>
          </motion.div>

          <motion.div variants={fade}>
            <DialogTitle className={`cp-title cp-type-${editionArt(editionOf(draft)).type}`}>{draft.title}</DialogTitle>
            <DialogDescription className="cp-author">{draft.author}</DialogDescription>
            {reason ? <p className="cp-reason">{reason}</p> : null}
          </motion.div>

          <motion.ul variants={fade} className="cp-meta">
            {draft.rating ? <li><Stars value={draft.rating} size={12} /> {draft.rating.toFixed(1)}{draft.ratingSource ? <span className="cp-source"> · {draft.ratingSource}</span> : null}</li> : null}
            {draft.pageCount ? <li>{draft.pageCount} pages</li> : null}
            {draft.language ? <li>{draft.language}</li> : null}
            {draft.series ? <li>{draft.series}</li> : null}
          </motion.ul>

          <motion.div variants={fade} className="cp-synopsis-wrap">
            {description ? <>
              <p className="cp-synopsis" data-open={expanded || undefined}>{description}</p>
              {description.length > 260 && <button type="button" className="cp-more" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
                {expanded ? "Show less" : "Read more"}
              </button>}
            </> : <p className="cp-synopsis cp-muted">No description is available for this edition.</p>}
          </motion.div>

          {editing && <motion.div variants={fade} className="cp-editor">
            <label>Title<input value={draft.title} onChange={(event) => edit("title", event.target.value)} /></label>
            <label>Author<input value={draft.author} onChange={(event) => edit("author", event.target.value)} /></label>
            <label className="cp-wide">Cover image URL<input type="url" value={draft.coverUrl ?? ""} onChange={(event) => edit("coverUrl", event.target.value)} /></label>
            <label>Genre<input value={draft.genre ?? ""} onChange={(event) => edit("genre", event.target.value)} /></label>
            <label>Language<input value={draft.language ?? ""} onChange={(event) => edit("language", event.target.value)} /></label>
            <label>Pages<input type="number" min={1} value={draft.pageCount ?? ""} onChange={(event) => editNumber("pageCount", event.target.value)} /></label>
            <label>Year<input type="number" value={draft.publishedYear ?? ""} onChange={(event) => editNumber("publishedYear", event.target.value)} /></label>
            <label>Publisher<input value={draft.publisher ?? ""} onChange={(event) => edit("publisher", event.target.value)} /></label>
            <label>ISBN<input value={draft.isbn ?? ""} onChange={(event) => edit("isbn", event.target.value)} /></label>
            <label className="cp-wide">Description<textarea rows={3} value={draft.description ?? ""} onChange={(event) => edit("description", event.target.value)} /></label>
          </motion.div>}

          <motion.div variants={fade} className="cp-actions" role="group" aria-label="Save this book">
            <button type="button" className="cp-primary" aria-expanded={panel === "start"} onClick={() => setPanel(panel === "start" ? null : "start")} disabled={busy}>
              <BookOpen size={16} /> Start Reading
            </button>
            <div className="cp-secondary">
              <div className="cp-split">
                <button type="button" className="cp-wish" aria-pressed={wished} onClick={quickWish} disabled={busy}>
                  {wished ? <Check size={15} /> : <Bookmark size={15} />}{wished ? "On the wishlist" : "Add to Wishlist"}
                </button>
                <button type="button" className="cp-split-more" aria-label="Wishlist options" title="Choose readers and priority"
                  aria-expanded={panel === "wishlist"} onClick={() => setPanel(panel === "wishlist" ? null : "wishlist")} disabled={busy}>
                  <ChevronDown size={14} />
                </button>
              </div>
              <button type="button" aria-expanded={panel === "together"} onClick={() => setPanel(panel === "together" ? null : "together")} disabled={busy}><Users size={15} /> Read Together</button>
            </div>
            <button type="button" className="cp-tertiary" aria-expanded={panel === "read"} onClick={() => setPanel(panel === "read" ? null : "read")} disabled={busy}><CheckCheck size={14} /> Already Read</button>
            {localId && alreadyRead ? (
              <button type="button" className="cp-tertiary cp-details"
                title={readByNames ? `Read by ${readByNames}. Open the reading journal.` : "Open the reading journal."}
                onClick={() => { onClose(); openBook(localId, { book: editionOf(draft), source: volume.current ?? undefined }); }}>
                <BookCheck size={14} /> Reading details
                {readByNames ? <span className="cp-details-by">{readByNames}</span> : null}
              </button>
            ) : null}
          </motion.div>

          <AnimatePresence initial={false} mode="wait">
            {panel && <motion.div key={panel} className="cp-panel" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: .26, ease: easeOut }}>
              <div className="cp-panel-inner">
                {(panel === "start" || panel === "together") && <>
                  <div className="cp-row">
                    <label>Start date<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
                    <label>Current page<input type="number" min={0} max={draft.pageCount ?? undefined} value={currentPage} onChange={(event) => setCurrentPage(event.target.value)} /></label>
                  </div>
                  {panel === "together" && <>
                    <p className="cp-label">Reading with</p>
                    <ReaderPicker readers={readers} selected={togetherReaders} myUserId={myUserId} onToggle={(id) => setTogetherReaders((list) => toggleReader(list, id))} />
                    <p className="cp-hint-line">Each reader keeps a separate page and progress.</p>
                  </>}
                  <button type="button" className="cp-confirm" onClick={() => run(panel)} disabled={busy}>
                    {busy ? <Loader2 className="animate-spin" size={15} /> : <BookOpen size={15} />}
                    {panel === "together" ? "Start together" : "Start reading"}
                  </button>
                </>}
                {panel === "wishlist" && <>
                  <p className="cp-label">Priority</p>
                  <div className="cp-segment" role="group" aria-label="Wishlist priority">
                    {(["someday", "soon", "next"] as const).map((value) => <button key={value} type="button" aria-pressed={priority === value} onClick={() => setPriority(value)}>{value}</button>)}
                  </div>
                  <p className="cp-label">Readers</p>
                  <ReaderPicker readers={readers} selected={wishReaders} myUserId={myUserId} onToggle={(id) => setWishReaders((list) => toggleReader(list, id))} />
                  <button type="button" className="cp-confirm" onClick={() => run("wishlist")} disabled={busy}>
                    {busy ? <Loader2 className="animate-spin" size={15} /> : <Bookmark size={15} />} Add to wishlist
                  </button>
                </>}
                {panel === "read" && <>
                  <div className="cp-row">
                    <label>Finished on<input type="date" value={finishDate} onChange={(event) => setFinishDate(event.target.value)} /></label>
                    <label>Your rating
                      <span className="cp-rating" role="group" aria-label="Your rating">
                        {[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" aria-pressed={rating === value} onClick={() => setRating(rating === value ? 0 : value)} aria-label={`${value} star${value === 1 ? "" : "s"}`}><Star size={14} fill={rating >= value ? "currentColor" : "none"} /></button>)}
                      </span>
                    </label>
                  </div>
                  <label className="cp-wide">Notes (optional)<textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="What stayed with you?" /></label>
                  <button type="button" className="cp-confirm" onClick={() => run("read")} disabled={busy}>
                    {busy ? <Loader2 className="animate-spin" size={15} /> : <CheckCheck size={15} />} Save as read
                  </button>
                </>}
              </div>
            </motion.div>}
          </AnimatePresence>

          <motion.details variants={fade} className="cp-edition">
            <summary>Edition details</summary>
            <dl>
              {draft.isbn ? <><dt>ISBN</dt><dd>{draft.isbn}</dd></> : null}
              {draft.publisher ? <><dt>Publisher</dt><dd>{draft.publisher}</dd></> : null}
              {draft.publishedYear ? <><dt>Published</dt><dd>{draft.publishedYear}</dd></> : null}
              {draft.format ? <><dt>Format</dt><dd>{draft.format}</dd></> : null}
              {draft.series ? <><dt>Series</dt><dd>{draft.series}</dd></> : null}
              {draft.language ? <><dt>Language</dt><dd>{draft.language}</dd></> : null}
              {!draft.isbn && !published && !draft.format ? <dd>No edition details are recorded.</dd> : null}
            </dl>
          </motion.details>

          <motion.section variants={fade} className="cp-universe" aria-label="Explore its universe">
            <div className="cp-universe-head">
              <p><Sparkles size={13} /> Explore its universe</p>
              <button type="button" className="cp-link" onClick={() => { close(); if (onExplore) onExplore(draft); else navigate(mapPath(toMapBook(draft))); }}>{onExplore ? "Connections" : "Book Map"}</button>
            </div>
            {editions.length ? <div className="cp-alt">
              <p className="cp-label">Other editions</p>
              <div className="cp-alt-row">{editions.map((entry) => <button key={`${entry.title}-${entry.isbn ?? entry.coverUrl ?? ""}`} type="button" className="cp-chip" onClick={() => switchBook(entry)}>{[entry.publishedYear, entry.isbn?.slice(-4)].filter(Boolean).join(" · ") || entry.format || "Edition"}</button>)}</div>
            </div> : null}
            {related.length ? <div className="cp-shelf">
              {related.map((entry) => <button key={`${entry.title}-${entry.author}`} type="button" className="cp-shelf-item" onClick={() => switchBook(entry)}>
                <BookCover title={entry.title} author={entry.author} coverUrl={entry.coverUrl} />
                <span>{entry.title || "Untitled"}</span>
              </button>)}
            </div> : <p className="cp-hint-line">{relatedState === "loading" ? "Looking for related books…" : "No related books found yet."}</p>}
          </motion.section>
        </motion.div>
      </div>
    </DialogContent>
    {flier && createPortal(<motion.div className="cp-flier" aria-hidden
      initial={{ x: flier.from.left, y: flier.from.top, width: flier.from.width, height: flier.from.height, borderRadius: 3 }}
      animate={{ x: flier.to.left, y: flier.to.top, width: flier.to.width, height: flier.to.height, borderRadius: 4 }}
      transition={{ duration: closing ? .5 : .64, ease: easeOut }}
      onAnimationComplete={() => {
        setFlier(null);
        if (closing) onClose(); else setLanded(true);
      }}>
      <BookCover title={shown.title} author={shown.author} coverUrl={shown.coverUrl} />
    </motion.div>, document.body)}
  </Dialog>;
}

const fade = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: .4, ease: easeOut } } };
