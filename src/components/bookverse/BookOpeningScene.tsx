import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { animate, motion, useMotionValue, useTransform, type MotionValue } from "framer-motion";
import { editionArt, type EditionBook } from "@/lib/edition-art";
import { coverPaletteFromImage } from "@/lib/cover-palette";
import { easeOut } from "@/lib/motion";
import type { BookBounds, ShelfOrigin } from "@/lib/shelf-motion";
import { BookSpine } from "./BookSpine";
import { VolumeFaces } from "./EditionVolume";
import "./book-opening.css";

const sheets = Array.from({ length: 8 }, (_, index) => index);
const panelCount = 5;
const unit = (value: number) => Math.min(1, Math.max(0, value));

type Pose = { bounds: BookBounds; angle?: number };
export type OpeningFlight = {
  key: number;
  book: EditionBook;
  shelf?: ShelfOrigin;
  from?: Pose;
  to?: Pose;
  short: boolean;
  returning?: boolean;
  /** A catalogue book has no detail page: the flight lands on its own and hands over to the page below. */
  catalogue?: boolean;
};

function Paper({ phase, index }: { phase: MotionValue<number>; index: number }) {
  const start = .49 + index * .045;
  const turn = useTransform(phase, (value) => unit((value - start) / .17));
  const rotateY = useTransform(turn, [0, .22, .75, 1], [0, -20, -138, -178]);
  const opacity = useTransform(turn, [0, .035, .94, 1], [0, 1, 1, 0]);
  return (
    <motion.div className="opening-sheet" style={{ rotateY, opacity, zIndex: 10 + index }}>
      <PaperPanel turn={turn} index={0} />
    </motion.div>
  );
}

function PaperPanel({ turn, index }: { turn: MotionValue<number>; index: number }) {
  const rotateY = useTransform(turn, (value) => index ? -Math.sin(value * Math.PI) * (7 + index * 2.4) : 0);
  return (
    <motion.div className="opening-fold" style={{ rotateY }}>
      <div className="opening-paper-surface" />
      {index + 1 < panelCount && <PaperPanel turn={turn} index={index + 1} />}
    </motion.div>
  );
}

export function BookOpeningScene({ flight, reduced, onComplete, onCancel }: { flight: OpeningFlight; reduced: boolean; onComplete: () => void; onCancel: () => void }) {
  const { book, from, to, shelf, short, returning, catalogue } = flight;
  const phase = useMotionValue(0);
  const stillAngle = useMotionValue(0);
  const [turned, setTurned] = useState(reduced || Boolean(returning));
  const [tint, setTint] = useState<{ url: string; color?: string }>();
  const art = editionArt(book);
  const height = Math.min(350, window.innerHeight * .54, window.innerWidth * .67);
  const width = height * art.aspect;
  const centre = { left: (window.innerWidth - width) / 2, top: (window.innerHeight - height) / 2 - 12, width, height };
  const start = from?.bounds ?? centre;
  const finish = to?.bounds ?? (returning ? start : centre);
  const spine = shelf && shelf.presentation !== "cover" && shelf.presentation !== "catalogue";
  const spineBounds = returning ? finish : start;
  const flat = shelf?.presentation === "stack";
  const returnFrames = [0, .24, .72, 1];
  const openFrames = [0, .16, .34, 1, 1.23, 2];
  const frames = returning ? returnFrames : openFrames;
  const x = useTransform(phase, frames, returning
    ? [start.left, start.left + 6, finish.left + (finish.width * .13), finish.left]
    : [start.left, start.left + (from ? 8 : 0), centre.left, centre.left + width * .42, centre.left + width * .42, finish.left]);
  const y = useTransform(phase, frames, returning
    ? [start.top, start.top - 8, finish.top - 14, finish.top]
    : [start.top, start.top - (from ? 14 : 0), centre.top, centre.top, centre.top, finish.top]);
  const scaleX = useTransform(phase, frames, returning
    ? [start.width / width, start.width / width * 1.035, finish.width / width * 1.24, finish.width / width]
    : [start.width / width, start.width / width * 1.13, 1, 1, 1, finish.width / width]);
  const scaleY = useTransform(phase, frames, returning
    ? [start.height / height, start.height / height * 1.035, finish.height / height, finish.height / height]
    : [start.height / height, start.height / height * 1.03, 1, 1, 1, finish.height / height]);
  const yaw = useTransform(phase, returning ? [0, .38, .86, 1] : [0, .12, .34, .49, 1, 2], returning
    ? [from?.angle ?? 0, -8, spine ? 68 : -4, spine ? 90 : 0]
    : [spine ? 90 : from ? -4 : 0, spine ? 75 : -7, 0, 0, -9, to?.angle ?? 0]);
  const pitch = useTransform(phase, returning ? [0, .35, 1] : [0, .35, .9, 1.35, 2], returning ? [0, 5, 0] : [0, 2, 8, 6, 0]);
  const hinge = useTransform(phase, returning ? [0, .2, .56, 1] : [0, .40, .58, 1, 1.20, 1.62, 2], returning
    ? [-48, -67, 0, 0] : [0, 0, -160, -174, -174, 0, 0]);
  const spineOpacity = useTransform(phase, returning ? [.78, .99] : [.035, .19], returning ? [0, 1] : [1, 0]);
  const physicalOpacity = useTransform(spineOpacity, (value) => spine ? 1 - value : 1);
  const ambientOpacity = useTransform(phase, returning ? [0, 1] : [0, .36, 1.12, 1.87], returning ? [.72, 0] : [.12, 1, 1, 0]);
  const pageReveal = useTransform(phase, [1, 1.17, 1.47, 1.93], [0, 1, .92, 0]);
  const pageX = useTransform(phase, [1.05, 1.56], [centre.left + width * .42, 0]);
  const pageY = useTransform(phase, [1.05, 1.56], [centre.top, 0]);
  const pageWidth = useTransform(phase, [1.05, 1.56], [1, window.innerWidth / width]);
  const pageHeight = useTransform(phase, [1.05, 1.56], [1, window.innerHeight / height]);
  const laidPaper = useTransform(phase, [.42, .55, 1.27, 1.62], [0, 1, 1, 0]);
  const shadow = useTransform(phase, returning ? [0, .5, 1] : [0, .35, 1, 2], returning ? [.58, .92, 0] : [0, .65, .88, .42]);
  const returningOpacity = useTransform(phase, [.28, 1], [1, 0]);

  useEffect(() => {
    if (!book.coverUrl) return;
    const url = book.coverUrl;
    let current = true;
    void coverPaletteFromImage(url).then((color) => { if (current) setTint({ url, color }); });
    return () => { current = false; };
  }, [book.coverUrl]);

  useEffect(() => {
    if (reduced) return;
    if (returning || turned) return;
    const animation = animate(phase, 1, { duration: short ? .95 : 1.5, ease: "linear", onComplete: () => setTurned(true) });
    return () => animation.stop();
  }, [phase, reduced, returning, short, turned]);

  useEffect(() => {
    const ready = returning || ((turned || reduced) && (Boolean(to) || Boolean(catalogue)));
    if (!ready) return;
    if (reduced) {
      const frame = requestAnimationFrame(onComplete);
      return () => cancelAnimationFrame(frame);
    }
    const animation = animate(phase, returning ? 1 : 2, {
      duration: returning ? .55 : short ? .42 : .58, ease: easeOut, onComplete,
    });
    return () => animation.stop();
  }, [onComplete, phase, reduced, returning, short, to, turned]);

  const colour = tint?.url === book.coverUrl ? tint?.color : undefined;
  return createPortal(
    <div className="book-opening" data-still={reduced || undefined} style={{ "--opening-tint": colour ?? book.spineColor ?? art.accent ?? "var(--forest)" } as CSSProperties}>
      <div className="opening-stage" aria-hidden="true">
        <motion.div className="opening-ambient" style={{ opacity: reduced ? 1 : ambientOpacity }} />
        {!returning && !reduced && <motion.div className="opening-page-reveal" style={{ width, height, opacity: pageReveal, x: pageX, y: pageY, scaleX: pageWidth, scaleY: pageHeight }} />}
        <motion.div className="opening-object" style={{ width, height, opacity: returning && !to ? returningOpacity : 1, x: reduced ? centre.left : x, y: reduced ? centre.top : y, scaleX: reduced ? 1 : scaleX, scaleY: reduced ? 1 : scaleY }}>
          <motion.div className="edition-contact" style={{ opacity: reduced ? .52 : shadow }} />
          {spine && !reduced && <motion.div className="opening-spine" style={{ opacity: spineOpacity }}>
            <div className="opening-spine-layout" style={{ width: spineBounds.width, height: spineBounds.height, transform: `scale(${width / spineBounds.width}, ${height / spineBounds.height})` }}>
              <div className={flat ? "opening-flat-spine" : undefined} style={flat ? { width: spineBounds.height, height: spineBounds.width } : { height: "100%" }}>
                <BookSpine book={shelf} tint={shelf.spineTint} decorative layFlat={flat} />
              </div>
            </div>
          </motion.div>}
          <motion.div className="opening-volume" style={{ opacity: reduced ? 1 : physicalOpacity }}>
            <VolumeFaces book={book} yaw={reduced ? stillAngle : yaw} pitch={reduced ? undefined : pitch} hinge={reduced ? undefined : hinge} eager>
              {!returning && !reduced && <>
                <motion.div className="opening-leaf" style={{ opacity: laidPaper }} />
                <motion.div className="opening-leaf opening-left-leaf" style={{ opacity: laidPaper }} />
                {sheets.map((index) => <Paper key={index} phase={phase} index={index} />)}
              </>}
            </VolumeFaces>
          </motion.div>
        </motion.div>
      </div>
      {!returning && !to && <div className="opening-status">
        <span role="status" className={turned ? undefined : "sr-only"}>Opening {book.title === "Book" ? "book" : book.title}…</span>
        {turned && <button type="button" onClick={onCancel}>Go back</button>}
      </div>}
    </div>, document.body,
  );
}
