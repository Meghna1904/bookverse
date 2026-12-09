import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { DecorArt } from "./DecorArt";
import { decorEntry, freeX, clampDecorX, type DecorItem } from "@/lib/shelf-decor";

export type ShelfDecorLayerProps = {
  readerName: string;
  items: DecorItem[];
  onChange: (id: string, patch: Partial<DecorItem>) => void;
  onMemory: (item: DecorItem) => void;
};

/**
 * The miniature objects on the front ledge. Positions are fractions of the shelf width, so the arrangement
 * holds on every screen.
 */
export function ShelfDecorLayer({ readerName, items, onChange, onMemory }: ShelfDecorLayerProps) {
  const layer = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [playing, setPlaying] = useState<string>();
  const playTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const node = layer.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => () => window.clearTimeout(playTimer.current), []);

  const books = useCallback(() => {
    const stage = layer.current?.parentElement;
    const base = layer.current?.getBoundingClientRect();
    if (!stage || !base) return [];
    return [...stage.querySelectorAll<HTMLElement>(".shelf-display-volume")]
      .map((node) => node.getBoundingClientRect())
      .map((rect) => [rect.left - base.left, rect.right - base.left] as [number, number])
      .filter(([left, right]) => right > 0 && left < base.width);
  }, []);

  // Objects never start inside a book: a new or restored object settles into the
  // nearest free ledge space as soon as the shelf is measured.
  const checked = useRef(new Set<string>());
  useEffect(() => {
    if (!width || !items.length) return;
    for (const item of items) {
      if (checked.current.has(item.id)) continue;
      checked.current.add(item.id);
      const objectWidth = item.size / decorEntry(item.kind).ratio;
      const next = freeX(item.x, width, objectWidth, books());
      if (Math.abs(next - item.x) > 0.004) onChange(item.id, { x: clampDecorX(next, width, objectWidth) });
    }
  }, [books, items, onChange, width]);

  const play = (id: string, kind: "page" | "roll" | "stretch" | "spin") => {
    window.clearTimeout(playTimer.current);
    setPlaying(undefined);
    requestAnimationFrame(() => setPlaying(`${id}:${kind}`));
    playTimer.current = window.setTimeout(() => setPlaying(undefined), kind === "roll" ? 1400 : 1100);
  };

  const interact = (item: DecorItem) => {
    if (item.kind === "candle" || item.kind === "lamp") {
      onChange(item.id, { lit: !item.lit });
      return;
    }
    if (item.kind === "photo") {
      onMemory(item);
      return;
    }
    if (item.kind === "minibook") return play(item.id, "page");
    if (item.kind === "e30" || item.kind === "nsx") return play(item.id, "roll");
    if (item.kind === "cat") return play(item.id, "stretch");
    if (item.kind === "turntable" || item.kind === "globe") return play(item.id, "spin");
    return play(item.id, "page");
  };

  return (
    <div ref={layer} className="sd-layer" aria-label={`${readerName}'s shelf decorations`}>
      {/* local light from the candle and the reading lamp */}
      {items.filter((item) => item.lit).map((item) => (
        <span
          key={`light-${item.id}`}
          className="sd-light"
          aria-hidden
          style={{ left: `${item.x * 100}%`, width: `${item.kind === "lamp" ? 210 : 130}px` }}
        />
      ))}

      {items.map((item) => {
        const entry = decorEntry(item.kind);
        const objectWidth = item.size / entry.ratio;
        const state = playing?.startsWith(`${item.id}:`) ? playing.split(":")[1] : undefined;
        const label = entry.label;
        return (
          <div
            key={item.id}
            className="sd-object"
            data-kind={item.kind}
            data-playing={state}
            data-tip={label}
            style={{ left: `${item.x * 100}%`, width: objectWidth, height: item.size } as CSSProperties}
          >
            <button
              type="button"
              className="sd-hit"
              aria-label={`${label}. ${entry.blurb}`}
              aria-pressed={item.lit}
              onClick={() => interact(item)}
            >
              <DecorArt kind={item.kind} tone={item.tone} on={item.lit} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
