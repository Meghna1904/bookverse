import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useReducedMotion } from "framer-motion";
import { shelfMomentEvent, type ShelfCharacter, type ShelfMoment } from "@/lib/shelf-theatre";

type Mood = "idle" | "look" | "read" | "wave" | "page" | "celebrate" | "sleep" | "stretch" | "flowers" | "hands";

const SKIN = { matildaa: "#e8c2a2", whiskeyy: "#dcae8b" } as const;
const HAIR = { matildaa: "#5a3a27", whiskeyy: "#2b2622" } as const;

/**
 * A miniature collectible figurine seated on the shelf's front ledge, legs over
 * the edge. Idle life is quiet and occasional: breathing, blinking, small head
 * turns, swinging legs, reading, and now and then a nap.
 */
export function ShelfFigurine({ character, name, size = 62 }: { character: ShelfCharacter; name: string; size?: number }) {
  const reduced = useReducedMotion();
  const [mood, setMood] = useState<Mood>("idle");
  const [look, setLook] = useState({ x: 0, y: 0 });
  const timer = useRef<number | undefined>(undefined);
  const release = useRef<number | undefined>(undefined);

  const hold = (next: Mood, ms: number) => {
    setMood(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMood("idle"), ms);
  };

  // Quiet idle loop. Long pauses, short actions.
  useEffect(() => {
    if (reduced) return;
    let alive = true;
    let quietSince = Date.now();
    const schedule = () => {
      if (!alive) return;
      const wait = 7000 + Math.random() * 7000;
      timer.current = window.setTimeout(() => {
        if (!alive) return;
        setMood((current) => {
          if (current !== "idle") return current;
          const tired = Date.now() - quietSince > 65_000;
          const roll = Math.random();
          if (tired && roll < 0.5) return "sleep";
          if (roll < 0.24) return "look";
          if (roll < 0.44) return "read";
          if (roll < 0.62) return "stretch";
          return "idle";
        });
        release.current = window.setTimeout(() => {
          setMood("idle");
          quietSince = Date.now();
          schedule();
        }, 4200 + Math.random() * 3200);
      }, wait);
    };
    schedule();
    return () => {
      alive = false;
      window.clearTimeout(timer.current);
      window.clearTimeout(release.current);
    };
  }, [reduced]);

  // Reading progress, finished books and shared moments arrive from the app.
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ moment: ShelfMoment; readerId?: string }>).detail;
      if (!detail) return;
      const forMe = !detail.readerId || detail.readerId === character.readerId;
      if (!forMe) return;
      if (detail.moment === "page") hold("page", 2600);
      else if (detail.moment === "celebrate") hold("celebrate", 3200);
      else if (detail.moment === "together") hold("celebrate", 4200);
      else if (detail.moment === "flowers") hold(character.key === "whiskeyy" ? "flowers" : "look", 6000);
      else if (detail.moment === "hands") hold("hands", 9000);
      else if (detail.moment === "wave") hold("wave", 1500);
    };
    window.addEventListener(shelfMomentEvent, handler);
    return () => window.removeEventListener(shelfMomentEvent, handler);
  });

  const wake = () => {
    if (mood === "sleep") hold("stretch", 1800);
  };

  const track = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left) / Math.max(box.width, 1) - 0.5;
    setLook({ x: Math.max(-1, Math.min(1, x * 2.2)), y: 0.2 });
    if (mood === "sleep") wake();
    else if (mood === "idle") setMood("look");
  };
  const leave = () => {
    setLook({ x: 0, y: 0 });
    setMood((current) => (current === "look" ? "idle" : current));
  };

  const read = mood === "read" || mood === "page";
  const flowers = mood === "flowers";
  const hands = mood === "hands";
  const waving = mood === "wave";
  const celebrating = mood === "celebrate";
  const asleep = mood === "sleep";
  const stretching = mood === "stretch";
  const mirror = character.key === "matildaa" ? 1 : -1;
  const skin = SKIN[character.key];
  const hair = HAIR[character.key];
  const cloth = character.key === "matildaa" ? "#a75f3d" : "#5c6b4f";
  const trim = character.key === "matildaa" ? "#f1e4cb" : "#7d8b69";
  const trousers = character.key === "matildaa" ? "#6b5a48" : "#8a6a45";

  return (
    <button
      type="button"
      className="shelf-figurine"
      data-character={character.key}
      data-mood={mood}
      style={{ width: size / 1.25, height: size, ["--sf-look" as string]: look.x }}
      aria-label={`${name} figurine. Click to say hello.`}
      onPointerMove={track}
      onPointerLeave={leave}
      onClick={(event) => {
        event.stopPropagation();
        hold("wave", 1500);
      }}
    >
      <svg viewBox="0 0 120 150" aria-hidden focusable="false">
        <defs>
          <linearGradient id={`fig-${character.key}`} x1="0.2" y1="0" x2="0.9" y2="1">
            <stop offset="0" stopColor={lighten(cloth, 0.22)} />
            <stop offset="1" stopColor={shade(cloth, 0.4)} />
          </linearGradient>
          <radialGradient id={`face-${character.key}`} cx="0.36" cy="0.3" r="0.85">
            <stop offset="0" stopColor={lighten(skin, 0.16)} />
            <stop offset="1" stopColor={skin} />
          </radialGradient>
        </defs>

        {/* legs hanging over the wooden ledge */}
        <g className="sf-legs">
          <g className="sf-leg sf-leg-far">
            <rect x="52" y="96" width="14" height="40" rx="6.4" fill={shade(trousers, 0.28)} />
            <rect x="52" y="120" width="14" height="11" rx="3" fill="#efe7d8" />
            <path d="M50 134h19c2 0 3 1.4 3 3.2 0 1.8-1.4 3-3.2 3H55c-3.4 0-5-1.6-5-6.2z" fill="#3a3129" />
          </g>
          <g className="sf-leg sf-leg-near">
            <rect x="58" y="96" width="15" height="42" rx="6.8" fill={trousers} />
            <rect x="58" y="121" width="15" height="12" rx="3" fill="#f3ecdd" />
            <path d="M56 135h20c2.2 0 3.4 1.6 3.4 3.4 0 1.8-1.4 3.2-3.4 3.2H61.5c-3.6 0-5.5-1.8-5.5-6.6z" fill="#2f2924" />
            <path d="M58 96h15v9H58z" fill="#000000" opacity="0.14" />
          </g>
        </g>

        {/* skirt or sweater hem sitting on the ledge */}
        <path d={character.key === "matildaa"
          ? "M36 88h52l5 12c-8 4-50 4-62 0z"
          : "M38 92h48l3 8H35z"}
          fill={character.key === "matildaa" ? lighten(cloth, 0.08) : shade(cloth, 0.26)} />
        <path d="M41 100h41" stroke="#000000" strokeOpacity="0.2" strokeWidth="1.6" />

        <g className="sf-torso">
          {/* body */}
          <path d="M43 58c0-4 3-7 7-7h20c4 0 7 3 7 7v33c0 3-2 5-5 5H48c-3 0-5-2-5-5z" fill={`url(#fig-${character.key})`} />
          <path d="M45 60c2-2 5-3 8-3h3v38h-6c-3 0-5-2-5-5z" fill="#ffffff" opacity="0.08" />
          {character.key === "matildaa" ? (
            <>
              <path d="M50 51h20l-3 12c-4 3-10 3-14 0z" fill="#f2e6cf" />
              <path d="M52 52l8 8 8-8" fill="none" stroke="#cbb79a" strokeWidth="1.2" />
              <circle cx="60" cy="72" r="1.5" fill="#e8d9bd" />
              <circle cx="60" cy="82" r="1.5" fill="#e8d9bd" />
              <path d="M52 55c6 5 10 5 16 0" stroke="#a75f3d" strokeOpacity="0.4" strokeWidth="1" fill="none" />
            </>
          ) : (
            <>
              <path d="M52 51h16c2 3 2 5 0 7H52c-2-2-2-4 0-7z" fill={shade(cloth, 0.18)} />
              <g stroke={shade(cloth, 0.34)} strokeWidth="1" opacity="0.7">
                <path d="M46 70h28M46 78h28M46 86h28" />
              </g>
              <path d="M53 56c4 4 10 4 14 0" stroke="#f0e5cf" strokeOpacity="0.4" strokeWidth="1" fill="none" />
            </>
          )}

          {/* arms */}
          <g className="sf-arm sf-arm-far">
            <rect x="38" y="60" width="8" height="27" rx="4" fill={shade(cloth, 0.3)} />
            <circle cx="42" cy="88" r="4.6" fill={shade(skin, 0.12)} />
          </g>
          <g className={`sf-arm sf-arm-near${waving ? " is-waving" : ""}`}>
            <rect x="70" y={waving ? 40 : 60} width="8.6" height={waving ? 34 : 27} rx="4.3" fill={`url(#fig-${character.key})`} />
            <circle cx={waving ? 74.4 : 74} cy={waving ? 38 : 88} r="4.8" fill={skin} />
            {waving && <path d="M70 34c3-2 7-2 9 0" stroke={skin} strokeWidth="3" strokeLinecap="round" fill="none" />}
          </g>

          {/* head */}
          <g className="sf-head" style={{ transformOrigin: "60px 40px" }}>
            <path d={character.key === "matildaa"
              ? "M38 36c0-13 10-21 22-21s22 8 22 21c0 4-1 6-2 8-3-9-9-12-20-12s-18 4-21 12c-1-3-1-5-1-8z"
              : "M39 34c0-12 9-19 21-19s21 7 21 19c0 3 0 5-1 7-2-4-4-6-8-8-3 3-9 5-16 4-4 3-8 4-13 3-2 2-3 4-3 6-1-3-1-8-1-12z"}
              fill={hair} />
            <circle cx="60" cy="42" r="20" fill={`url(#face-${character.key})`} />
            <path d="M41 38c1-10 8-17 19-17s19 7 19 17c0 3-1 5-2 7-4-7-9-10-17-10s-14 3-18 10c-1-2-1-4-1-7z" fill={hair} />
            {character.key === "matildaa" ? (
              <>
                <path d="M39 40c-2 10 1 17 4 20-5-3-7-9-7-15 0-3 1-5 3-5z" fill={hair} />
                <path d="M81 40c2 10-1 17-4 20 5-3 7-9 7-15 0-3-1-5-3-5z" fill={hair} />
                <circle cx="82" cy="30" r="6" fill={hair} />
              </>
            ) : (
              <path d="M78 30c5 2 6 8 4 12-1-5-3-8-7-9z" fill={shade(hair, 0.2)} />
            )}

            {/* eyes, blink on a slow clock */}
            <g className="sf-eyes" style={{ transform: asleep ? "scaleY(.12)" : undefined }}>
              <ellipse cx="52.5" cy="43" rx="2.5" ry="3" fill="#2b2118" />
              <ellipse cx="67.5" cy="43" rx="2.5" ry="3" fill="#2b2118" />
              <circle cx="53.3" cy="42" r="0.9" fill="#ffffff" opacity="0.85" />
              <circle cx="68.3" cy="42" r="0.9" fill="#ffffff" opacity="0.85" />
            </g>
            <g stroke="#3a2a1e" strokeWidth="1.3" strokeLinecap="round" fill="none">
              <path d="M49.5 36.5c2-1.2 4.4-1.2 6 0M64.5 36.5c1.8-1.2 4.2-1.2 6 0" opacity="0.75" />
            </g>
            <circle cx="46" cy="49" r="3.4" fill="#c97c66" opacity="0.28" />
            <circle cx="74" cy="49" r="3.4" fill="#c97c66" opacity="0.28" />
            <path d={asleep || celebrating ? "M57 52c2 1.8 5 1.8 7 0" : "M57 51.5c2 1.2 4.6 1.2 6.6 0"} stroke="#8a5344" strokeWidth="1.4" fill="none" strokeLinecap="round" />
            <path d="M60 45.5v3.5" stroke="#c99a83" strokeWidth="1.1" strokeLinecap="round" opacity="0.7" />

            {character.key === "whiskeyy" && (
              <g fill="none" stroke="#c8a56a" strokeWidth="1.1">
                <circle cx="52.5" cy="43" r="6.4" />
                <circle cx="67.5" cy="43" r="6.4" />
                <path d="M58.9 43h2.2M46 42l-4-1M74 42l4-1" />
              </g>
            )}
            {character.key === "matildaa" && (
              <g fill="#c8a56a">
                <circle cx="83" cy="28" r="2" />
              </g>
            )}
          </g>
        </g>

        {/* held props */}
        {read && (
          <g className="sf-prop sf-prop-book">
            <path d="M44 84 60 80l16 4-16 5z" fill="#f6ecd8" />
            <path d="M44 84l16 4v5l-16-4z" fill="#e6d7bc" />
            <path d="M76 84l-16 4v5l16-4z" fill="#efe1c6" />
            <g className="sf-page-turn" style={{ transformOrigin: "60px 84px" }}>
              <path d="M60 84 74 87v4l-14-2z" fill="#fffdf5" />
            </g>
            <path d="M44 84c4-1 11-3 16-4M76 84c-4-1-11-3-16-4" stroke="#c3ad8c" strokeWidth="1" fill="none" />
          </g>
        )}
        {flowers && character.key === "whiskeyy" && (
          <g className="sf-prop sf-prop-flowers">
            <path d="M74 62v-16" stroke="#5d7a51" strokeWidth="2" strokeLinecap="round" />
            <g fill="#c9695a">
              <circle cx="74" cy="42" r="4.6" />
              <circle cx="67" cy="47" r="3.6" />
              <circle cx="81" cy="47" r="3.6" />
            </g>
            <g fill="#e8b3a4">
              <circle cx="74" cy="42" r="1.8" />
              <circle cx="67" cy="47" r="1.4" />
              <circle cx="81" cy="47" r="1.4" />
            </g>
            <ellipse cx="69" cy="53" rx="4" ry="2" fill="#6b8a5c" transform="rotate(-30 69 53)" />
            <ellipse cx="80" cy="53" rx="4" ry="2" fill="#5d7a51" transform="rotate(30 80 53)" />
          </g>
        )}
        {hands && (
          <g className="sf-prop sf-prop-hand">
            <circle cx={character.key === "matildaa" ? 34 : 86} cy="86" r="5" fill={skin} />
          </g>
        )}
        {celebrating && (
          <g className="sf-prop sf-prop-spark">
            <g stroke="#f0cf8e" strokeWidth="1.6" strokeLinecap="round">
              <path d="M22 46l-4-4M96 40l4-4M26 70l-5 2M96 68l5 2M34 22l-3-5M88 20l3-5" />
            </g>
            <circle cx="26" cy="34" r="2.2" fill="#f0cf8e" />
            <circle cx="94" cy="56" r="1.8" fill="#e8b3a4" />
          </g>
        )}
        {asleep && (
          <g className="sf-prop sf-prop-zzz" fill="#e6d6bb" fontFamily="Georgia, serif">
            <text x="84" y="30" fontSize="12" opacity="0.9">z</text>
            <text x="92" y="20" fontSize="8" opacity="0.7">z</text>
          </g>
        )}
        {stretching && (
          <g className="sf-prop sf-prop-stretch">
            <path d="M70 54c4-8 8-10 12-13" stroke={cloth} strokeWidth="4" fill="none" strokeLinecap="round" />
            <circle cx="84" cy="40" r="4.4" fill={skin} />
          </g>
        )}
      </svg>
    </button>
  );
}

function shade(hex: string, amount: number) {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255].map((channel) => {
    const next = amount > 0 ? channel * (1 - amount) : channel + (255 - channel) * -amount;
    return Math.max(0, Math.min(255, Math.round(next)));
  });
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

function lighten(hex: string, amount: number) {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255].map((channel) => Math.min(255, Math.round(channel + (255 - channel) * amount)));
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}
