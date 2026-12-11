import { motion, useReducedMotion } from "framer-motion";
import { Focus, Minus, Pause, Play, Plus, RotateCcw, RotateCw } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { createBookConstellation, type BookConstellation } from "@/lib/book-constellation";
import { kinds, mapBookKey, mapCover, type Connection, type MapBook } from "@/lib/book-map";
import { bookMapPositions } from "@/lib/book-map-layout";
import { BookCover } from "./primitives";

type Point = { x: number; y: number };
const sensitivity = .009;

export function BookMapCanvas({ book, rootKey, items, connections, mobile, selected, onSelect, tint }: {
  book: MapBook;
  rootKey: string;
  items: Connection[];
  connections: Connection[];
  mobile: boolean;
  selected?: MapBook;
  onSelect: (book: MapBook, entry?: Connection, bounds?: DOMRect) => void;
  tint: string;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<BookConstellation | null>(null);
  const reduced = Boolean(useReducedMotion());
  const [playing, setPlaying] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [hover, setHover] = useState<string>();
  const [focused, setFocused] = useState<string>();
  const engaged = hover ?? focused;
  const connection = items.find((entry) => mapBookKey(entry.book) === engaged);
  const inspected = connection?.book ?? book;
  const rootId = mapBookKey(book);
  const selectedId = selected && mapBookKey(selected);
  const positions = useMemo(() => bookMapPositions(connections, items), [connections, items]);

  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<{ start: Point; moved: boolean; time: number; speed: number } | null>(null);

  useEffect(() => {
    const node = stage.current;
    if (!node) return;
    let constellation: BookConstellation;
    try {
      constellation = createBookConstellation(node);
    } catch {
      const fallback = requestAnimationFrame(() => setUnavailable(true));
      return () => cancelAnimationFrame(fallback);
    }
    scene.current = constellation;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
      constellation.zoom(Math.exp(-Math.max(-150, Math.min(150, delta)) * .0015));
    };
    node.addEventListener("wheel", wheel, { passive: false });
    const canvas = node.querySelector("canvas");
    const contextLost = () => setUnavailable(true);
    const contextRestored = () => setUnavailable(false);
    canvas?.addEventListener("webglcontextlost", contextLost);
    canvas?.addEventListener("webglcontextrestored", contextRestored);
    return () => {
      node.removeEventListener("wheel", wheel);
      canvas?.removeEventListener("webglcontextlost", contextLost);
      canvas?.removeEventListener("webglcontextrestored", contextRestored);
      constellation.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => { scene.current?.setReduced(reduced); }, [reduced]);
  useEffect(() => { scene.current?.setPlaying(playing); }, [playing]);
  useEffect(() => { scene.current?.setBooks(book, rootKey, positions, mobile); }, [book, rootKey, positions, mobile]);
  useEffect(() => { scene.current?.highlight(engaged, selectedId); }, [engaged, selectedId]);
  useEffect(() => { scene.current?.setTint(tint); }, [tint]);

  const open = (edition: MapBook, entry?: Connection) => onSelect(edition, entry, scene.current?.bounds(mapBookKey(edition)));

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !scene.current) return;
    const point = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, point);
    if (pointers.current.size === 1) {
      gesture.current = { start: point, moved: false, time: event.timeStamp, speed: 0 };
      event.currentTarget.dataset.pointerFocus = "true";
      event.currentTarget.focus({ preventScroll: true });
    } else if (gesture.current) {
      gesture.current.moved = true;
      gesture.current.speed = 0;
    }
    scene.current.grab();
    event.currentTarget.setPointerCapture(event.pointerId);
    setHover(undefined);
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const previous = pointers.current.get(event.pointerId);
    const drag = gesture.current;
    if (!previous || !drag) {
      if (event.pointerType === "mouse" && !pointers.current.size) {
        const hit = scene.current?.pick(event.clientX, event.clientY, true);
        event.currentTarget.style.cursor = hit ? "pointer" : "";
        setHover(hit && mapBookKey(hit.book));
      }
      return;
    }
    const next = { x: event.clientX, y: event.clientY };
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const distance = Math.hypot(previous.x - other.x, previous.y - other.y);
      if (distance > 6) scene.current?.zoom(Math.hypot(next.x - other.x, next.y - other.y) / distance);
    } else if (drag.moved || Math.hypot(next.x - drag.start.x, next.y - drag.start.y) > 4) {
      const from = drag.moved ? previous : drag.start;
      const radians = (next.x - from.x) * sensitivity;
      const elapsed = Math.max(.008, (event.timeStamp - drag.time) / 1000);
      scene.current?.drag(radians, (next.y - from.y) * .0015);
      drag.speed = drag.speed * .28 + radians / elapsed * .72;
      drag.time = event.timeStamp;
      drag.moved = true;
    }
    pointers.current.set(event.pointerId, next);
  }

  function pointerEnd(event: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.delete(event.pointerId) || pointers.current.size) return;
    const drag = gesture.current;
    gesture.current = null;
    const released = event.type === "pointerup";
    scene.current?.release(released && drag?.moved && event.timeStamp - drag.time < 95 ? drag.speed : 0);
    if (released && drag && !drag.moved) {
      const hit = scene.current?.pick(event.clientX, event.clientY, false);
      if (hit) open(hit.book, hit.entry);
    }
  }

  return (
    <div className="map-atlas">
      <motion.div className="map-atlas-wash" aria-hidden initial={false} animate={{ backgroundColor: tint }} transition={{ duration: reduced ? 0 : .75 }} />
      <div className="map-atlas-label">{items.length} {items.length === 1 ? "connection" : "connections"}</div>
      <div className="map-canvas" ref={stage} role="region" aria-label="3D book solar system. Drag to turn, scroll or pinch to zoom. Arrow keys rotate or tilt. Plus and minus zoom. Home resets the view."
        tabIndex={unavailable ? -1 : 0} hidden={unavailable}
        onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd} onLostPointerCapture={pointerEnd}
        onPointerLeave={(event) => { event.currentTarget.style.cursor = ""; setHover(undefined); }}
        onBlur={(event) => { delete event.currentTarget.dataset.pointerFocus; }}
        onKeyDown={(event) => {
          delete event.currentTarget.dataset.pointerFocus;
          if (event.key === "ArrowLeft") scene.current?.turn(-Math.PI / 8, true);
          else if (event.key === "ArrowRight") scene.current?.turn(Math.PI / 8, true);
          else if (event.key === "ArrowUp") scene.current?.tilt(.06);
          else if (event.key === "ArrowDown") scene.current?.tilt(-.06);
          else if (event.key === "=" || event.key === "+") scene.current?.zoom(1.16);
          else if (event.key === "-") scene.current?.zoom(1 / 1.16);
          else if (event.key === "Home") scene.current?.reset();
          else return;
          event.preventDefault();
        }} />

      <div className={unavailable ? "map-webgl-fallback" : "map-keyboard-books"}>
        {unavailable && <p>3D is unavailable on this device. You can still explore the books below.</p>}
        {[{ book, entry: undefined }, ...items.map((entry) => ({ book: entry.book, entry }))].map(({ book: edition, entry }) => {
          const id = mapBookKey(edition);
          const label = entry ? kinds[entry.kind] : "Main book";
          return <button type="button" key={id} onClick={() => open(edition, entry)}
            onFocus={() => setFocused(id)} onBlur={() => setFocused(undefined)} aria-pressed={id === selectedId}>
            {unavailable && <BookCover title={edition.title} author={edition.author} coverUrl={mapCover(edition)} />}
            <span><strong>{edition.title}</strong><small>{edition.author} · {label}</small></span>
          </button>;
        })}
      </div>

      {engaged && !unavailable && (connection || engaged === rootId) && <div className="map-connection-note" role="status">
        <span>{connection ? kinds[connection.kind] : "Main book"}</span>
        <strong>{inspected.title}</strong>
        <span>{inspected.author}</span>
        {connection && <p>{connection.reason}</p>}
        {inspected.readBy?.length ? <p>Read by {inspected.readBy.join(" and ")}</p> : null}
      </div>}
      {!unavailable && <div className="map-camera-actions" aria-label="Map view controls" role="group">
        {!reduced && items.length > 0 && <button type="button" aria-label={playing ? "Pause orbits" : "Resume orbits"} title={playing ? "Pause orbits" : "Resume orbits"} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={16} /> : <Play size={16} />}</button>}
        <button type="button" aria-label="Turn the books left" title="Turn left" onClick={() => scene.current?.turn(-Math.PI / 5)}><RotateCcw size={16} /></button>
        <button type="button" aria-label="Turn the books right" title="Turn right" onClick={() => scene.current?.turn(Math.PI / 5)}><RotateCw size={16} /></button>
        <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => scene.current?.zoom(1 / 1.16)}><Minus size={16} /></button>
        <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => scene.current?.zoom(1.16)}><Plus size={16} /></button>
        <button type="button" aria-label="Reset view" title="Reset view" onClick={() => scene.current?.reset()}><Focus size={16} /></button>
      </div>}
    </div>
  );
}
