import { mapBookKey, normalize, type MapBook } from "./book-map";

const root = "/api/bigbook";
const cache = new Map<string, { expires: number; value: Promise<unknown> }>();
const ids = new Map<string, number>();
let lastRequest = 0;
let offlineUntil = 0;

type BigBookHit = {
  id?: number; title?: string; subtitle?: string; image?: string;
  authors?: { id?: number; name?: string }[];
  rating?: { average?: number; count?: number };
  description?: string; publish_date?: number; number_of_pages?: number;
  identifiers?: { open_library_id?: string; isbn_10?: string; isbn_13?: string };
};

async function pace() {
  const wait = lastRequest + 1100 - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastRequest = Date.now();
}

async function get<T>(path: string, parameters: Record<string, string>): Promise<T> {
  if (offlineUntil > Date.now()) throw new Error("Big Book API is unavailable.");
  const query = new URLSearchParams({ path, ...parameters }).toString();
  const cached = cache.get(query);
  if (cached && cached.expires > Date.now()) return cached.value as Promise<T>;
  const value = pace().then(async () => {
    const response = await fetch(`${root}?${query}`, { signal: AbortSignal.timeout(9000) });
    if (response.status === 402 || response.status === 429) offlineUntil = Date.now() + 15 * 60 * 1000;
    if (!response.ok) throw new Error("Big Book API is unavailable.");
    return response.json() as Promise<T>;
  });
  value.catch(() => cache.delete(query));
  if (cache.size >= 48) cache.delete(cache.keys().next().value!);
  cache.set(query, { expires: Date.now() + 30 * 60 * 1000, value });
  return value;
}

function toMapBook(hit: BigBookHit): MapBook | undefined {
  if (!hit.id || !hit.title) return undefined;
  const openLibrary = hit.identifiers?.open_library_id;
  const book: MapBook = {
    bigBookId: hit.id,
    workId: openLibrary && /^OL\d+W$/.test(openLibrary) ? openLibrary : undefined,
    title: hit.subtitle ? `${hit.title}: ${hit.subtitle}` : hit.title,
    author: hit.authors?.flatMap((author) => author.name ? [author.name] : []).join(", ") || "Unknown author",
    coverUrl: hit.image,
    isbn: hit.identifiers?.isbn_13 ?? hit.identifiers?.isbn_10,
    publishedYear: hit.publish_date ? Math.floor(hit.publish_date) : undefined,
    pageCount: hit.number_of_pages ? Math.round(hit.number_of_pages) : undefined,
    description: hit.description,
    rating: hit.rating?.average ? Math.min(5, Math.max(0, hit.rating.average * 5)) : undefined,
    ratingCount: hit.rating?.count,
    externalRef: openLibrary ? `openlibrary:/works/${openLibrary}` : `bigbook:${hit.id}`,
  };
  ids.set(mapBookKey(book), hit.id);
  return book;
}

const books = (hit: BigBookHit[]) => hit.flatMap((entry) => { const book = toMapBook(entry); return book ? [book] : []; });

export async function searchBigBook(text: string, limit = 10) {
  const found = await get<{ books?: BigBookHit[][] }>("/search-books", { query: text, number: String(limit) });
  return books((found.books ?? []).flat());
}

async function bigBookId(book: MapBook) {
  const known = ids.get(mapBookKey(book));
  if (known) return known;
  const isbn = book.isbn?.replace(/[^0-9X]/gi, "");
  const found = await get<{ books?: BigBookHit[][] }>("/search-books",
    isbn ? { isbn, number: "5" } : { query: `${book.title} ${book.author === "Unknown author" ? "" : book.author}`.trim(), number: "5" });
  const hits = (found.books ?? []).flat();
  const title = normalize(book.title.split(":")[0]);
  const match = hits.find((hit) => hit.title && normalize(hit.title).includes(title)) ?? hits[0];
  if (!match?.id) return undefined;
  ids.set(mapBookKey(book), match.id);
  return match.id;
}

/** Books that readers of this one also liked. Empty on any failure, so the map keeps working. */
export async function similarBigBook(book: MapBook, limit = 18) {
  try {
    const id = await bigBookId(book);
    if (!id) return [];
    const found = await get<{ similar_books?: BigBookHit[] }>(`/${id}/similar`, { number: String(limit) });
    return books((found.similar_books ?? []).filter((hit) => hit.id !== id));
  } catch {
    return [];
  }
}
