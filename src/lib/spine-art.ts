import { spinePalette } from "./bookverse";
import { editionArt, type EditionBook } from "./edition-art";

export type SpineBook = EditionBook & { publisher?: string | null; series?: string | null };
type Treatment = "cloth" | "paper" | "leather" | "illustrated" | "jacket";

const hash = (text: string) => Array.from(text).reduce((value, letter) => (Math.imul(value, 31) + letter.charCodeAt(0)) >>> 0, 0);
const trimSize = (number: number, min: number, max: number) => Math.max(min, Math.min(number, max));

function spineThickness(pageCount?: number | null) {
  const pages = pageCount && Number.isFinite(pageCount) && pageCount > 0 ? pageCount : 260;
  // Approach the upper width limit gradually so even very long volumes keep the lean silhouette.
  const weight = Math.log1p(pages / 240);
  return weight / (1 + weight);
}

export function spineDimensions(book: SpineBook) {
  const edition = editionArt(book);
  const variation = hash(book.isbn ?? book.title) % 11;
  const hardback = edition.binding === "hardcover";
  return {
    thickness: spineThickness(book.pageCount),
    height: (hardback ? 220 : 213) + variation,
  };
}

function titleLines(title: string) {
  const length = Array.from(title).length;
  if (length <= 26 || !title.includes(" ")) return [title];
  const breaks = [...title.matchAll(/\s+/g)].map((match) => match.index!);
  const centre = title.length * .52;
  const split = breaks.reduce((nearest, index) => Math.abs(nearest - centre) <= Math.abs(index - centre) ? nearest : index);
  return [title.slice(0, split), title.slice(split).trimStart()];
}

function colours(value: string, fallback: string) {
  if (/^#[\da-f]{6}$/i.test(value)) {
    return [1, 3, 5].map((index) => Number.parseInt(value.slice(index, index + 2), 16));
  }
  const sampled = value.match(/^rgb\((\d+)[, ]+\s*(\d+)[, ]+\s*(\d+)\)$/i);
  return sampled ? sampled.slice(1, 4).map(Number) : [1, 3, 5].map((index) => Number.parseInt(fallback.slice(index, index + 2), 16));
}

export function spineArt(book: SpineBook, coverAccent?: string) {
  const edition = editionArt(book, coverAccent);
  const genre = book.genre?.toLowerCase() ?? "";
  const identity = hash(book.isbn ?? `${book.title}${book.author ?? ""}`);
  const alternatives: Treatment[] = book.coverUrl ? ["cloth", "paper", "illustrated", "jacket", "leather"] : ["cloth", "paper", "jacket", "leather"];
  const treatment: Treatment = edition.type === "condensed" ? "jacket"
    : /classic|myth|poetry/.test(genre) && identity % 3 !== 1 ? "leather"
    : /science fiction|thriller|mystery/.test(genre) && identity % 3 !== 2 ? "jacket"
    : alternatives[identity % alternatives.length];
  const fallback = spinePalette(`${book.title}${book.author ?? ""}`).bg;
  const [r, g, b] = colours(book.spineColor ?? coverAccent ?? edition.accent ?? fallback, fallback);
  const light = r * .213 + g * .715 + b * .072;
  const ink = light >= 148 ? "#251d17" : "#fff1d7";
  const foil = light >= 148 ? "#4b311b" : "#edc987";
  const lines = edition.titleLines && edition.titleLines.join(" ").toLowerCase() === book.title.trim().toLowerCase()
    ? edition.titleLines : titleLines(book.title);
  const longest = Math.max(...lines.map((line) => Array.from(line).length));
  // A row has finite headroom. Long titles keep two lines and the accessible label always holds the full title.
  const fontSize = trimSize(232 / Math.max(longest, 1), 8, treatment === "jacket" ? 18 : 16);
  const mark = book.publisher?.trim().split(/\s+/).slice(0, 3).map((part) => part[0]).join("").toUpperCase();
  return { treatment, type: edition.type, binding: edition.binding, artwork: edition.spineArtwork, ground: `rgb(${r} ${g} ${b})`, ink, foil, lines, fontSize, mark, ornament: identity % 3 };
}
