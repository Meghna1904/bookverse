import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { coverPaletteFromImage } from "@/lib/cover-palette";
import { spineArt, type SpineBook } from "@/lib/spine-art";
import { spring } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { fitSpineLettering, type SpineLettering } from "@/lib/spine-lettering";
import "./book-spine.css";

export function BookSpine({ book, tint, decorative = false, layFlat = false, className, onClick }: {
  book: SpineBook;
  tint?: string;
  decorative?: boolean;
  layFlat?: boolean;
  className?: string;
  onClick?: (event: MouseEvent<HTMLButtonElement>, accent?: string) => void;
}) {
  const reduced = useReducedMotion();
  const button = useRef<HTMLButtonElement>(null);
  const [accent, setAccent] = useState<{ url: string; value: string }>();
  const [failed, setFailed] = useState<string>();
  const lettering = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState<SpineLettering>();
  const coverAccent = tint ?? (accent?.url === book.coverUrl ? accent?.value : undefined);
  const art = spineArt(book, coverAccent);
  const original = art.artwork && failed !== art.artwork;
  const fragment = book.coverUrl && failed !== book.coverUrl && art.treatment === "illustrated";
  const coverWash = !original && !book.spineColor && !coverAccent && book.coverUrl && failed !== book.coverUrl;

  useEffect(() => {
    const area = lettering.current;
    if (!area || typeof ResizeObserver === "undefined") return;
    const context = document.createElement("canvas").getContext("2d");
    if (!context) return;
    let active = true;
    const fitText = () => {
      const titleNode = area.querySelector(".book-spine-title > span");
      if (!active || !titleNode || !area.clientWidth || !area.clientHeight) return;
      const titleStyle = getComputedStyle(titleNode);
      const title = titleStyle.textTransform === "uppercase" ? book.title.toUpperCase() : book.title;
      const next = fitSpineLettering(title, book.author?.toUpperCase(), area.clientWidth, area.clientHeight,
        (word, size, spacing) => {
          context.font = `${titleStyle.fontStyle} ${titleStyle.fontWeight} ${size}px ${titleStyle.fontFamily}`;
          return context.measureText(word).width + Array.from(word).length * spacing;
        }, (word, size, spacing) => {
          context.font = `550 ${size}px Inter, sans-serif`;
          return context.measureText(word).width + Array.from(word).length * spacing;
        }, art.fontSize);
      setFit((current) => JSON.stringify(current) === JSON.stringify(next) ? current : next);
    };
    const observer = new ResizeObserver(fitText);
    observer.observe(area);
    void document.fonts?.ready.then(fitText);
    return () => { active = false; observer.disconnect(); };
  }, [book.author, book.title, art.fontSize, art.type, original]);

  useEffect(() => {
    const url = book.coverUrl;
    const node = button.current;
    if (!url || !node || decorative || art.artwork) return;
    let active = true;
    const load = () => void coverPaletteFromImage(url).then((value) => { if (active && value) setAccent({ url, value }); });
    if (typeof IntersectionObserver === "undefined") { load(); return () => { active = false; }; }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      load();
    }, { rootMargin: "120px 0px" });
    observer.observe(node);
    return () => { active = false; observer.disconnect(); };
  }, [book.coverUrl, art.artwork, decorative]);

  const readable = `${book.title}${book.author ? ` by ${book.author}` : ""}`;
  const interactive = !reduced && !decorative;
  const style = {
    "--spine-ground": art.ground, "--spine-ink": art.ink, "--spine-foil": art.foil,
    "--spine-title-size": `${art.fontSize}px`, transformPerspective: 900,
  } as CSSProperties;

  return (
    <motion.button ref={button} type="button" tabIndex={decorative ? -1 : undefined}
      aria-hidden={decorative || undefined} aria-label={`Open ${readable}`} title={decorative ? undefined : readable}
      className={cn("spine book-spine", className)} style={style} data-treatment={art.treatment} data-binding={art.binding} data-title-type={art.type} data-cover-wash={Boolean(coverWash)} data-lay-flat={layFlat}
      onClick={(event) => onClick?.(event, coverAccent)} initial={false} animate="rest"
      whileHover={interactive ? "drawn" : undefined} whileFocus={interactive ? "drawn" : undefined} whileTap={interactive ? "pressed" : undefined}
      variants={{ rest: { x: 0, y: 0, rotateY: 0, scale: 1 }, drawn: { x: layFlat ? -3 : 0, y: layFlat ? 0 : -7, rotateY: layFlat ? 0 : -7, scale: 1 }, pressed: { x: 0, y: layFlat ? 0 : -2, rotateY: layFlat ? 0 : -3, scale: .985 } }} transition={spring}>
      <motion.span className="book-spine-paper" aria-hidden="true" initial={false}
        variants={{ rest: { scaleX: .12, opacity: 0 }, drawn: { scaleX: 1, opacity: 1 }, pressed: { scaleX: .4, opacity: .65 } }} transition={spring} />
      <span className="book-spine-board" aria-hidden="true">
        {coverWash && <img className="book-spine-cover-wash" src={book.coverUrl ?? undefined} alt="" loading="lazy" onError={() => setFailed(book.coverUrl ?? undefined)} />}
        {original ? <img className="book-spine-artwork" src={art.artwork} alt="" loading="lazy" onError={() => setFailed(art.artwork)} /> : (
          <>
            <span className="book-spine-head" data-fragment={Boolean(fragment)}>
              {fragment ? <img src={book.coverUrl ?? undefined} alt="" loading="lazy" onError={() => setFailed(book.coverUrl ?? undefined)} /> : <i data-ornament={art.ornament} />}
            </span>
            <span ref={lettering} className="book-spine-lettering" data-orientation={fit?.orientation}>
              <span className="book-spine-title" style={fit ? { "--fitted-size": `${fit.size}px`, "--fitted-spacing": `${fit.spacing}px` } as CSSProperties : undefined}>
                {(fit?.lines ?? art.lines).map((line, index) => <span key={index}>{line}</span>)}
              </span>
              {fit?.author.length ? <span className="book-spine-author" style={{ fontSize: fit.authorSize }}>{fit.author.map((line, index) => <span key={index}>{line}</span>)}</span> : null}
            </span>
            <span className="book-spine-foot">{art.mark || <i data-ornament={art.ornament} />}</span>
          </>
        )}
        <motion.span className="book-spine-light" initial={false}
          variants={{ rest: { opacity: 0 }, drawn: { opacity: .82 }, pressed: { opacity: .25 } }} transition={spring} />
      </span>
    </motion.button>
  );
}
