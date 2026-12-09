import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { Ellipsis } from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { ShelfDecorLayer, type ShelfDecorLayerProps } from "./ShelfDecorLayer";
import type { Doc, Id } from "@/lib/db-types";
import { formatDate } from "@/lib/bookverse";
import { bookBounds, shelfVolumeId, type ShelfOrigin } from "@/lib/shelf-motion";
import { shelfRows, shelfStacks, type ShelfView } from "@/lib/shelf-layout";
import { spineDimensions, type SpineBook } from "@/lib/spine-art";
import { spring } from "@/lib/motion";
import { editionCoverUrl } from "@/lib/cover-palette";
import { BookSpine } from "./BookSpine";
import { BookCover, Stars } from "./primitives";

export type ShelfReader = { userId: Id<"users">; displayName: string };
export type ShelfEntry = { book: Doc<"books">; records: Doc<"readingRecords">[] };
export type ShelfSelection = { reader: ShelfReader; entry: ShelfEntry; origin: ShelfOrigin };

const spineMetadata = ({ book }: ShelfEntry): SpineBook => ({
  title: book.title, author: book.author, coverUrl: editionCoverUrl(book.coverUrl, book.isbn), isbn: book.isbn,
  spineColor: book.spineColor, pageCount: book.pageCount, format: book.format,
  genre: book.genre, publisher: book.publisher, series: book.series,
});

export function ShelfDisplay({ reader, entries, filtered, mode, paintMode, arranging, decor, onOpen, onInspect, onPaint, onReorder }: {
  reader: ShelfReader;
  entries: ShelfEntry[];
  filtered: boolean;
  mode: ShelfView;
  paintMode: boolean;
  arranging: boolean;
  decor?: ShelfDecorLayerProps;
  onOpen: (selection: ShelfSelection) => void;
  onInspect: (selection: ShelfSelection) => void;
  onPaint: (entry: ShelfEntry) => void;
  onReorder: (reader: string, moving: string, target: string, after: boolean) => void;
}) {
  const reduced = useReducedMotion();
  const shelf = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(300);
  const [dragging, setDragging] = useState<string>();
  const [dropTarget, setDropTarget] = useState<string>();
  useEffect(() => {
    const section = shelf.current;
    if (!section) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setWidth(entry.contentRect.width);
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const items = entries.map((entry) => {
    const volume = spineMetadata(entry);
    const spec = spineDimensions(volume);
    const record = entry.records.find((row) => row.readerId === reader.userId);
    return { entry, volume, spec, record, width: 25 + spec.thickness * 17,
      stackHeight: 18 + spec.thickness * 22, coverWidth: Math.min(117, 89 + spec.thickness * 32) };
  });
  const run = Math.max(88, width - 18);
  const pileWidth = Math.min(158, Math.max(108, (run - 15) / 2));
  const pileRows = shelfRows(shelfStacks(items, 200, (book) => book.stackHeight), run, () => pileWidth, 14);
  const rows = shelfRows(items, run, (book) => mode === "spine" ? book.width : book.coverWidth, mode === "spine" ? 3 : 10, 9);

  const renderBook = (item: typeof items[number], leaning = false) => {
    const { entry, volume, spec, record } = item;
    const bookId = entry.book._id;
    const id = shelfVolumeId(bookId, reader.userId);
    const selectBook = (event: MouseEvent<HTMLButtonElement>, spineTint?: string, preview = false) => {
      if (paintMode) { onPaint(entry); return; }
      const button = preview ? document.getElementById(id)?.querySelector(".shelf-display-handle button") : event.currentTarget;
      if (!button) return;
      const target = mode === "catalogue" || mode === "cover" ? button.querySelector(".cover-shell") ?? button : button;
      const select = preview || arranging ? onInspect : onOpen;
      select({ reader, entry, origin: {
        ...volume, bookId, readerId: reader.userId, spineTint, presentation: mode,
        bounds: bookBounds(target), scrollY: window.scrollY, scrollX: target.closest(".shelf-scroll")?.scrollLeft ?? 0,
      } });
    };

    return (
      <motion.div key={bookId} id={id} className="shelf-display-volume"
        data-map-source data-drop={dropTarget === bookId || undefined} data-dragging={dragging === bookId || undefined}
        data-leaning={leaning || undefined}
        style={mode === "spine" ? { width: item.width, height: spec.height }
          : mode === "cover" ? { width: item.coverWidth } : mode === "stack" ? { height: item.stackHeight } : undefined}
        layout={reduced ? false : "position"} layoutId={reduced ? undefined : id}
        initial={reduced ? false : { y: -5 }} animate={{ y: 0 }} exit={reduced ? undefined : { opacity: 0, y: -8 }}
        transition={reduced ? { duration: 0 } : { ...spring, layout: spring }}>
        <div className="shelf-display-handle"
        draggable={arranging}
        onDragStart={(event) => {
          if (!arranging) { event.preventDefault(); return; }
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", bookId);
          setDragging(bookId);
        }}
        onDragOver={(event) => {
          if (!arranging || !dragging || dragging === bookId) return;
          event.preventDefault(); event.dataTransfer.dropEffect = "move"; setDropTarget(bookId);
        }}
        onDragLeave={(event) => {
          if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDropTarget(undefined);
        }}
        onDrop={(event) => {
          if (!arranging || !dragging) return;
          event.preventDefault();
          const bounds = event.currentTarget.getBoundingClientRect();
          const after = mode === "stack" ? event.clientY < bounds.top + bounds.height / 2
            : mode === "catalogue" ? event.clientY > bounds.top + bounds.height / 2
            : event.clientX > bounds.left + bounds.width / 2;
          onReorder(reader.userId, dragging, bookId, after);
          setDragging(undefined); setDropTarget(undefined);
        }}
        onDragEnd={() => { setDragging(undefined); setDropTarget(undefined); }}>
        {mode === "spine" ? <BookSpine book={volume} onClick={selectBook} className={paintMode ? "shelf-paint-highlight" : undefined} />
          : mode === "stack" ? <div className="shelf-flat-spine" style={{ width: item.stackHeight, height: pileWidth - 5 }}><BookSpine book={volume} onClick={selectBook} layFlat /></div>
          : mode === "cover" ? (
            <motion.button type="button" aria-label={`Open ${volume.title}`} className="shelf-display-cover" onClick={selectBook}
              whileHover={!reduced ? { y: -5 } : undefined} whileTap={!reduced ? { scale: .985 } : undefined} transition={spring}>
              <BookCover title={volume.title} author={volume.author} coverUrl={volume.coverUrl} />
            </motion.button>
          ) : (
            <button type="button" className="shelf-catalogue-row" aria-label={`Open ${volume.title}`} onClick={selectBook}>
              <BookCover title={volume.title} author={volume.author} coverUrl={volume.coverUrl} />
              <span><strong>{volume.title}</strong><small>{volume.author}</small></span>
              <span className="shelf-catalogue-meta">{record?.rating ? <Stars value={record.rating} size={11} /> : null}<small>{volume.pageCount ? `${volume.pageCount} pages` : formatDate(record?.completionDate)}</small></span>
            </button>
          )}
        </div>
        {!paintMode && !arranging && <button type="button" className="shelf-preview-button" aria-label={`Preview ${volume.title}`} onClick={(event) => selectBook(event, undefined, true)}><Ellipsis size={15} aria-hidden /></button>}
      </motion.div>
    );
  };

  const ledge = decor && decor.items.length > 0 ? <ShelfDecorLayer {...decor} /> : null;
  const stage = (children: ReactNode) => (
    <div className="shelf-stage">{children}<div className="wood-board" />{ledge}</div>
  );

  return (
    <section ref={shelf} className="shelf-reader-display" aria-label={`${reader.displayName}’s shelf`}>
      <div className="reader-plaque-row">
        <div className="wood-nameplate"><span className="wood-nameplate-name">{reader.displayName}</span>
          <span className="wood-nameplate-label">{entries.length} {entries.length === 1 ? "volume" : "volumes"}</span></div>
      </div>
      <LayoutGroup id={reader.userId}>
        {!items.length ? stage(<div className="shelf-empty-note">{filtered ? "No matching books." : "No finished books yet."}</div>)
          : mode === "catalogue" ? stage(<div className="shelf-catalogue"><AnimatePresence initial={false}>{items.map((item) => renderBook(item))}</AnimatePresence></div>)
          : mode === "stack" ? pileRows.map((piles, index) => (
            <div className="shelf-stage" key={index}>
              <motion.div className="shelf-scroll" layoutScroll><div className="shelf-display-row shelf-display-stacks">
                {piles.map((pile, column) => <div key={column} className="shelf-display-pile" style={{ width: pileWidth }}><AnimatePresence initial={false}>{pile.map((item) => renderBook(item))}</AnimatePresence></div>)}
              </div></motion.div><div className="wood-board" />{index === 0 ? ledge : null}
            </div>
          )) : rows.map((row, index) => (
            <div className="shelf-stage" key={index}>
              <motion.div className="shelf-scroll" layoutScroll><div className={`shelf-display-row shelf-display-${mode}`}>
                <AnimatePresence initial={false}>{row.map((item, i) => renderBook(item, mode === "spine" && row.length <= 2 && i === row.length - 1))}</AnimatePresence>
                {mode === "spine" && <span className="shelf-bookend" aria-hidden="true" />}
              </div></motion.div><div className="wood-board" />{index === 0 ? ledge : null}
            </div>
          ))}
      </LayoutGroup>
    </section>
  );
}
