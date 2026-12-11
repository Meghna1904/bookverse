import type { CatalogueBook } from "./bookverse";

export type MapBook = CatalogueBook & {
  localId?: string;
  workId?: string;
  authorIds?: string[];
  isbns?: string[];
  subjects?: string[];
  rating?: number;
  ratingCount?: number;
  readBy?: string[];
  personalRating?: number;
  wished?: boolean;
  documentId?: string;
  privateEdition?: boolean;
  bigBookId?: number;
};

export const kinds = {
  author: "Same author", authorPopular: "Popular by this author", series: "Same series",
  genre: "Related genres", theme: "Shared themes", style: "Shared style tags",
  popular: "Popular in related genres", shelf: "From Our Shelf", personal: "Based on your reading",
  similar: "Readers also liked", catalogue: "Catalogue discovery",
} as const;

export type Kind = keyof typeof kinds;
export type Connection = { book: MapBook; kind: Kind; reason: string; fact: boolean; score: number };

export const normalize = (value?: string | null) => (value ?? "").normalize("NFKD").replace(/\p{Mark}/gu, "").toLowerCase().replace(/[^\p{Letter}\p{Number}]+/gu, " ").trim();
const authorName = (value?: string | null) => normalize(value?.includes(",") ? value.split(",").reverse().join(" ") : value);
const titleKey = (value?: string | null) => normalize(value?.split(/:\s/)[0]);
const workKey = (book: MapBook) => book.workId ?? book.externalRef?.match(/\/works\/(OL\d+W)/)?.[1];
const isbnKeys = (book: MapBook) => [book.isbn, ...(book.isbns ?? [])].filter(Boolean).map((isbn) => isbn!.replace(/[^0-9X]/gi, "").toUpperCase());
export const mapBookKey = (book: MapBook) => book.localId ?? workKey(book) ?? `${titleKey(book.title)}|${authorName(book.author)}`;

export function mapCover(book: MapBook) {
  if (!book.coverUrl) return undefined;
  try {
    const cover = new URL(book.coverUrl);
    if (cover.hostname === "covers.openlibrary.org") cover.searchParams.set("default", "false");
    return cover.href;
  } catch { return book.coverUrl; }
}

export function sameWork(a: MapBook, b: MapBook) {
  if (a.localId && a.localId === b.localId) return true;
  if (workKey(a) && workKey(b)) return workKey(a) === workKey(b);
  if (isbnKeys(a).some((isbn) => isbnKeys(b).includes(isbn))) return true;
  const author = authorName(a.author);
  const title = titleKey(a.title);
  return Boolean(title && title === titleKey(b.title) && author && author !== "unknown author" && author === authorName(b.author));
}

export function mergeBook(a: MapBook, b: MapBook): MapBook {
  const primary = a.localId || !b.localId ? a : b;
  const secondary = primary === a ? b : a;
  const ratings = primary.workId && primary.ratingCount ? primary : secondary.workId && secondary.ratingCount ? secondary : undefined;
  return {
    ...secondary, ...primary, workId: workKey(primary) ?? workKey(secondary),
    title: primary.title || secondary.title,
    author: primary.author && primary.author !== "Unknown author" ? primary.author : secondary.author,
    coverUrl: primary.coverUrl || secondary.coverUrl, description: primary.description || secondary.description,
    authorIds: primary.authorIds?.length ? primary.authorIds : secondary.authorIds,
    subjects: [...new Set([...(primary.subjects ?? []), ...(secondary.subjects ?? [])])],
    genre: primary.genre || secondary.genre, series: primary.series || secondary.series,
    pageCount: primary.pageCount || secondary.pageCount, publishedYear: primary.publishedYear || secondary.publishedYear,
    rating: ratings?.rating, ratingCount: ratings?.ratingCount,
  };
}

export function uniqueBooks(books: MapBook[]) {
  const unique: MapBook[] = [];
  for (const book of books) {
    const duplicate = unique.findIndex((other) => sameWork(book, other));
    if (duplicate === -1) unique.push(book);
    else unique[duplicate] = mergeBook(unique[duplicate], book);
  }
  return unique;
}

const generic = new Set(["fiction", "nonfiction", "non fiction", "books", "literature", "general", "novels", "english", "accessible book", "protected daisy", "in library", "nyt bestseller", "large type books"]);
const style = /^(gothic fiction|magical realism|satire|absurdist fiction|stream of consciousness|epistolary fiction|noir fiction|surrealism|psychological fiction)$/i;
const genrePatterns: Record<string, RegExp> = {
  Fantasy: /\bfantas[yi]/, Mystery: /\bmyster|detective/, Romance: /\bromance\b/, "Literary fiction": /literary fiction/,
  Horror: /\bhorror\b|gothic fiction/, "Historical fiction": /historical fiction/, "Science fiction": /science fiction|sci fi/,
  Thriller: /thriller|suspense fiction/, Memoir: /autobiograph|memoir/, Biography: /\bbiograph/, Poetry: /\bpoetry\b/,
};
const subjects = (book: MapBook) => [...new Set((book.subjects ?? []).map(normalize).filter((value) => value && value.length < 62 && !generic.has(value)))];
export const genres = (book: MapBook) => Object.keys(genrePatterns).filter((name) => genrePatterns[name].test([normalize(book.genre), ...subjects(book)].join(" ")));
export const catalogueSubjects = (book: MapBook) => [...new Set([...genres(book), ...subjects(book).filter((tag) => !/^places|overdrive|new york times|award|lending/i.test(tag))])].slice(0, 4);
const stop = new Set("their there which while where white about after again from been before could would story novel first through these those discover life lives book into years between against himself herself themselves".split(" "));
const words = (description?: string) => new Set(normalize(description?.replace(/<[^>]*>/g, " ")).split(" ").filter((word) => word.length >= 5 && !stop.has(word)));
const shared = <T,>(a: T[], b: T[]) => a.filter((x) => b.includes(x));

export function connections(root: MapBook, candidates: MapBook[], history: MapBook[]): Connection[] {
  const rootSubjects = subjects(root);
  const rootGenres = genres(root);
  const rootWords = words(root.description);
  const favourites = history.filter((book) => (book.personalRating ?? 0) >= 4 && !sameWork(root, book));
  return uniqueBooks(candidates).flatMap<Connection>((book) => {
    if (sameWork(root, book)) return [];
    const commonGenres = shared(rootGenres, genres(book));
    const commonSubjects = shared(rootSubjects, subjects(book));
    const commonStyle = commonSubjects.find((tag) => style.test(tag));
    const topic = commonSubjects.filter((tag) => !style.test(tag) && !genres(root).some((genre) => normalize(genre) === tag));
    const commonWords = [...words(book.description)].filter((word) => rootWords.has(word));
    const similarSynopsis = commonWords.length >= 5 && commonWords.length / Math.max(rootWords.size, words(book.description).size) >= .13;
    const popular = (book.ratingCount ?? 0) >= 75;
    const liked = favourites.find((favourite) => shared(genres(favourite), genres(book)).length && shared(subjects(favourite), subjects(book)).some((tag) => !genres(book).some((genre) => normalize(genre) === tag)));
    const result = (kind: Kind, reason: string, fact: boolean, score: number) => [{ book, kind, reason, fact, score: score + Math.min(8, Math.log10(1 + (book.ratingCount ?? 0)) * 2) }];
    if (root.series && normalize(root.series) === normalize(book.series ?? "")) return result("series", `Both are in ${root.series}.`, true, 100);
    if (shared(root.authorIds ?? [], book.authorIds ?? []).length) return result(popular ? "authorPopular" : "author", `Open Library lists a shared author${popular ? ` and ${book.ratingCount?.toLocaleString()} ratings for this work` : ""}.`, true, 90);
    const author = authorName(root.author);
    if ((!root.authorIds?.length || !book.authorIds?.length) && author && author !== "unknown author" && author === authorName(book.author)) return result("author", `Both catalogue entries name ${root.author} as author.`, false, 82);
    if (book.bigBookId) return result("similar", `The Big Book API recommends this book for readers of ${root.title}.`, false, 70);
    if (book.readBy?.length && (topic.length || commonStyle || commonGenres.length)) return result("shelf", `On Our Shelf with a shared ${topic.length ? `subject, ${topic[0]}` : `classification, ${commonStyle ?? commonGenres[0]}`}.`, false, 78 + topic.length);
    if (liked && (topic.length || commonGenres.length)) return result("personal", `Shares catalogue subjects and a genre with ${liked.title}, which you rated ${liked.personalRating}/5.`, false, 74 + topic.length);
    if (commonStyle) return result("style", `Both Open Library records carry the “${commonStyle}” tag.`, false, 72);
    if (topic.length >= 2 || topic.length && commonGenres.length) return result("theme", `Catalogue subjects in common include ${topic.slice(0, 3).join(", ")}.`, false, 66 + topic.length);
    if (similarSynopsis) return result("theme", `The catalogue synopses share terms such as ${commonWords.slice(0, 3).join(", ")}.`, false, 64);
    if (commonGenres.length) return result(popular ? "popular" : "genre", `Shares ${commonGenres.join(" and ")}${popular ? ` and has ${book.ratingCount?.toLocaleString()} Open Library ratings` : ""}.`, false, 56 + commonGenres.length);
    if (topic.length) return result("theme", `Both catalogue records include the subject “${topic[0]}”.`, false, 51);
    return [];
  }).sort((a, b) => b.score - a.score);
}

export function mapPath(book?: MapBook) {
  if (!book) return "/book-map";
  const work = book.workId ?? workKey(book);
  return `/book-map?${new URLSearchParams(book.localId ? { book: book.localId } : work ? { work } : { title: book.title, author: book.author, ...(book.isbn ? { isbn: book.isbn } : {}) })}`;
}

type BookMapSource = { [Key in keyof MapBook]?: MapBook[Key] | null } & { _id?: string | null };

export function toMapBook(book: BookMapSource, documentId?: string): MapBook {
  return {
    title: book.title ?? "Untitled", author: book.author ?? "Unknown author", coverUrl: book.coverUrl ?? undefined,
    isbn: book.isbn ?? undefined, description: book.description ?? undefined, genre: book.genre ?? undefined,
    language: book.language ?? undefined, format: book.format ?? undefined, pageCount: book.pageCount ?? undefined,
    publisher: book.publisher ?? undefined, publishedYear: book.publishedYear ?? undefined, series: book.series ?? undefined,
    externalRef: book.externalRef ?? undefined, localId: book.localId ?? book._id ?? undefined, documentId: documentId ?? book.documentId ?? undefined,
    workId: book.workId ?? undefined, authorIds: book.authorIds ?? undefined, subjects: book.subjects ?? undefined,
    rating: book.workId ? book.rating ?? undefined : undefined, ratingCount: book.workId ? book.ratingCount ?? undefined : undefined,
    privateEdition: book.privateEdition ?? undefined,
  };
}
