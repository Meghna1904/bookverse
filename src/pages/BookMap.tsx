import { ChevronDown, Grid2X2, List, Network, RotateCcw, Search } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { api } from "@/lib/data-api";
import { useQueryState } from "@/lib/data-hooks";
import { CURATED_BOOKS, spinePalette } from "@/lib/bookverse";
import { editionArt, sampleCoverAccent, type EditionBook } from "@/lib/edition-art";
import { connections, kinds, mapBookKey, mapCover, mapPath, mergeBook, normalize, sameWork, uniqueBooks, type Connection, type Kind, type MapBook } from "@/lib/book-map";
import { findNeighbours, resolveCatalogueBook, searchCatalogue } from "@/lib/book-map-catalogue";
import { connectionColors, visibleConnections } from "@/lib/book-map-layout";
import { reveal } from "@/lib/motion";
import { BookCover } from "@/components/bookverse/primitives";
import { BookMapCanvas } from "@/components/bookverse/BookMapCanvas";
import { CataloguePreview } from "@/components/bookverse/CataloguePreview";
import { BookOpeningScene } from "@/components/bookverse/BookOpeningScene";
import type { BookMapState } from "@/components/bookverse/BookMapLink";
import "./book-map.css";

const empty: MapBook[] = [];
const starter = CURATED_BOOKS[0];

const toEditionBook = (book: MapBook): EditionBook => ({
  title: book.title || "Book", author: book.author, isbn: book.isbn, coverUrl: mapCover(book),
  pageCount: book.pageCount, format: book.format, genre: book.genre,
});

function useMobileMap() {
  const [mobile, setMobile] = useState(() => typeof matchMedia === "function" && matchMedia("(max-width: 699px)").matches);
  useEffect(() => {
    const media = matchMedia("(max-width: 699px)");
    const update = () => setMobile(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return mobile;
}

export default function BookMap() {
  const { data, error } = useQueryState(api.books.mapLibrary);
  const library = data ?? empty;
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const route = location.state as BookMapState | null;
  const seed = useMemo<MapBook>(() => {
    const saved = library.find((entry) => entry.localId === params.get("book"));
    if (route?.book) return saved ? mergeBook(saved, route.book) : route.book;
    if (saved) return saved;
    const workId = params.get("work");
    if (workId && /^OL\d+W$/.test(workId)) return { workId, title: "", author: "Unknown author" };
    const title = params.get("title");
    return title ? { title, author: params.get("author") || "Unknown author", isbn: params.get("isbn") || undefined } : starter;
  }, [params, library, route]);

  if (params.has("book") && (data || !route?.book) && !library.some((book) => book.localId === params.get("book"))) {
    return <div className="book-map map-wait"><h1>Book Map</h1><p role="status">{data || error ? "This saved book is unavailable." : "Opening your book…"}</p><Link to="/book-map">Open Book Map</Link></div>;
  }

  return <MapRoom seed={seed} route={route} library={library} libraryError={Boolean(error)} navigate={navigate} />;
}

function MapRoom({ seed, route, library, libraryError, navigate }: {
  seed: MapBook; route: BookMapState | null; library: MapBook[]; libraryError: boolean; navigate: ReturnType<typeof useNavigate>;
}) {
  const mobile = useMobileMap();
  const reduced = useReducedMotion();
  const routeKey = mapBookKey(seed);
  const [remote, setRemote] = useState<{ seed: MapBook; book: MapBook; entries: MapBook[]; offline: boolean }>();
  const [selection, setSelection] = useState<{ key: string; book: MapBook; entry?: Connection }>();
  const [filter, setFilter] = useState<{ key: string; value: Kind | "all" }>();
  const [expanded, setExpanded] = useState<{ key: string; values: Kind[] }>();
  const [view, setView] = useState<"map" | "list">("map");
  const [reset, setReset] = useState(0);
  const [tint, setTint] = useState<{ url: string; color: string }>();
  const [previewOrigin, setPreviewOrigin] = useState<DOMRect>();
  const [flip, setFlip] = useState<{ key: number; book: MapBook; entry?: Connection; from?: DOMRect; short: boolean }>();
  const flipSequence = useRef(0);
  const lastFlip = useRef(-Infinity);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<{ query: string; results: MapBook[]; pending?: boolean; offline?: boolean }>();
  const searchRequest = useRef(0);
  const searchInput = useRef<HTMLInputElement>(null);

  const result = remote?.seed === seed ? remote : undefined;
  const root = result?.book ?? seed;
  const nearby = route?.nearby ?? empty;
  const pool = useMemo(() => [...library, ...CURATED_BOOKS, ...nearby, ...(result?.entries ?? [])], [library, nearby, result?.entries]);
  const all = useMemo(() => connections(root, pool, library), [root, pool, library]);
  const active = selection?.key === routeKey ? selection : undefined;
  const storedKind = filter?.key === routeKey ? filter.value : "all";
  const kind = storedKind !== "all" && !all.some((entry) => entry.kind === storedKind) ? "all" : storedKind;
  const groups = (Object.keys(kinds) as Kind[]).filter((group) => all.some((entry) => entry.kind === group));
  const more = expanded?.key === routeKey ? expanded.values : [];
  const shown = useMemo(() => visibleConnections(all, kind, expanded?.key === routeKey ? expanded.values : [], kind === "all" ? (mobile ? 12 : 18) : (mobile ? 8 : 12)), [all, kind, expanded, routeKey, mobile]);
  const trail = route?.trail?.length ? route.trail : [seed];
  const base = editionArt(root).accent ?? spinePalette(root.title).bg;
  const tone = tint?.url && tint.url === root.coverUrl ? tint.color : base;

  useEffect(() => {
    if (seed.privateEdition) return;
    let current = true;
    void (async () => {
      let resolved = seed;
      let failed = false;
      try { resolved = mergeBook(seed, await resolveCatalogueBook(seed)); }
      catch { failed = true; }
      if (!current) return;
      const neighbours = resolved.title ? await findNeighbours(resolved) : { books: [], offline: false };
      if (current) setRemote({ seed, book: resolved, entries: neighbours.books, offline: failed || neighbours.offline });
    })();
    return () => { current = false; };
  }, [seed]);

  useEffect(() => {
    if (!root.coverUrl) return;
    const url = root.coverUrl;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      try {
        const color = sampleCoverAccent(image)?.replace(/rgb\(([^)]+)\)/, (_, channels: string) => `rgb(${channels.replace(/ /g, ",")})`);
        if (color) setTint({ url, color });
      } catch { /* Some cover hosts don't allow colour sampling. */ }
    };
    image.src = url;
    return () => { image.onload = null; };
  }, [root.coverUrl]);

  const dismissSearch = () => { searchRequest.current += 1; setSearch(undefined); };
  const closePreview = () => setSelection(undefined);
  const explore = (next: MapBook) => {
    dismissSearch();
    setQuery("");
    closePreview();
    if (sameWork(next, root)) return;
    const local = library.find((book) => sameWork(book, next));
    const book = local ? mergeBook(local, next) : next;
    const seen = trail.findIndex((entry) => sameWork(entry, book));
    const nextTrail = seen >= 0 ? trail.slice(0, seen + 1) : [...trail.slice(-23), book];
    navigate(mapPath(book), { state: { book, trail: nextTrail, nearby: [root, ...shown.map((entry) => entry.book)].filter((entry) => !entry.privateEdition) } satisfies BookMapState, preventScrollReset: true });
  };

  const lookup = async (event: FormEvent) => {
    event.preventDefault();
    const text = query.trim();
    if (text.length < 2) return;
    const token = ++searchRequest.current;
    const needle = normalize(text);
    const saved = needle ? uniqueBooks(pool).filter((book) => normalize(`${book.title} ${book.author} ${book.isbn ?? ""}`).includes(needle)).slice(0, 8) : [];
    setSearch({ query: text, results: saved, pending: true });
    try {
      const found = await searchCatalogue(text);
      if (token === searchRequest.current) setSearch({ query: text, results: uniqueBooks([...saved, ...found]).slice(0, 15) });
    } catch {
      if (token === searchRequest.current) setSearch({ query: text, results: saved, offline: true });
    }
  };

  /** Page-turning flight from the cover on the ring, then the exhibition preview. */
  const inspect = (book: MapBook, entry?: Connection, bounds?: DOMRect) => {
    const short = performance.now() - lastFlip.current < 14_000;
    lastFlip.current = performance.now();
    setPreviewOrigin(bounds && bounds.width > 0 ? bounds : undefined);
    setFlip({ key: ++flipSequence.current, book, entry, from: bounds && bounds.width > 0 ? bounds : undefined, short });
  };
  const enterList = () => { closePreview(); setView(view === "map" ? "list" : "map"); };
  const resetTrail = () => {
    setSelection(undefined);
    setFlip(undefined);
    dismissSearch();
    setQuery("");
    setFilter(undefined);
    setExpanded(undefined);
    setReset((value) => value + 1);
    navigate("/book-map");
  };

  return (
    <div className="book-map" onKeyDown={(event) => { if (event.key === "Escape" && search) { dismissSearch(); searchInput.current?.focus(); } }}>
      <motion.header className="map-heading" initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={reveal}>
        <div><h1>Book Map</h1><p>Drag to turn the orbits. Select a book to see its connection.</p></div>
        <div className="map-search" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) dismissSearch(); }}>
          <form role="search" onSubmit={lookup}>
            <Search aria-hidden size={18} />
            <input ref={searchInput} aria-label="Find a book by title, author or ISBN" placeholder="Title, author or ISBN" value={query} onChange={(event) => setQuery(event.target.value)} />
            <button type="submit" disabled={query.trim().length < 2}>Search</button>
          </form>
          {search && <div className="map-search-results">
            <p role="status">{search.pending ? "Searching Open Library…" : search.offline ? "Open Library is unavailable. Showing matches from BookVerse." : `${search.results.length} matches for “${search.query}”`}</p>
            <ul>{search.results.map((book) => <li key={mapBookKey(book)}><button type="button" onClick={() => explore(book)}>
              <BookCover title={book.title} author={book.author} coverUrl={mapCover(book)} />
              <span><strong>{book.title}</strong><small>{book.author}</small></span>
            </button></li>)}</ul>
          </div>}
        </div>
      </motion.header>

      <div className="map-navigation">
        <div className="map-centre-title" aria-live="polite"><strong>{root.title || "Opening book…"}</strong>{root.title && <span>{root.author}</span>}</div>
        <button className="map-control" type="button" onClick={enterList}>{view === "map" ? <List size={16} /> : <Network size={16} />}{view === "map" ? "List view" : "Map view"}</button>
      </div>
      <div className="map-stage-wrap">
        {view === "map" ? <BookMapCanvas key={reset} book={root} rootKey={routeKey} connections={all} items={shown} mobile={mobile} selected={active?.book} onSelect={inspect} tint={tone} /> : (
          <div className="map-list">
            <button type="button" className="map-list-row" onClick={() => inspect(root)}><BookCover title={root.title} author={root.author} coverUrl={mapCover(root)} /><span><strong>{root.title}</strong><small>{root.author} · Centre book</small></span></button>
            {groups.filter((group) => kind === "all" || group === kind).map((group) => (
              <details key={group} open className="map-list-cluster">
                <summary>{kinds[group]}</summary>
                <ul>{all.filter((entry) => entry.kind === group).map((entry) => <li key={mapBookKey(entry.book)}>
                  <button type="button" className="map-list-row" onClick={() => inspect(entry.book, entry)}>
                    <BookCover title={entry.book.title} author={entry.book.author} coverUrl={mapCover(entry.book)} />
                    <span><strong>{entry.book.title}</strong><small>{entry.book.author}</small><small>{entry.reason}</small></span>
                  </button>
                </li>)}</ul>
              </details>
            ))}
          </div>
        )}
        {flip && <BookOpeningScene key={flip.key}
          flight={{ key: flip.key, book: toEditionBook(flip.book), from: flip.from ? { bounds: flip.from } : undefined, short: flip.short, catalogue: true }}
          reduced={Boolean(reduced)} onCancel={() => setFlip(undefined)}
          onComplete={() => { setPreviewOrigin(undefined); setSelection({ key: routeKey, book: flip.book, entry: flip.entry }); setFlip(undefined); }} />}
        {active && !flip && <CataloguePreview key={mapBookKey(active.book)} book={active.book} origin={previewOrigin} reason={active.entry?.reason}
          onExplore={(next) => explore(next)} onClose={closePreview} />}
      </div>

      <div className="map-filter-row">
        <div className="map-filters" role="group" aria-label="Filter relationships">
          <button type="button" aria-pressed={kind === "all"} onClick={() => setFilter({ key: routeKey, value: "all" })}>All connections</button>
          {groups.map((group) => <button key={group} type="button" aria-pressed={kind === group} onClick={() => setFilter({ key: routeKey, value: group })}>
            <span className="map-filter-swatch" style={{ backgroundColor: connectionColors[group] }} aria-hidden />{kinds[group]}
          </button>)}
        </div>
        {view === "map" && groups.length > 0 && (
          <details className="map-expand">
            <summary><Grid2X2 size={15} /> More books <ChevronDown size={13} /></summary>
            <div>{groups.filter((group) => kind === "all" || kind === group).map((group) => {
              const total = all.filter((entry) => entry.kind === group).length;
              const count = shown.filter((entry) => entry.kind === group).length;
              return <button key={group} type="button" aria-pressed={more.includes(group)} disabled={total <= count && !more.includes(group)}
                onClick={() => {
                  const removing = more.includes(group);
                  if (!removing && kind === "all") setFilter({ key: routeKey, value: group });
                  setExpanded({ key: routeKey, values: removing ? more.filter((value) => value !== group) : [...more, group] });
                }}><span>{kinds[group]}</span><small>{count}/{total}</small></button>;
            })}</div>
          </details>
        )}
      </div>

      <div className="map-trail" aria-label="Discovery trail">
        <div><p>Discovery trail</p><button className="map-control" type="button" onClick={resetTrail}><RotateCcw aria-hidden size={14} /> Reset</button></div>
        <ol>{trail.map((book) => <li key={mapBookKey(book)}><button type="button" aria-label={`Return to ${book.title || root.title}`} aria-current={sameWork(book, root) ? "step" : undefined}
          title={book.title || root.title} onClick={() => explore(book)}><BookCover title={book.title || root.title} author={book.author} coverUrl={mapCover(sameWork(book, root) ? root : book)} /></button></li>)}</ol>
      </div>
      <p className="map-credit" role="status">{seed.privateEdition ? "Showing local connections for this private edition." : !result ? "Looking up connections…" : result.offline ? "Some catalogue connections are unavailable. Showing available matches." : !all.length ? "No supported connections yet. Try another book." : libraryError ? "Personal reading records are temporarily unavailable." : <span>Catalogue data and covers from <Link to="https://openlibrary.org/" target="_blank" rel="noreferrer">Open Library</Link>, <Link to="https://bigbookapi.com" target="_blank" rel="noreferrer">Big Book API</Link> and your BookVerse library</span>}</p>
    </div>
  );
}
