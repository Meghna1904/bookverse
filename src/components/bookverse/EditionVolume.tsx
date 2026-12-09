import { motion, useReducedMotion, useSpring, useTransform, type MotionValue } from "framer-motion";
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent, type Ref } from "react";
import { editionArt, type EditionBook } from "@/lib/edition-art";
import { coverPaletteFromImage } from "@/lib/cover-palette";
import { bookSpring, spring } from "@/lib/motion";
import { BookCover } from "./primitives";

export function VolumeFaces({ book, yaw, pitch, hinge, children, eager, sampleCloth = true }: { book: EditionBook; yaw?: MotionValue<number>; pitch?: MotionValue<number>; hinge?: MotionValue<number>; children?: React.ReactNode; eager?: boolean; sampleCloth?: boolean }) {
  const art = editionArt(book);
  const [sample, setSample] = useState<{ url: string; colour?: string }>();
  const [failedWash, setFailedWash] = useState<string>();
  const colour = sample?.url === book.coverUrl ? sample?.colour : undefined;
  const showCoverWash = sampleCloth && !art.spineArtwork && !book.spineColor && !colour && book.coverUrl && failedWash !== book.coverUrl;
  useEffect(() => {
    const url = book.coverUrl;
    if (!sampleCloth || !url || book.spineColor || art.spineArtwork) return;
    let mounted = true;
    void coverPaletteFromImage(url).then((value) => { if (mounted) setSample({ url, colour: value }); });
    return () => { mounted = false; };
  }, [book.coverUrl, book.spineColor, art.spineArtwork, sampleCloth]);
  return (
    <div aria-hidden="true" className="edition-object" data-binding={art.binding} style={{ "--volume-depth": `${art.depth}px`, "--volume-ratio": art.aspect, "--volume-cloth": book.spineColor ?? colour ?? art.accent ?? "#4c5241" } as CSSProperties}>
      <motion.div className="edition-volume" style={{ rotateY: yaw, rotateX: pitch }}>
        <div className="edition-front-mount">
          <motion.div className="edition-jacket" style={{ rotateY: hinge }}>
            <div className="edition-face edition-front"><BookCover title={book.title} author={book.author} coverUrl={book.coverUrl} className="journal-cover-art h-full" eager={eager} /></div>
            {hinge && <div className="edition-face edition-endpaper" />}
          </motion.div>
        </div>
        <div className="edition-face edition-back">{art.backArtwork && <img src={art.backArtwork} alt="Back cover" draggable={false} />}</div>
        <div className="edition-face edition-spine">
          {art.spineArtwork ? <img src={art.spineArtwork} alt="Spine artwork" draggable={false} /> : <>
            {showCoverWash && <img className="book-spine-cover-wash" src={book.coverUrl ?? undefined} alt="" draggable={false} onError={() => setFailedWash(book.coverUrl ?? undefined)} />}
            <span aria-hidden>{book.title}</span>
          </>}
        </div>
        <div className="edition-face edition-pages" />
        <div className="edition-face edition-top" />
        <div className="edition-face edition-bottom" />
        {children}
      </motion.div>
    </div>
  );
}

export function EditionVolume({ book, coverRef, startAngle = 0, minimal = false }: {
  book: EditionBook; coverRef: Ref<HTMLDivElement>; startAngle?: number; minimal?: boolean;
}) {
  const reduced = useReducedMotion();
  const titleId = useId();
  const angle = useSpring(startAngle, bookSpring);
  const hover = useSpring(0, spring);
  const vertical = useSpring(0, spring);
  const yaw = useTransform([angle, hover], ([rotation, offset]: number[]) => rotation + offset);
  const shadow = useTransform(yaw, (value) => .58 + Math.abs(Math.cos(value * Math.PI / 180)) * .42);
  const [settled, setSettled] = useState(startAngle);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ pointer: number; x: number; lastX: number; rotation: number; velocity: number; time: number } | null>(null);
  const art = editionArt(book);
  const face = ((Math.round(settled / 90) % 4) + 4) % 4;
  const labels = ["Front cover", art.spineArtwork ? "Spine" : "Reconstructed spine", art.backArtwork ? "Back cover" : "Back cover artwork unavailable", "Paper edge"];
  const minTurn = -.65;

  const settle = (target: number) => {
    setSettled(target);
    if (reduced) angle.jump(target);
    else angle.set(target);
  };

  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, x: event.clientX, lastX: event.clientX, rotation: angle.get(), velocity: 0, time: event.timeStamp };
    hover.set(0);
    vertical.set(0);
    setDragging(true);
  };

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const active = drag.current;
    if (active && active.pointer === event.pointerId) {
      const elapsed = Math.max(8, event.timeStamp - active.time);
      active.velocity = (event.clientX - active.lastX) / elapsed;
      active.lastX = event.clientX;
      active.time = event.timeStamp;
      if (!reduced) angle.jump(active.rotation + (event.clientX - active.x) * minTurn);
    } else if (!active && !reduced && event.pointerType === "mouse") {
      const box = event.currentTarget.getBoundingClientRect();
      hover.set(((event.clientX - box.left) / box.width - .5) * 10);
      vertical.set((.5 - (event.clientY - box.top) / box.height) * 7);
    }
  };

  const end = (event: PointerEvent<HTMLDivElement>, cancel = false) => {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    drag.current = null;
    setDragging(false);
    if (cancel) { settle(settled); return; }
    const distance = event.clientX - active.x;
    if (Math.abs(distance) < 9) { settle(settled); return; }
    const glide = event.timeStamp - active.time < 90 ? Math.max(-35, Math.min(35, active.velocity * 68 * minTurn)) : 0;
    let next = Math.round((active.rotation + distance * minTurn + glide) / 90) * 90;
    if (next === settled && Math.abs(distance) > 24) next += distance > 0 ? -90 : 90;
    settle(next);
  };

  return (
    <div className="edition-viewer">
      <div className="edition-turntable" ref={coverRef} tabIndex={0} role="group" aria-label={`Inspect ${book.title}`} aria-describedby={titleId}
        data-dragging={dragging} data-book-angle={settled}
        onPointerDown={down} onPointerMove={move} onPointerUp={end}
        onPointerCancel={(event) => end(event, true)} onLostPointerCapture={(event) => end(event, true)}
        onPointerLeave={() => { hover.set(0); vertical.set(0); }} onDoubleClick={() => settle(0)}
        onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight", "Home"].includes(event.key)) return;
          event.preventDefault();
          settle(event.key === "Home" ? 0 : settled + (event.key === "ArrowLeft" ? 90 : -90));
        }}>
        <motion.div className="edition-contact" style={{ scaleX: shadow }} />
        <VolumeFaces book={book} yaw={yaw} pitch={vertical} />
      </div>
      {!minimal && <div className="edition-turn-controls" role="group" aria-label="Rotate book">
        <button type="button" className="journal-icon" onClick={() => settle(settled + 90)} aria-label="Rotate book left"><ChevronLeft size={16} /></button>
        <span aria-live="polite">{labels[face]}</span>
        <button type="button" className="journal-icon" onClick={() => settle(settled - 90)} aria-label="Rotate book right"><ChevronRight size={16} /></button>
        <button type="button" className="journal-icon" onClick={() => settle(0)} aria-label="Reset book view"><RotateCcw size={14} /></button>
      </div>}
      {minimal && <span className="sr-only" aria-live="polite">{labels[face]}</span>}
      <span id={titleId} className="sr-only">Drag the book or use the arrow keys to rotate. Use Home or double-click to reset.</span>
    </div>
  );
}
