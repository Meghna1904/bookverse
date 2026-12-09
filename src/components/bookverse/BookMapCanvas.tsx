import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { ArrowDownLeft, Focus, Minus, Plus, RotateCcw, RotateCw } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { kinds, mapBookKey, mapCover, type Connection, type MapBook } from "@/lib/book-map";
import { bookMapLayout } from "@/lib/book-map-layout";
import { luxe, reveal, spring, stagger } from "@/lib/motion";
import type { MapOrigin } from "./BookMapLink";
import { BookCover } from "./primitives";

const clampZoom = (value: number) => Math.max(.65, Math.min(2.6, value));
const wrapDegrees = (value: number) => ((value + 180) % 360 + 360) % 360 - 180;

export function BookMapCanvas({ book, items, mobile, selected, onSelect, origin, tint }: {
  book: MapBook; items: Connection[]; mobile: boolean; selected?: MapBook; onSelect: (book: MapBook, entry?: Connection, source?: HTMLElement) => void;
  origin?: MapOrigin; tint: string;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const rootId = mapBookKey(book);
  const selectedId = selected && mapBookKey(selected);
  const layout = useMemo(() => bookMapLayout(items, mobile), [items, mobile]);
  const [size, setSize] = useState({ w: 0, h: 0, left: 0, top: 0 });
  const [hover, setHover] = useState<string>();
  const panX = useMotionValue(0);
  const panY = useMotionValue(0);
  const zoomTarget = useMotionValue(1);
  const rotateTarget = useMotionValue(0);
  const zoom = useSpring(zoomTarget, luxe);
  const smoothedX = useSpring(panX, luxe);
  const smoothedY = useSpring(panY, luxe);
  const ring = useSpring(rotateTarget, luxe);
  const counter = useTransform(reduced ? rotateTarget : ring, (value) => -value);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ mode: "rotate" | "pan"; angle: number; rotate: number } | undefined>(undefined);
  const fit = size.w ? Math.min(size.w / layout.width, size.h / layout.height) : 1;

  const angleAt = (clientX: number, clientY: number) => {
    const centreX = size.left + size.w / 2 + panX.get() * fit * zoomTarget.get();
    const centreY = size.top + size.h / 2 + panY.get() * fit * zoomTarget.get();
    return Math.atan2(clientY - centreY, clientX - centreX) * 180 / Math.PI;
  };

  useEffect(() => {
    const node = stage.current;
    if (!node) return;
    const measure = () => {
      const bounds = node.getBoundingClientRect();
      setSize({ w: bounds.width, h: bounds.height, left: bounds.left, top: bounds.top });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        zoomTarget.set(clampZoom(zoomTarget.get() * Math.exp(-event.deltaY * .006)));
        return;
      }
      // The listener sits on the canvas, so the ring turns whenever the cursor is over the map.
      event.preventDefault();
      rotateTarget.set(rotateTarget.get() - event.deltaY * .16);
    };
    node.addEventListener("wheel", wheel, { passive: false });
    return () => { observer.disconnect(); node.removeEventListener("wheel", wheel); };
  }, [rotateTarget, zoomTarget]);

  const setZoom = (value: number) => zoomTarget.set(clampZoom(value));
  const recenter = () => { panX.set(0); panY.set(0); };
  const resetCamera = () => { recenter(); rotateTarget.set(0); setZoom(1); };
  const turn = (degrees: number) => rotateTarget.set(rotateTarget.get() + degrees);

  const pointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as Element).closest("button")) return;
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    drag.current = pointers.current.size === 1
      ? event.shiftKey
        ? { mode: "pan", angle: 0, rotate: rotateTarget.get() }
        : { mode: "rotate", angle: angleAt(event.clientX, event.clientY), rotate: rotateTarget.get() }
      : undefined;
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const next = { x: event.clientX, y: event.clientY };
    if (pointers.current.size > 1) {
      const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
      if (other) {
        const distance = Math.hypot(previous.x - other.x, previous.y - other.y);
        if (distance > 10) setZoom(zoomTarget.get() * Math.hypot(next.x - other.x, next.y - other.y) / distance);
      }
      drag.current = undefined;
    } else if (drag.current?.mode === "pan") {
      panX.set(panX.get() + (next.x - previous.x) / fit);
      panY.set(panY.get() + (next.y - previous.y) / fit);
    } else if (drag.current?.mode === "rotate") {
      rotateTarget.set(drag.current.rotate + wrapDegrees(angleAt(next.x, next.y) - drag.current.angle));
    }
    pointers.current.set(event.pointerId, next);
  };
  const release = (event: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    if (!pointers.current.size) drag.current = undefined;
  };
  useEffect(() => {
    panX.set(0); panY.set(0); zoomTarget.set(1); rotateTarget.set(0);
  }, [rootId, panX, panY, rotateTarget, zoomTarget]);
  const originCenter = origin && size.w ? {
    x: (origin.left + origin.width / 2 - size.left - size.w / 2) / fit,
    y: (origin.top + origin.height / 2 - size.top - size.h / 2) / fit,
    scale: Math.max(.22, Math.min(1.25, origin.height / (layout.main * 1.5 * fit))),
  } : null;

  const nodeView = (node: { id: string; book: MapBook; x: number; y: number; entry?: Connection }, i: number, primary: boolean): ReactNode => {
    const width = primary ? layout.main : layout.cover;
    const x = node.x - width / 2;
    const y = node.y - width * .75;
    const incoming = primary ? originCenter : null;
    return <motion.div className="map-node" key={node.id} data-center={primary} data-active={selectedId === node.id}
      style={primary ? undefined : { rotate: counter }}
      initial={reduced ? false : { x: layout.cx - width / 2 + (incoming?.x ?? 0), y: layout.cy - width * .75 + (incoming?.y ?? 0), opacity: incoming ? 1 : 0, scale: incoming?.scale ?? .75 }}
      animate={{ x, y, width, opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: .84 }}
      transition={reduced ? { duration: 0 } : { ...luxe, opacity: { duration: .3, delay: primary ? 0 : .26 + Math.min(i, 8) * stagger } }}>
      <motion.button type="button" className="map-node-button" aria-label={node.entry ? `${node.book.title}, ${kinds[node.entry.kind]}` : `${node.book.title}, centre book`}
        aria-pressed={selectedId === node.id} onClick={(event) => onSelect(node.book, node.entry, event.currentTarget)}
        onMouseEnter={() => setHover(node.id)} onMouseLeave={() => setHover(undefined)} onFocus={() => setHover(node.id)} onBlur={() => setHover(undefined)}
        whileHover={reduced ? undefined : primary ? { y: -6, rotateX: 2, rotateY: -3 } : { y: -6 }} whileTap={reduced ? undefined : { scale: .98 }} style={{ transformPerspective: 620 }} transition={spring}>
        <BookCover title={node.book.title || "Opening book…"} author={node.book.author} coverUrl={mapCover(node.book)} />
        {node.book.readBy?.length ? <span className="map-node-read" title={`Read by ${node.book.readBy.join(" and ")}`} aria-label={`Read by ${node.book.readBy.join(" and ")}`}>{node.book.readBy.map((name) => name[0]).join("·")}</span> : null}
      </motion.button>
      {node.entry && hover === node.id && <span className="map-node-label" aria-hidden>{kinds[node.entry.kind]}</span>}
    </motion.div>;
  };

  return (
    <div className="map-atlas" style={{ "--map-cover-tint": tint } as CSSProperties}>
      <motion.div className="map-atlas-wash" initial={false} animate={{ backgroundColor: tint }} transition={reduced ? { duration: 0 } : { duration: .65, delay: .12 }} />
      <div className="map-atlas-grain" aria-hidden />
      <div className="map-atlas-label" aria-hidden><span>BOOK MAP</span><span>{items.length} {items.length === 1 ? "connection" : "connections"}</span></div>
      <div className="map-canvas" ref={stage} role="group" aria-label="Book cover map. Drag to turn the books in a circle, shift-drag to pan, arrow keys turn, plus and minus zoom."
        tabIndex={0} onPointerDown={pointerDown} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key === "ArrowLeft") { event.preventDefault(); turn(-18); }
          else if (event.key === "ArrowRight") { event.preventDefault(); turn(18); }
          else if (event.key === "ArrowUp") { event.preventDefault(); panY.set(panY.get() + 65); }
          else if (event.key === "ArrowDown") { event.preventDefault(); panY.set(panY.get() - 65); }
          else if (event.key === "=" || event.key === "+") setZoom(zoomTarget.get() * 1.18);
          else if (event.key === "-") setZoom(zoomTarget.get() / 1.18);
          else if (event.key === "Home") { event.preventDefault(); resetCamera(); }
        }}>
        {size.w > 0 && (
          <div className="map-world" style={{ width: layout.width, height: layout.height, marginLeft: -layout.width / 2, marginTop: -layout.height / 2, transform: `scale(${fit})` }}>
            <motion.div className="map-camera" data-browsing={Boolean(hover) || Boolean(selectedId)} style={{ x: reduced ? panX : smoothedX, y: reduced ? panY : smoothedY, scale: reduced ? zoomTarget : zoom }}>
              <motion.div className="map-ring" style={{ rotate: reduced ? rotateTarget : ring, transformOrigin: `${layout.cx}px ${layout.cy}px` }}>
                <svg className="map-lines" width={layout.width} height={layout.height} aria-hidden="true">
                  <defs>
                    <radialGradient id="map-line-gradient" gradientUnits="userSpaceOnUse" cx={layout.cx} cy={layout.cy} r={Math.max(layout.width, layout.height) / 2}>
                      <stop offset="0%" stopColor="#f2d7a0" />
                      <stop offset="46%" stopColor="#b2966a" />
                      <stop offset="100%" stopColor="#6a5941" />
                    </radialGradient>
                  </defs>
                  <AnimatePresence initial={false}>
                    {layout.nodes.map(({ id, x, y }, i) => {
                      const bend = (y - layout.cy) * .25;
                      const d = `M ${layout.cx} ${layout.cy} C ${layout.cx + (x - layout.cx) * .41} ${layout.cy + bend}, ${x - (x - layout.cx) * .18} ${y - bend}, ${x} ${y}`;
                      return <motion.path key={id} initial={reduced ? false : { pathLength: 0, opacity: 0 }}
                        animate={{ d, pathLength: 1, opacity: hover === id || selectedId === id ? .95 : .34 }} exit={{ opacity: 0 }}
                        transition={reduced ? { duration: 0 } : { ...reveal, pathLength: { duration: .52, delay: .18 + Math.min(i, 7) * stagger } }}
                        d={d} className={hover === id || selectedId === id ? "map-line-active" : undefined} />;
                    })}
                  </AnimatePresence>
                  {!reduced && layout.nodes.filter(({ id }) => hover === id || selectedId === id).map(({ id, x, y }) => {
                    const bend = (y - layout.cy) * .25;
                    return <path key={`flow-${id}`} className="map-line-flow" d={`M ${layout.cx} ${layout.cy} C ${layout.cx + (x - layout.cx) * .41} ${layout.cy + bend}, ${x - (x - layout.cx) * .18} ${y - bend}, ${x} ${y}`} />;
                  })}
                </svg>
                <AnimatePresence>
                  {layout.nodes.map((node, i) => nodeView({ ...node, book: node.entry.book }, i + 1, false))}
                </AnimatePresence>
              </motion.div>
              {nodeView({ id: rootId, book, x: layout.cx, y: layout.cy }, 0, true)}
            </motion.div>
          </div>
        )}
      </div>
      <div className="map-camera-actions" aria-label="Map view controls" role="group">
        <button type="button" aria-label="Turn the books left" title="Turn left" onClick={() => turn(-22)}><RotateCcw size={16} /></button>
        <button type="button" aria-label="Turn the books right" title="Turn right" onClick={() => turn(22)}><RotateCw size={16} /></button>
        <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => setZoom(zoomTarget.get() * 1.22)}><Plus size={16} /></button>
        <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => setZoom(zoomTarget.get() / 1.22)}><Minus size={16} /></button>
        <button type="button" aria-label="Recenter" title="Recenter" onClick={recenter}><Focus size={16} /></button>
        <button type="button" aria-label="Fit to view" title="Fit to view" onClick={resetCamera}><ArrowDownLeft size={16} /></button>
      </div>
    </div>
  );
}
