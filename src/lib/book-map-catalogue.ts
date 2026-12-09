import { catalogueSubjects, normalize, sameWork, uniqueBooks, type MapBook } from "./book-map";
import { searchBigBook, similarBigBook } from "./big-book-api";

const origin = "https://openlibrary.org";
const fields = "key,title,author_name,author_key,cover_i,isbn,first_publish_year,number_of_pages_median,subject,ratings_average,ratings_count";
const cache = new Map<string, { expires: number; value: Promise<unknown> }>();
let nextRequest = 0;
let throttledUntil = 0;
let queue = Promise.resolve();

async function request<T>(path: string): Promise<T> {
  const cached = cache.get(path);
  if (cached && cached.expires > Date.now()) return cached.value as Promise<T>;
  const value = queue.then(async () => {
    if (throttledUntil > Date.now()) throw new Error("Open Library is temporarily unavailable.");
    const wait = nextRequest - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    nextRequest = Date.now() + 1100;
    const response = await fetch(`${origin}${path}`, { signal: AbortSignal.timeout(8500) });
    if (!response.ok) {
      if (response.status === 429) {
        const slow = Number(response.headers.get("Retry-After"));
        const deadline = Date.parse(response.headers.get("Retry-After") ?? "");
        throttledUntil = Date.now() + Math.max(5000, slow > 0 ? slow * 1000 : Number.isFinite(deadline) ? deadline - Date.now() : 0);
      }
      throw new Error("Open Library is temporarily unavailable.");
    }
    return response.json() as Promise<T>;
  });
  queue = value.then(() => undefined, () => { cache.delete(path); });
  if (cache.size >= 96) cache.delete(cache.keys().next().value!);
  cache.set(path, { expires: Date.now() + 30 * 60 * 1000, value });
  return value;
}

type SearchHit = {
  key: string; title: string; author_name?: string[]; author_key?: string[]; cover_i?: number; isbn?: string[];
  first_publish_year?: number; number_of_pages_median?: number; subject?: string[]; ratings_average?: number; ratings_count?: number;
};

function fromHit(hit: SearchHit): MapBook {
  const workId = hit.key.match(/OL\d+W$/)?.[0];
  return {
    workId, title: hit.title, author: hit.author_name?.join(", ") || "Unknown author", authorIds: hit.author_key,
    externalRef: workId ? `openlibrary:/works/${workId}` : undefined,
    coverUrl: hit.cover_i ? `https://covers.openlibrary.org/b/id/${hit.cover_i}-M.jpg?default=false` : undefined,
    isbn: hit.isbn?.[0], isbns: hit.isbn?.slice(0, 48), publishedYear: hit.first_publish_year, pageCount: hit.number_of_pages_median,
    subjects: hit.subject?.slice(0, 80), rating: hit.ratings_count && hit.ratings_average ? hit.ratings_average : undefined, ratingCount: hit.ratings_count,
  };
}

async function catalogue(query: string, limit = 18) {
  const parameters = new URLSearchParams({ q: query, limit: String(limit), fields });
  const { docs } = await request<{ docs: SearchHit[] }>(`/search.json?${parameters}`);
  return docs.filter((hit) => hit.title && hit.key).map(fromHit);
}

export async function searchCatalogue(text: string) {
  const term = text.trim();
  const [openLibrary, big] = await Promise.allSettled([catalogue(term), searchBigBook(term)]);
  const books = [...(openLibrary.status === "fulfilled" ? openLibrary.value : []), ...(big.status === "fulfilled" ? big.value : [])];
  if (!books.length && openLibrary.status === "rejected") throw new Error("The catalogue is unavailable.");
  return uniqueBooks(books);
}
const phrase = (text: string) => `"${text.replace(/["\\]/g, " ").trim()}"`;

export async function resolveCatalogueBook(book: MapBook) {
  if (book.workId && book.authorIds?.length) return book;
  const id = book.workId ?? book.externalRef?.match(/\/works\/(OL\d+W)/)?.[1];
  const isbn = book.isbn?.replace(/[^0-9X]/gi, "");
  const term = id && /^OL\d+W$/.test(id) ? `key:/works/${id}` : isbn
    ? `isbn:${isbn} OR (title:${phrase(book.title.split(":")[0])} AND author:${phrase(book.author)})`
    : `title:${phrase(book.title.split(":")[0])} AND author:${phrase(book.author)}`;
  const results = await catalogue(term, 8);
  const match = results.find((hit) => id ? hit.workId === id : sameWork(book, hit));
  if (match || !id || !/^OL\d+W$/.test(id)) return match ?? book;
  const work = await request<{ title?: string; subjects?: string[]; covers?: number[]; authors?: { author?: { key?: string } }[] }>(`/works/${id}.json`);
  const firstCover = work.covers?.find((cover) => cover > 0);
  return {
    ...book, title: work.title ?? book.title, subjects: work.subjects?.slice(0, 80),
    externalRef: `openlibrary:/works/${id}`, authorIds: work.authors?.flatMap(({ author }) => author?.key?.match(/OL\d+A$/)?.[0] ?? []),
    coverUrl: firstCover ? `https://covers.openlibrary.org/b/id/${firstCover}-M.jpg?default=false` : book.coverUrl,
  };
}

export async function findNeighbours(book: MapBook) {
  const authorQuery = book.authorIds?.filter((id) => /^OL\d+A$/.test(id)).slice(0, 2).map((id) => `author_key:${id}`).join(" OR ");
  const topicQuery = catalogueSubjects(book).map((subject) => `subject:${phrase(subject)}`).join(" OR ");
  const author = authorQuery || (normalize(book.author) !== "unknown author" ? `author:${phrase(book.author)}` : "");
  const queries = [...(author ? [catalogue(author, 20)] : []), ...(topicQuery ? [catalogue(topicQuery, 42)] : [])];
  const [results, big] = await Promise.all([
    queries.length ? Promise.allSettled(queries) : Promise.resolve([] as PromiseSettledResult<MapBook[]>[]),
    similarBigBook(book),
  ]);
  const found = results.flatMap((result) => result.status === "fulfilled" ? result.value : []);
  return {
    books: uniqueBooks([...found, ...big]),
    offline: !found.length && !big.length && results.some((result) => result.status === "rejected"),
  };
}

export async function catalogueDescription(workId?: string) {
  if (!workId || !/^OL\d+W$/.test(workId)) return undefined;
  const { description } = await request<{ description?: string | { value?: string } }>(`/works/${workId}.json`);
  return typeof description === "string" ? description : description?.value;
}
