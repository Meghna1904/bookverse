export function editionCoverUrl(url?: string | null, isbn?: string | null) {
  if (url) return url;
  const digits = isbn?.replace(/[\s-]/g, "");
  return digits && /^(?:\d{9}[\dX]|\d{13})$/i.test(digits)
    ? `https://covers.openlibrary.org/b/isbn/${digits}-M.jpg?default=false` : undefined;
}

/** Prefer the cover's surface colours over small, highly saturated type and logos. */
export function dominantCoverColour(pixels: Uint8ClampedArray, width: number): string | undefined {
  const height = pixels.length / (width * 4);
  const bins = new Map<number, { r: number; g: number; b: number; weight: number }>();
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    if (pixels[i + 3] < 190) continue;
    const x = (i / 4) % width;
    const y = Math.floor(i / 4 / width);
    const edge = Math.min(x, y, width - x - 1, height - y - 1);
    const weight = edge < width * .08 ? 1.25 : 1;
    const key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
    const bin = bins.get(key) ?? { r: 0, g: 0, b: 0, weight: 0 };
    bin.r += r * weight; bin.g += g * weight; bin.b += b * weight; bin.weight += weight;
    bins.set(key, bin);
  }
  const largest = [...bins.values()].sort((a, b) => b.weight - a.weight)[0];
  if (!largest) return undefined;
  const colour = [largest.r, largest.g, largest.b].map((channel) => Math.round(channel / largest.weight));
  return `rgb(${colour.join(" ")})`;
}

const cache = new Map<string, Promise<string | undefined>>();

export function coverPaletteFromImage(url: string) {
  const cached = cache.get(url);
  if (cached) return cached;
  if (cache.size >= 240) cache.delete(cache.keys().next().value!);
  const pending = new Promise<string | undefined>((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      try {
        if (image.naturalWidth < 8 || image.naturalHeight < 8) { resolve(undefined); return; }
        const canvas = document.createElement("canvas");
        canvas.width = 40; canvas.height = 54;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) { resolve(undefined); return; }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(dominantCoverColour(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width));
      } catch { resolve(undefined); }
    };
    image.onerror = () => resolve(undefined);
    image.src = url;
  });
  cache.set(url, pending);
  return pending;
}
