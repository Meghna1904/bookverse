type Measure = (text: string, size: number, spacing: number) => number;

export type SpineLettering = {
  orientation: "horizontal" | "vertical" | "rotated";
  lines: string[];
  size: number;
  spacing: number;
  author: string[];
  authorSize: number;
};

function wrap(text: string, room: number, measure: (line: string) => number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    if (measure(word) > room) return null;
    const next = line ? `${line} ${word}` : word;
    if (measure(next) <= room) line = next;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines;
}

function shorten(text: string, room: number, measure: (line: string) => number) {
  let result = "";
  for (const character of text) {
    if (measure(`${result}${character}…`) > room) break;
    result += character;
  }
  return result ? `${result.trimEnd()}…` : "";
}

export function fitSpineLettering(title: string, author: string | undefined, width: number, height: number, measure: Measure, measureAuthor: Measure, maximum: number): SpineLettering {
  const authorSize = width >= 36 ? 6.75 : 6.25;
  const measureByline = (line: string) => measureAuthor(line, authorSize, .07);
  const byline = author ? wrap(author, width, measureByline) : [];
  const authorLines = byline && byline.length <= 2 ? byline : author ? [shorten(author, width, measureByline)].filter(Boolean) : [];
  const usable = Math.max(10, height - (authorLines.length ? authorLines.length * 8 + 4 : 0));
  if (width >= 32 && title.length <= 24) {
    for (let size = 12; size >= 9; size -= .5) {
      const lines = wrap(title, width, (line) => measure(line, size, .08));
      if (lines && lines.length <= 3 && lines.length * (size + 2) <= usable) {
        return { orientation: "horizontal", lines, size, spacing: .08, author: authorLines, authorSize };
      }
    }
  }
  for (let size = Math.min(18, Math.max(8, maximum)); size >= 8; size -= .5) {
    for (const spacing of [.14, 0, -.14]) {
      const lines = wrap(title, usable, (line) => measure(line, size, spacing));
      if (lines && lines.length <= 2 && lines.length * (size + .5) <= width) {
        const orientation = lines.length > 1 || /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(title) ? "vertical" : "rotated";
        return { orientation, lines, size, spacing, author: authorLines, authorSize };
      }
    }
  }
  return { orientation: "rotated", lines: [shorten(title, usable, (line) => measure(line, 7.5, 0))], size: 7.5, spacing: 0, author: authorLines, authorSize };
}
