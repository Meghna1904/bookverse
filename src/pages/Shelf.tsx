import { api } from "@/lib/data-api";
import { ShelfDisplay, type ShelfEntry, type ShelfReader, type ShelfSelection } from "@/components/bookverse/ShelfDisplay";
import { ShelfPreview } from "@/components/bookverse/ShelfPreview";
import shelfDolls from "@/assets/shelf-dolls.webp";
import { useBookTransition } from "@/components/bookverse/BookTransitionProvider";
import { normalize } from "@/lib/book-map";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/lib/bookverse";
import { cn } from "@/lib/utils";
import { bookBounds, shelfVolumeId } from "@/lib/shelf-motion";
import { readShelfOrders, reorderShelf, saveShelfOrders, type ShelfView } from "@/lib/shelf-layout";
import {
  normalizeDecor,
  readDecorLocal,
  saveDecorLocal,
  type DecorItem,
  type DecorMap,
} from "@/lib/shelf-decor";
import { useMutation, useQuery } from "@/lib/data-hooks";
import { ArrowDown, ArrowUp, BookOpen, Check, Grip, Paintbrush, RotateCcw, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import "./shelf.css";
import "@/components/bookverse/shelf-decor.css";

const SPINE_COLORS = [
  { name: "Forest", value: "#40523b" },
  { name: "Olive", value: "#75805f" },
  { name: "Sage", value: "#9aa786" },
  { name: "Terracotta", value: "#a75f3d" },
  { name: "Rust", value: "#8b4e32" },
  { name: "Antique gold", value: "#b99a55" },
  { name: "Ochre", value: "#c39a52" },
  { name: "Walnut", value: "#6e4b2f" },
  { name: "Ink", value: "#313339" },
  { name: "Dusty rose", value: "#b9857b" },
  { name: "Plum", value: "#6e5568" },
  { name: "Cream", value: "#dfcfb2" },
];


type SortBy = "title" | "author" | "rating" | "date" | "pages" | "custom";
const placedDecor = (items: DecorItem[] = []) => items.filter((item) => !item.id.startsWith("seed-"));
const modes = [
  { value: "spine", label: "Spines" }, { value: "cover", label: "Covers" },
  { value: "stack", label: "Stacks" }, { value: "catalogue", label: "Catalogue" },
] as const;
const sortOptions: { value: SortBy; label: string }[] = [
  { value: "title", label: "Title" }, { value: "author", label: "Author" }, { value: "rating", label: "Rating" },
  { value: "date", label: "Date finished" }, { value: "pages", label: "Page count" }, { value: "custom", label: "Custom order" },
];

export default function Shelf() {
  const data = useQuery(api.books.shelf);
  const setSpineColor = useMutation(api.books.setSpineColor);
  const saveDecor = useMutation(api.shelf.saveDecor);
  const storedDecor = useQuery(api.shelf.decor);
  const memories = useQuery(api.books.memories);
  const { openBook } = useBookTransition();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortBy>("title");
  const [descending, setDescending] = useState(false);
  const [readerFilter, setReaderFilter] = useState("all");
  const [mode, setMode] = useState<ShelfView>("spine");
  const [arranging, setArranging] = useState(false);
  const [orders, setOrders] = useState(readShelfOrders);
  const [selection, setSelection] = useState<ShelfSelection | null>(null);
  const [paintMode, setPaintMode] = useState(false);
  const [colorTarget, setColorTarget] = useState<ShelfEntry | null>(null);
  const [savingColor, setSavingColor] = useState(false);
  const [decor, setDecor] = useState<DecorMap>(readDecorLocal);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [frameCaption, setFrameCaption] = useState<string>();
  const [offscreen, setOffscreen] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);
  const decorRef = useRef(decor);
  const saveTimer = useRef<number | undefined>(undefined);
  const appliedServer = useRef(false);
  decorRef.current = decor;

  const items: ShelfEntry[] = data?.items ?? [];
  const readers: ShelfReader[] = data?.readers ?? [];
  const words = normalize(query).split(" ").filter(Boolean);
  const filtered = words.length > 0;

  // The household row holds the arrangement; the browser copy answers at once.
  useEffect(() => {
    if (appliedServer.current || storedDecor === undefined) return;
    appliedServer.current = true;
    if (Object.keys(storedDecor).length) setDecor((current) => ({ ...normalizeDecor(storedDecor), ...current }));
  }, [storedDecor]);

  useEffect(() => () => window.clearTimeout(saveTimer.current), []);

  // Quiet the miniature world when it is out of sight or the tab is in the background.
  useEffect(() => {
    const node = pageRef.current;
    if (node) {
      const observer = new IntersectionObserver(([entry]) => setOffscreen(!entry.isIntersecting), { threshold: 0 });
      observer.observe(node);
      const onVisibility = () => setTabHidden(document.hidden);
      document.addEventListener("visibilitychange", onVisibility);
      return () => {
        observer.disconnect();
        document.removeEventListener("visibilitychange", onVisibility);
      };
    }
  }, []);

  const scheduleSave = (next: DecorMap) => {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      void saveDecor(next).catch(() => undefined);
    }, 600);
  };

  const commitDecor = (next: DecorMap) => {
    decorRef.current = next;
    setDecor(next);
    saveDecorLocal(next);
    scheduleSave(next);
  };

  const mutateDecor = (reader: ShelfReader, change: (list: DecorItem[]) => DecorItem[]) => {
    const current = decorRef.current;
    const base = current[reader.userId] ?? [];
    commitDecor({ ...current, [reader.userId]: change(base) });
  };

  const patchDecor = (reader: ShelfReader, id: string, patch: Partial<DecorItem>) => {
    mutateDecor(reader, (list) => list.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const ordered = (readerId: string) => {
    const entries = items.filter((entry) => entry.records.some((record) => record.readerId === readerId));
    const custom = new Map((orders[readerId] ?? []).map((id, index) => [id, index]));
    const numberFor = (entry: ShelfEntry) => {
      const record = entry.records.find((item) => item.readerId === readerId);
      return sort === "rating" ? record?.rating : sort === "date" ? record?.completionDate : entry.book.pageCount;
    };
    return entries.sort((a, b) => {
      const byTitle = a.book.title.localeCompare(b.book.title);
      if (sort === "custom") return ((custom.get(a.book._id) ?? Infinity) - (custom.get(b.book._id) ?? Infinity)) || byTitle;
      if (sort === "title") return descending ? -byTitle : byTitle;
      if (sort === "author") {
        const value = (a.book.author ?? "").localeCompare(b.book.author ?? "") || byTitle;
        return descending ? -value : value;
      }
      const first = numberFor(a);
      const second = numberFor(b);
      if (first == null) return second == null ? byTitle : 1;
      if (second == null) return -1;
      return (descending ? second - first : first - second) || byTitle;
    });
  };

  const sections = readers.filter((reader) => readerFilter === "all" || reader.userId === readerFilter).map((reader) => ({
    reader,
    entries: ordered(reader.userId).filter(({ book }) => {
      const text = normalize(`${book.title} ${book.author ?? ""}`);
      return words.every((word) => text.includes(word));
    }),
  }));

  const move = (reader: string, moving: string, target: string, after: boolean) => {
    const ids = ordered(reader).map(({ book }) => book._id);
    const updated = reorderShelf(ids, moving, target, after);
    if (updated === ids) return;
    const next = { ...orders, [reader]: updated };
    setOrders(next);
    saveShelfOrders(next);
  };
  const setDisplayMode = (next: ShelfView) => {
    if (next !== "spine") setPaintMode(false);
    setMode(next);
  };
  const showBook = (selected: ShelfSelection) => {
    const anchor = document.getElementById(shelfVolumeId(selected.origin.bookId, selected.reader.userId));
    const cover = selected.origin.presentation === "catalogue" || selected.origin.presentation === "cover";
    const visual = cover ? anchor?.querySelector<HTMLElement>(".cover-shell") : anchor?.querySelector("button");
    const bounds = visual ? bookBounds(visual) : selected.origin.bounds;
    setSelection(null);
    openBook(selected.origin.bookId, { book: selected.origin, source: visual, shelf: { ...selected.origin, bounds }, focus: anchor?.querySelector("button") });
  };

  const framed = (memories?.items ?? []).find((item) => item.status === "completed" && item.together)
    ?? (memories?.items ?? []).find((item) => item.status === "completed");

  return (
    <div className="shelf-page" ref={pageRef} data-decor-paused={offscreen || tabHidden ? "true" : undefined}>
      <header className="shelf-heading">
        <h1>Our Shelf</h1>
        <Button asChild variant="ghost" size="sm"><Link to="/discover"><BookOpen size={15} /> Add a book</Link></Button>
      </header>
      <div className="shelf-toolbar">
        <label className="shelf-search"><Search size={16} aria-hidden /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search titles or authors" aria-label="Search titles or authors" /></label>
        <div className="shelf-toolbar-group" role="group" aria-label="Reader">
          <button type="button" aria-pressed={readerFilter === "all"} onClick={() => setReaderFilter("all")}>Both shelves</button>
          {readers.map((reader) => <button key={reader.userId} type="button" aria-pressed={readerFilter === reader.userId} onClick={() => setReaderFilter(reader.userId)}>{reader.displayName}</button>)}
        </div>
        <div className="shelf-toolbar-group" role="group" aria-label="Shelf view">
          {modes.map(({ value, label }) => <button key={value} type="button" aria-pressed={mode === value} onClick={() => setDisplayMode(value)}>{label}</button>)}
        </div>
        <div className="shelf-toolbar-group shelf-sort">
          <select value={sort} aria-label="Sort books by" onChange={(event) => {
            const value = event.target.value as SortBy;
            setSort(value);
            setDescending(value === "rating" || value === "date" || value === "pages");
            setArranging(value === "custom");
          }}>
            {sortOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button type="button" aria-label={descending ? "Sort ascending" : "Sort descending"} title={descending ? "Sort ascending" : "Sort descending"}
            disabled={sort === "custom"} onClick={() => setDescending(!descending)}>
            {descending ? <ArrowDown size={15} /> : <ArrowUp size={15} />}
          </button>
          <button type="button" aria-pressed={arranging} onClick={() => {
            setArranging(!arranging); setSort(arranging ? "title" : "custom"); setPaintMode(false); setDescending(false);
          }}><Grip size={14} /> Arrange</button>
          <button type="button" aria-pressed={paintMode} onClick={() => {
            setPaintMode(!paintMode); setMode("spine"); setArranging(false);
          }}><Paintbrush size={14} /> Paint</button>
        </div>
      </div>
      {arranging && <p className="shelf-mode-note">Drag books within a shelf, or open a book to use the move controls.</p>}
      {paintMode && <p className="shelf-mode-note">Choose a spine to paint it or restore its cover colour.</p>}
      {data === undefined ? <div className="wood-bookcase shelf-placeholder" role="status">Opening the shelves…</div> : (
        <>
          <div className="shelf-top-display">
            <img src={shelfDolls} width={820} height={597} alt="Matildaa and Whiskeyy sitting on the bookcase beside a pot of flowers" draggable={false} />
          </div>
          <div className="wood-bookcase">
            <div className="wood-crown" />
            <div className="relative mt-1.5">
              <div className="wood-side wood-side-left" />
              <div className="wood-side wood-side-right" />
              <div className="wood-interior mx-[0.95rem]">
                <div className="shelf-pair" data-single={readerFilter !== "all" || undefined} data-view={mode}>
                  {sections.map(({ reader, entries }) => <div className="shelf-column" key={reader.userId}>
                    <ShelfDisplay reader={reader} entries={entries} filtered={filtered} mode={mode} paintMode={paintMode}
                      arranging={arranging}
                      decor={{
                        readerName: reader.displayName,
                        items: placedDecor(decor[reader.userId]),
                        onChange: (id, patch) => patchDecor(reader, id, patch),
                        onMemory: (item) => { setFrameCaption(item.memory); setMemoryOpen(true); },
                      }}
                      onOpen={showBook} onInspect={setSelection} onPaint={setColorTarget} onReorder={move} />
                  </div>)}
                  {readerFilter === "all" && readers.length < 2 && <div className="shelf-column shelf-reader-display">
                    <div className="reader-plaque-row"><div className="wood-nameplate"><span className="wood-nameplate-name">Second shelf</span></div></div>
                    <div className="shelf-stage"><div className="shelf-empty-note"><Link to="/profiles">Manage readers</Link></div><div className="wood-board" /></div>
                  </div>}
                </div>
              </div>
            </div>
            <div className="wood-plinth mt-1.5" />
          </div>
        </>
      )}

      <Dialog open={Boolean(selection)} onOpenChange={(open) => !open && setSelection(null)}>
        {selection && <ShelfPreview key={selection.origin.bookId} selected={selection}
          neighbours={arranging ? ordered(selection.reader.userId).map(({ book }) => book._id) : []}
          onOpen={() => showBook(selection)}
          onMove={(target, after) => move(selection.reader.userId, selection.origin.bookId, target, after)} />}
      </Dialog>

      <Dialog open={memoryOpen} onOpenChange={setMemoryOpen}>
        <DialogContent className="bg-card sm:max-w-sm">
          <DialogHeader>
            <p className="label-caps">Framed on the shelf</p>
            <DialogTitle className="font-display text-2xl">{frameCaption || "Our reading room"}</DialogTitle>
            <DialogDescription>
              {framed ? `The last book we finished together: ${framed.title}.` : "A shared memory waiting for its first book."}
            </DialogDescription>
          </DialogHeader>
          {framed ? (
            <div className="rounded-md border border-border/70 bg-background/60 px-3 py-2.5">
              <p className="font-display text-lg leading-tight">{framed.title}</p>
              <p className="text-[0.72rem] text-muted-foreground">{framed.author}</p>
              {framed.review ? <p className="mt-2 line-clamp-4 text-[0.76rem] leading-relaxed text-muted-foreground">“{framed.review}”</p> : null}
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setMemoryOpen(false)}>Close</Button>
            <Button asChild className="rounded-full bg-forest text-primary-foreground">
              <Link to="/memories" onClick={() => setMemoryOpen(false)}>Open memories</Link>
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(colorTarget)} onOpenChange={(open) => !open && setColorTarget(null)}>
        <DialogContent className="bg-card sm:max-w-md">
          <DialogHeader>
            <p className="label-caps">Spine colours</p>
            <DialogTitle className="font-display text-2xl">
              {colorTarget?.book.title ?? "Choose a colour"}
            </DialogTitle>
            <DialogDescription>
              Pick a book-cloth colour for this spine. Both readers will see it on the
              shared shelf.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-4 gap-2 pt-1 sm:grid-cols-6">
            {SPINE_COLORS.map((color) => {
              const selected = colorTarget?.book.spineColor === color.value;
              return (
                <button
                  key={color.value}
                  type="button"
                  title={color.name}
                  aria-label={color.name}
                  aria-pressed={selected}
                  disabled={savingColor}
                  onClick={async () => {
                    if (!colorTarget) return;
                    setSavingColor(true);
                    try {
                      await setSpineColor({
                        bookId: colorTarget.book._id,
                        color: color.value,
                      });
                      setColorTarget(null);
                      toast.success(`Spine painted ${color.name.toLowerCase()}.`);
                    } catch (error) {
                      toast.error(errorMessage(error));
                    } finally {
                      setSavingColor(false);
                    }
                  }}
                  className={cn(
                    "relative aspect-square rounded-md border-2 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md",
                    selected
                      ? "border-forest ring-2 ring-forest/25 ring-offset-2"
                      : "border-background",
                  )}
                  style={{ backgroundColor: color.value }}
                >
                  {selected ? (
                    <span className="absolute inset-0 m-auto flex size-5 items-center justify-center rounded-full bg-white/90 text-forest shadow-sm">
                      <Check className="size-3" strokeWidth={2.5} />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between gap-3 border-t border-border/70 pt-3">
            <span className="text-[0.64rem] text-muted-foreground">
              {colorTarget?.book.spineColor
                ? "This spine has a custom colour."
                : "The spine follows the front cover."}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              disabled={savingColor || !colorTarget?.book.spineColor}
              onClick={async () => {
                if (!colorTarget) return;
                setSavingColor(true);
                try {
                  await setSpineColor({ bookId: colorTarget.book._id, color: null });
                  setColorTarget(null);
                  toast.success("Cover colour restored.");
                } catch (error) {
                  toast.error(errorMessage(error));
                } finally {
                  setSavingColor(false);
                }
              }}
            >
              <RotateCcw className="mr-2 size-3.5" /> Match cover
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
