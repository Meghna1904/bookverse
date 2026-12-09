import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate, type Location } from "react-router";
import { useReducedMotion } from "framer-motion";
import { runQuery } from "@/lib/data-service";
import type { QueryResultMap } from "@/lib/data-api";
import { getReaderId } from "@/lib/reader-store";
import { useRoomUnlocked } from "@/lib/room-access";
import { editionCoverUrl } from "@/lib/cover-palette";
import type { EditionBook } from "@/lib/edition-art";
import { bookBounds, type BookBounds, type ShelfOrigin } from "@/lib/shelf-motion";
import { BookOpeningScene, type OpeningFlight } from "./BookOpeningScene";

export type BookDetails = QueryResultMap["books.bookDetail"];
export const loadBookDetail = () => import("@/pages/BookDetail");
export const bookIdFromPath = (path: string) => path.match(/^\/book\/([^/]+)\/?$/)?.[1];

type Source = {
  location: Location;
  book: EditionBook;
  shelf?: ShelfOrigin;
  visual?: HTMLElement;
  focus?: HTMLElement;
  scroll: number;
  bounds?: BookBounds;
};
type Visit = {
  id: string;
  reader: string;
  source?: Source;
  preload?: Promise<BookDetails>;
  book: EditionBook;
  hero?: { bounds: BookBounds; angle: number };
};
type OpenOptions = { book: EditionBook; source?: HTMLElement | null; returnTarget?: HTMLElement | null; shelf?: ShelfOrigin; focus?: HTMLElement | null };
type Transition = {
  visit?: Visit;
  background?: Location;
  opening: boolean;
  landing: boolean;
  openBook: (id: string, options: OpenOptions) => void;
  openCatalogue: (book: EditionBook, options: { source?: HTMLElement | null; state: unknown }) => void;
  coverRef: (node: HTMLDivElement | null) => void | (() => void);
  bookUnavailable: () => void;
  retryOpening: () => void;
};

const BookTransitionContext = createContext<Transition | null>(null);
export function useBookTransition() {
  const context = useContext(BookTransitionContext);
  if (!context) throw new Error("Book transition requires its provider.");
  return context;
}

function visible(bounds?: BookBounds): bounds is BookBounds {
  return Boolean(bounds && bounds.width > 0 && bounds.height > 0 &&
    bounds.left + bounds.width > 0 && bounds.left < window.innerWidth &&
    bounds.top + bounds.height > 0 && bounds.top < window.innerHeight);
}

function readCover(node: HTMLElement, fallback: string): EditionBook {
  const image = node.querySelector<HTMLImageElement>("img");
  return {
    title: node.dataset.coverTitle?.trim() || fallback || "Book",
    author: node.dataset.coverAuthor,
    coverUrl: image?.currentSrc || image?.getAttribute("src"),
  };
}

export function BookTransitionProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const id = bookIdFromPath(location.pathname);
  const unlocked = useRoomUnlocked();
  const reduced = Boolean(useReducedMotion());
  const [flight, setFlight] = useState<OpeningFlight | null>(null);
  const [display, setDisplay] = useState<{ visit: Visit; background?: Location }>();
  const visits = useRef(new Map<string, Visit>());
  const pending = useRef<Visit | null>(null);
  const active = useRef<Visit | null>(null);
  const priorLocation = useRef<Location | null>(null);
  const sequence = useRef(0);
  const lastOpening = useRef(-Infinity);
  const hero = useRef<HTMLDivElement | null>(null);
  const returnFocus = useRef<HTMLElement | undefined>(undefined);
  const catalogueFlight = useRef(false);

  const displayVisit = useCallback((visit: Visit) => {
    const origin = visit.source?.location;
    setDisplay((current) => ({ visit, background: origin && !bookIdFromPath(origin.pathname) ? origin : current?.background }));
  }, []);

  const clearFlight = useCallback(() => {
    catalogueFlight.current = false;
    setFlight(null);
    if (returnFocus.current) {
      const target = returnFocus.current;
      returnFocus.current = undefined;
      requestAnimationFrame(() => { if (target.isConnected) target.focus({ preventScroll: true }); });
    } else {
      const heading = hero.current?.closest(".book-journal")?.querySelector<HTMLElement>("h1");
      if (heading) requestAnimationFrame(() => { if (heading.isConnected && !heading.closest("[inert]")) heading.focus({ preventScroll: true }); });
    }
  }, []);

  const play = useCallback((visit: Visit, useSource: boolean) => {
    const source = useSource ? visit.source : undefined;
    const short = performance.now() - lastOpening.current < 14_000;
    lastOpening.current = performance.now();
    const key = ++sequence.current;
    setFlight({ key, book: visit.book, from: source?.bounds ? { bounds: source.bounds } : undefined, shelf: source?.shelf, short });
    void loadBookDetail().catch(() => {});
    void visit.preload?.then((details) => {
      if (!details) return;
      const book: EditionBook = {
        title: details.book.title, author: details.book.author, isbn: details.book.isbn,
        coverUrl: editionCoverUrl(details.coverUrl ?? details.book.coverUrl, details.book.isbn),
        pageCount: details.book.pageCount, format: details.book.format, spineColor: details.book.spineColor, genre: details.book.genre,
      };
      visit.book = book;
      setFlight((current) => current?.key === key
        ? { ...current, book: { ...book, coverUrl: current.book.coverUrl || book.coverUrl } }
        : current);
    }).catch(() => {});
  }, []);

  const prepare = useCallback((bookId: string, options: OpenOptions) => {
    const bounds = options.source ? bookBounds(options.source) : options.shelf?.bounds;
    const source: Source = {
      location, shelf: options.shelf, book: options.book, visual: options.returnTarget ?? options.source ?? undefined,
      focus: options.focus ?? options.source ?? undefined, scroll: window.scrollY, bounds: visible(bounds) ? bounds : undefined,
    };
    const visit: Visit = {
      id: bookId, reader: getReaderId(), source, book: options.book,
      preload: runQuery("books.bookDetail", { bookId }),
    };
    pending.current = visit;
    returnFocus.current = undefined;
    displayVisit(visit);
    play(visit, true);
  }, [displayVisit, location, play]);

  const openBook = useCallback((bookId: string, options: OpenOptions) => {
    if (bookId === id) return;
    prepare(bookId, options);
    navigate(`/book/${encodeURIComponent(bookId)}`);
  }, [id, navigate, prepare]);

  /** Play the same opening flight for a catalogue book, then land on its page with the preview open. */
  const openCatalogue = useCallback((book: EditionBook, options: { source?: HTMLElement | null; state: unknown }) => {
    const short = performance.now() - lastOpening.current < 14_000;
    lastOpening.current = performance.now();
    const bounds = options.source ? bookBounds(options.source) : undefined;
    catalogueFlight.current = true;
    setFlight({ key: ++sequence.current, book, from: visible(bounds) ? { bounds } : undefined, short, catalogue: true });
    navigate("/discover", { state: options.state });
  }, [navigate]);

  const handleClick = useCallback((event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
    if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
    const url = new URL(link.href, window.location.href);
    const nextId = url.origin === window.location.origin ? bookIdFromPath(url.pathname) : undefined;
    if (!nextId || nextId === id) return;
    const nearbyCover = link.closest("[data-transition-book]")?.querySelector<HTMLElement>(".cover-shell");
    const visual = link.querySelector<HTMLElement>(".cover-shell") ?? nearbyCover ?? link;
    const title = link.dataset.bookTitle || link.textContent?.trim() || "";
    prepare(nextId, { source: visual, focus: link, book: readCover(visual, title) });
  }, [id, prepare]);

  useLayoutEffect(() => {
    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, [handleClick]);

  const coverRef = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    hero.current = node;
    const frame = requestAnimationFrame(() => {
      if (!node.isConnected) return;
      const bounds = bookBounds(node);
      const angle = Number(node.dataset.bookAngle) || 0;
      const endpoint = { bounds, angle };
      if (active.current) active.current.hero = endpoint;
      setFlight((current) => current && !current.returning ? { ...current, to: endpoint } : current);
    });
    return () => {
      cancelAnimationFrame(frame);
      const bounds = bookBounds(node);
      if (active.current && visible(bounds)) {
        active.current.hero = { bounds, angle: Number(node.dataset.bookAngle) || 0 };
      }
      if (hero.current === node) hero.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => { window.history.scrollRestoration = previous; };
  }, []);

  useLayoutEffect(() => {
    if (!unlocked || priorLocation.current?.key === location.key) return;
    const previous = priorLocation.current;
    priorLocation.current = location;
    if (previous?.pathname === location.pathname && !pending.current) {
      if (id && active.current) visits.current.set(location.key, active.current);
      return;
    }
    const departing = active.current;
    const source = departing?.source;
    const returning = source?.location.key === location.key ? source : undefined;
    const queued = pending.current;
    pending.current = null;
    if (id) {
      const reader = getReaderId();
      const fresh = queued?.id === id && queued.reader === reader ? queued : undefined;
      const remembered = visits.current.get(location.key);
      const visit: Visit = fresh ?? {
        id, reader, source: remembered?.source, book: remembered?.book ?? { title: "Book" },
        preload: runQuery("books.bookDetail", { bookId: id }),
      };
      active.current = visit;
      visits.current.set(location.key, visit);
      if (visits.current.size > 30) visits.current.delete(visits.current.keys().next().value!);
      if (!fresh) displayVisit(visit);
      window.scrollTo({ top: returning?.scroll ?? 0, behavior: "instant" });
      if (!fresh) play(visit, false);
      return;
    }

    active.current = null;
    window.scrollTo({ top: returning?.scroll ?? 0, behavior: "instant" });
    const visual = returning?.visual;
    if (returning?.shelf && visual) {
      const row = visual.closest(".shelf-scroll");
      if (row) row.scrollLeft = returning.shelf.scrollX;
    }
    const bounds = visual?.isConnected ? bookBounds(visual) : undefined;
    const start = departing?.hero;
    const focus = returning?.focus?.isConnected ? returning.focus : undefined;
    returnFocus.current = focus;
    if (!reduced && returning && departing && start && visible(start.bounds)) {
      const target = visible(bounds) ? visual : undefined;
      target?.classList.add("book-transition-source");
      setFlight({ key: ++sequence.current, book: { ...departing.book, coverUrl: returning?.book.coverUrl || departing.book.coverUrl },
        shelf: target ? returning.shelf : undefined, from: start, to: target && bounds ? { bounds } : undefined, returning: true, short: true });
      return () => target?.classList.remove("book-transition-source");
    }
    if (catalogueFlight.current) return;
    clearFlight();
  }, [clearFlight, displayVisit, id, location, play, reduced, unlocked]);

  const cancelOpening = useCallback(() => {
    if (catalogueFlight.current) { catalogueFlight.current = false; navigate(-1); }
    else if (active.current?.source) navigate(-1);
    else navigate("/shelf");
  }, [navigate]);

  useLayoutEffect(() => {
    if (!flight?.returning) document.querySelector(".book-transition-source")?.classList.remove("book-transition-source");
    if (!flight) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        if (active.current) cancelOpening();
        else clearFlight();
      }
    };
    const resize = () => { if (flight.to || flight.returning) clearFlight(); };
    window.addEventListener("resize", resize);
    document.addEventListener("keydown", cancel);
    return () => {
      window.removeEventListener("resize", resize);
      document.removeEventListener("keydown", cancel);
    };
  }, [cancelOpening, clearFlight, flight]);

  const retryOpening = useCallback(() => {
    if (active.current) play({ ...active.current, preload: undefined }, false);
  }, [play]);
  const visit = display?.visit.id === id ? display?.visit : undefined;
  const locationBehindBook = id ? display?.background : undefined;
  const opening = Boolean(id && flight && !flight.returning);
  const landing = opening && Boolean(flight?.to);
  const context = useMemo(() => ({ visit, background: locationBehindBook, opening, landing, openBook, openCatalogue, coverRef, bookUnavailable: clearFlight, retryOpening }),
    [visit, locationBehindBook, opening, landing, openBook, openCatalogue, coverRef, clearFlight, retryOpening]);

  return <BookTransitionContext.Provider value={context}>
    {children}
    {flight && unlocked && <BookOpeningScene key={flight.key} flight={flight} reduced={reduced} onComplete={clearFlight} onCancel={cancelOpening} />}
  </BookTransitionContext.Provider>;
}
