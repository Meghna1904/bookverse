export type EditionBook = {
  title: string;
  author?: string;
  isbn?: string | null;
  coverUrl?: string | null;
  pageCount?: number | null;
  format?: string | null;
  spineColor?: string | null;
  genre?: string | null;
};

type EditionType = "condensed" | "sans" | "serif" | "editorial" | "italic";

type EditionDirection = {
  type?: EditionType;
  accent?: string;
  titleLines?: readonly [string, string];
  titleArtwork?: string;
  spineArtwork?: string;
  backArtwork?: string;
  binding?: "hardcover" | "paperback";
  aspect?: number;
};

const evelyn: EditionDirection = {
  type: "condensed", accent: "#31836a",
  titleLines: ["The Seven Husbands of", "Evelyn Hugo"],
};

// Edition assets belong here by ISBN. Leave an artwork field empty when only the front is verified.
const byIsbn: Record<string, EditionDirection> = {
  "9781501161933": { ...evelyn, binding: "paperback", aspect: 0.642 },
  "9781501139239": { ...evelyn, binding: "hardcover" },
  "9781398515697": { ...evelyn, binding: "paperback" },
};

const byTitle: Record<string, EditionDirection> = {
  "the seven husbands of evelyn hugo": evelyn,
};

function coverTypography(genre: EditionBook["genre"], accent?: string): EditionType {
  const text = genre?.toLowerCase() ?? "";
  const rgb = accent?.match(/^rgb\((\d+)[, ]+\s*(\d+)[, ]+\s*(\d+)\)$/)?.slice(1).map(Number);
  const [r, g, b] = rgb ?? [0, 0, 0];
  const saturated = rgb && Math.max(r, g, b) - Math.min(r, g, b) > 58;
  const warm = r > b + 35 && r > g + 12;

  // Edition assets can override this art direction. Colour and genre guide a compatible face when they cannot.
  if (/thrill|horror|mystery|crime|noir/.test(text)) return "condensed";
  if (/romance|poe(?:m|try)|verse/.test(text)) return "italic";
  if (/science fiction|technology|science|business|comput/.test(text)) return saturated && warm ? "condensed" : "sans";
  if (/classics|myth|history|historical|fantasy/.test(text)) return saturated && warm ? "editorial" : "serif";
  if (/literary|memoir|essay|biograph/.test(text)) return saturated && warm ? "italic" : "editorial";
  if (saturated) return warm ? "editorial" : "sans";
  return "serif";
}

export function editionArt(book: EditionBook, coverAccent?: string) {
  const isbn = book.isbn?.replace(/[^\dX]/gi, "") ?? "";
  const title = book.title.trim().toLowerCase().split(/:\s*/)[0];
  const art = byIsbn[isbn] ?? byTitle[title] ?? {};
  const format = book.format?.toLowerCase() ?? "";
  const binding = /hard(?:cover|back)|hard cover/.test(format) ? "hardcover"
    : /paperback|softcover/.test(format) ? "paperback" : art.binding ?? "paperback";
  const depth = Math.min(29, Math.max(9, (book.pageCount ?? 260) * .044 + (binding === "hardcover" ? 5 : 0)));
  return { ...art, binding, depth, aspect: art.aspect ?? 2 / 3, type: art.type ?? coverTypography(book.genre, coverAccent) };
}

export function sampleCoverAccent(image: HTMLImageElement): string | null {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 28;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, 28, 28);
  const pixels = context.getImageData(0, 0, 28, 28).data;
  const bins = new Map<number, { r: number; g: number; b: number; count: number; score: number }>();
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b, alpha] = [pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]];
    const spread = Math.max(r, g, b) - Math.min(r, g, b);
    const light = (r + g + b) / 3;
    if (alpha < 210 || spread < 26 || light < 29 || light > 228) continue;
    const key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
    const bin = bins.get(key) ?? { r: 0, g: 0, b: 0, count: 0, score: 0 };
    bin.r += r;
    bin.g += g;
    bin.b += b;
    bin.count += 1;
    bin.score += .5 + spread / 255;
    bins.set(key, bin);
  }
  const best = [...bins.values()].sort((a, b) => b.score - a.score)[0];
  return best ? `rgb(${Math.round(best.r / best.count)} ${Math.round(best.g / best.count)} ${Math.round(best.b / best.count)})` : null;
}
