import { useId } from "react";
import type { DecorKind } from "@/lib/shelf-decor";

/**
 * Miniature shelf objects. One perspective: seen slightly from above the front
 * ledge, lit from the upper left. Each art fills its box edge to edge so the
 * wrapper's aspect ratio sets the true proportion.
 */
export function DecorArt({ kind, tone, on }: { kind: DecorKind; tone: string; on?: boolean }) {
  const raw = useId();
  const p = `sd${raw.replace(/[^a-zA-Z0-9]/g, "")}`;
  const dark = shade(tone, -0.34);
  const light = shade(tone, 0.22);
  const glow = `url(#${p}glow)`;
  const warm = "#ffd9a0";

  return (
    <svg viewBox="0 0 100 100" className="sd-art" aria-hidden focusable="false">
      <defs>
        <linearGradient id={`${p}glow`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={warm} stopOpacity="0.55" />
          <stop offset="1" stopColor={warm} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${p}tone`} x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor={light} />
          <stop offset="0.55" stopColor={tone} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
        <linearGradient id={`${p}glass`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="0.45" stopColor="#ffffff" stopOpacity="0.08" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.3" />
        </linearGradient>
        <linearGradient id={`${p}paper`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="1" stopColor="#e8d8b8" />
        </linearGradient>
      </defs>

      {kind === "pot" && (
        <g>
          <path d="M30 56h40l-4 34c-.3 2.6-2.6 4.6-5.2 4.6H39.2c-2.6 0-4.9-2-5.2-4.6z" fill={`url(#${p}tone)`} />
          <path d="M30 56h40l-1 7H31z" fill={light} opacity="0.55" />
          <path d="M66 58v32c0 2.4-1.3 4.4-3 4.6l1.6-37z" fill="#2a120a" opacity="0.28" />
          <ellipse cx="50" cy="56" rx="20" ry="4.6" fill="#2d1a10" />
          <ellipse cx="50" cy="55" rx="17" ry="3.4" fill="#4a2f1d" />
          <g stroke="#4f6b46" strokeWidth="2.1" strokeLinecap="round" fill="none">
            <path d="M50 54c-1-11-8-16-16-19" />
            <path d="M51 54c2-12 9-18 17-20" />
            <path d="M50 54c-4-8-4-14-2-20" />
          </g>
          <ellipse cx="33" cy="34" rx="9" ry="5.4" fill="#5d7a51" transform="rotate(-24 33 34)" />
          <ellipse cx="67" cy="32" rx="9.5" ry="5.6" fill="#6b8a5c" transform="rotate(22 67 32)" />
          <ellipse cx="46" cy="31" rx="7" ry="4.4" fill="#527048" transform="rotate(-8 46 31)" />
          <circle cx="38" cy="27" r="4" fill="#c96a52" />
          <circle cx="37" cy="26" r="1.3" fill="#e9a289" />
          <circle cx="62" cy="24" r="3.4" fill="#d8896f" />
          <circle cx="61" cy="23" r="1.1" fill="#f0b8a2" />
        </g>
      )}

      {kind === "vase" && (
        <g>
          <path d="M41 32c0 7-9 12-9 26 0 16 6 24 6 30 0 3 2 5 5 5h14c3 0 5-2 5-5 0-6 6-14 6-30 0-14-9-19-9-26z" fill={`url(#${p}glass)`} stroke="#ffffff" strokeOpacity="0.6" strokeWidth="1" />
          <path d="M41 32c0 7-9 12-9 26 0 16 6 24 6 30 0 3 2 5 5 5h14c3 0 5-2 5-5 0-6 6-14 6-30 0-14-9-19-9-26z" fill={tone} opacity="0.3" />
          <path d="M38 74c0 7 3 11 3 15h18c0-4 3-8 3-15z" fill="#cfe0dc" opacity="0.42" />
          <g stroke="#6f7f5a" strokeWidth="1.5" fill="none" strokeLinecap="round">
            <path d="M50 40c-2-14-8-18-14-21" />
            <path d="M51 40c1-15 6-21 12-25" />
            <path d="M50 42c-6-9-13-11-19-11" />
          </g>
          <g fill="#f4ecdc">
            <circle cx="35" cy="17" r="4.2" />
            <circle cx="64" cy="13" r="4.6" />
            <circle cx="30" cy="30" r="3.4" />
          </g>
          <g fill="#d9c18a">
            <circle cx="35" cy="17" r="1.4" />
            <circle cx="64" cy="13" r="1.5" />
            <circle cx="30" cy="30" r="1.2" />
          </g>
        </g>
      )}

      {kind === "candle" && (
        <g>
          {on && (
            <g>
              <ellipse cx="50" cy="30" rx="34" ry="30" fill={glow} opacity="0.75" />
              <ellipse cx="50" cy="41" rx="15" ry="9" fill={warm} opacity="0.35" />
            </g>
          )}
          <path d="M34 40h32c3 0 5 2 5 5v45c0 3-2 5-5 5H34c-3 0-5-2-5-5V45c0-3 2-5 5-5z" fill={tone} opacity="0.75" />
          <path d="M29 45h42v7H29z" fill="#ffffff" opacity="0.14" />
          <ellipse cx="50" cy="41" rx="16" ry="4.2" fill="#f2e3c6" />
          <ellipse cx="50" cy="41" rx="12" ry="3" fill="#e6cfab" />
          <path d="M50 41v-6" stroke="#4a3626" strokeWidth="1.6" strokeLinecap="round" />
          {on ? (
            <g className="sd-flame">
              <path d="M50 34c-4-4-3-9 0-13 3 4 4 9 0 13z" fill="#ffca6b" />
              <path d="M50 33c-2-3-1.6-6 .2-9 1.8 3 1.8 6-.2 9z" fill="#fff4c9" />
            </g>
          ) : null}
          <path d="M33 55h6v34h-6z" fill="#ffffff" opacity="0.18" />
          <path d="M34 88h32v6c0 3-2 5-5 5H39c-3 0-5-2-5-5z" fill="#000000" opacity="0.12" />
        </g>
      )}

      {kind === "lamp" && (
        <g>
          {on && <ellipse cx="40" cy="66" rx="42" ry="32" fill={glow} opacity="0.65" />}
          <ellipse cx="50" cy="91" rx="19" ry="4.6" fill={`url(#${p}tone)`} />
          <path d="M50 88V56c0-12 8-17 16-17" stroke={tone} strokeWidth="3.4" fill="none" strokeLinecap="round" />
          <path d="M50 88V56c0-12 8-17 16-17" stroke="#ffffff" strokeOpacity="0.25" strokeWidth="1" fill="none" />
          <path d="M55 38h23l-4 15H59z" fill={dark} />
          <path d="M55 38h23l-4 15H59z" fill={`url(#${p}tone)`} opacity="0.8" />
          <path d="M59 53h15" stroke={on ? "#ffe7b8" : "#2b2318"} strokeWidth="2.4" strokeLinecap="round" />
          {on && <path d="M50 55h33l-8 22H58z" fill={`url(#${p}glow)`} opacity="0.85" />}
        </g>
      )}

      {kind === "photo" && (
        <g>
          <rect x="24" y="8" width="52" height="82" rx="3" fill={`url(#${p}tone)`} />
          <rect x="29" y="13" width="42" height="72" rx="1.5" fill="#2b241c" />
          <rect x="31" y="15" width="38" height="68" fill="#efe3cd" />
          <rect x="34" y="19" width="32" height="46" fill="#c9a97f" />
          <path d="M34 65h32v13H34z" fill="#8f6f4f" />
          <circle cx="58" cy="30" r="5" fill="#f6e6c6" opacity="0.55" />
          <rect x="34" y="19" width="32" height="46" fill="#000000" opacity="0.06" />
          <g fill="#4c3a2c">
            <circle cx="44" cy="47" r="4.6" />
            <path d="M39 66c0-4.2 2.2-7 5-7s5 2.8 5 7z" />
            <circle cx="57" cy="49" r="4.2" />
            <path d="M52.5 66c0-3.8 2-6.4 4.5-6.4s4.5 2.6 4.5 6.4z" />
          </g>
          <path d="M50 40c1.4-1.8 4.4-.6 4.4 1.6 0 2.2-2.8 3.6-4.4 5.4-1.6-1.8-4.4-3.2-4.4-5.4 0-2.2 3-3.4 4.4-1.6z" fill="#b06a52" opacity="0.85" />
        </g>
      )}

      {kind === "mug" && (
        <g>
          <path d="M32 42h34v30c0 8-5 14-13 14H45c-8 0-13-6-13-14z" fill={`url(#${p}tone)`} />
          <path d="M32 42h34v6H32z" fill="#ffffff" opacity="0.2" />
          <ellipse cx="49" cy="42" rx="17" ry="4.4" fill="#3a2a1e" />
          <ellipse cx="49" cy="42" rx="14" ry="3.2" fill="#6b4a2e" />
          <path d="M66 49c8-2 10 4 9 9-1 6-5 9-10 8" stroke={tone} strokeWidth="4.4" fill="none" strokeLinecap="round" />
          <path d="M36 50v20" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M45 33c2-3-1-5 0-8M54 33c2-3-1-5 0-8" stroke="#f4e8d4" strokeOpacity="0.5" strokeWidth="1.6" fill="none" strokeLinecap="round" className="sd-steam" />
        </g>
      )}

      {kind === "minibook" && (
        <g>
          <path d="M50 66 22 60c-2-.4-3-1.6-3-3V24c0-2 1.6-3 3.4-2.6L50 28z" fill={`url(#${p}paper)`} />
          <path d="M50 66 78 60c2-.4 3-1.6 3-3V24c0-2-1.6-3-3.4-2.6L50 28z" fill="#efe1c6" />
          <path d="M50 28v38" stroke="#b4a180" strokeWidth="1.4" />
          <g stroke="#a9947a" strokeWidth="1" opacity="0.6">
            <path d="M27 30h16M27 37h18M27 44h14M27 51h17" />
            <path d="M57 30h16M55 37h18M57 44h14M55 51h17" />
          </g>
          <path d="M22 60c-2-.4-3-1.6-3-3V24" stroke="#8b7355" strokeWidth="1.6" fill="none" />
          <g className="sd-page" style={{ transformOrigin: "50px 28px" }}>
            <path d="M50 66 68 62V26L50 30z" fill="#fffdf6" />
            <path d="M52 32h10M52 38h12" stroke="#c1b096" strokeWidth=".9" />
          </g>
        </g>
      )}

      {kind === "e30" && (
        <CarArt p={p} tone={tone} boxy />
      )}
      {kind === "nsx" && (
        <CarArt p={p} tone={tone} />
      )}

      {kind === "cat" && (
        <g>
          <ellipse cx="52" cy="74" rx="30" ry="16" fill={`url(#${p}tone)`} />
          <path d="M30 66c0-11 9-19 22-19s22 8 22 19c0 6-4 10-9 10H39c-5 0-9-4-9-10z" fill={tone} />
          <path d="M33 62c2-9 9-15 18-15" stroke={light} strokeWidth="2.4" fill="none" opacity="0.5" />
          <g className="sd-cat-tail" style={{ transformOrigin: "74px 72px" }}>
            <path d="M74 72c10-2 16 4 14 12-1 5-5 8-10 8" stroke={tone} strokeWidth="7" fill="none" strokeLinecap="round" />
            <path d="M74 72c10-2 16 4 14 12" stroke={light} strokeWidth="2" fill="none" opacity="0.4" strokeLinecap="round" />
          </g>
          <ellipse cx="40" cy="60" rx="13" ry="11" fill={tone} />
          <path d="M30 53l-1-9 8 5zM50 53l3-8 3 9z" fill={dark} />
          <path d="M33 55c2 1.6 5 1.6 7 0M42 55c2 1.4 5 1.4 7 0" stroke="#3a2b20" strokeWidth="1.4" strokeLinecap="round" fill="none" className="sd-cat-eyes" />
          <path d="M40 61c-1.6 1-1.6 2.4 0 3" stroke="#7a5a44" strokeWidth="1.2" fill="none" />
          <path d="M27 60h-9M27 62l-9 3M53 60h9M53 62l9 3" stroke="#efe3cf" strokeOpacity="0.45" strokeWidth=".9" />
          <g stroke={dark} strokeOpacity="0.35" strokeWidth="1.2" fill="none">
            <path d="M44 70c6 1 12 1 18 0M44 74c6 1 12 1 18 0" />
          </g>
        </g>
      )}

      {kind === "hourglass" && (
        <g>
          <path d="M34 12h32M34 88h32" stroke={tone} strokeWidth="5" strokeLinecap="round" />
          <path d="M40 12v10c0 12 10 17 10 28 0-11 10-16 10-28V12z" fill={`url(#${p}glass)`} stroke="#ffffff" strokeOpacity="0.5" />
          <path d="M40 88V78c0-12 10-17 10-28 0 11 10 16 10 28v10z" fill={`url(#${p}glass)`} stroke="#ffffff" strokeOpacity="0.5" />
          <path d="M41 19h18c-1 10-9 14-9 21-1-7-8-11-9-21z" fill="#d9b47c" opacity="0.9" />
          <path d="M42 80h16c-1-8-7-11-8-16-1 5-7 8-8 16z" fill="#d9b47c" opacity="0.8" />
          <path d="M50 40v22" stroke="#c69a5f" strokeWidth="1.4" />
        </g>
      )}

      {kind === "globe" && (
        <g>
          <path d="M38 88h24l-3 6H41z" fill={tone} />
          <path d="M50 88V74" stroke={tone} strokeWidth="3.4" />
          <circle cx="50" cy="44" r="28" fill="#7d9cb3" />
          <circle cx="50" cy="44" r="28" fill={`url(#${p}tone)`} opacity="0.22" />
          <g fill="#93a77c">
            <path d="M36 26c6-4 13-1 13 5 0 5-5 7-9 5-4-2-7-7-4-10z" />
            <path d="M58 32c5-1 9 3 8 8-1 6-6 8-9 5-3-4-4-12 1-13z" />
            <path d="M44 52c6-2 11 2 9 8-1 5-7 9-11 5-3-4-3-11 2-13z" />
            <path d="M64 58c4 0 6 4 4 8-2 3-6 3-7 0-1-3 0-7 3-8z" />
          </g>
          <ellipse cx="38" cy="32" rx="8" ry="11" fill="#ffffff" opacity="0.2" transform="rotate(-24 38 32)" />
          <path d="M50 16a28 28 0 0 1 0 56" stroke={tone} strokeWidth="2.4" fill="none" opacity="0.9" />
          <path d="M23 44h54" stroke={tone} strokeWidth="2" opacity="0.65" />
          <path d="M50 16v56" stroke={tone} strokeWidth="1.2" opacity="0.4" />
        </g>
      )}

      {kind === "turntable" && (
        <g>
          <rect x="10" y="46" width="80" height="42" rx="5" fill={`url(#${p}tone)`} />
          <rect x="10" y="46" width="80" height="7" rx="3.5" fill={light} opacity="0.45" />
          <circle cx="44" cy="68" r="20" fill="#241f1a" />
          <circle cx="44" cy="68" r="14" fill="#332c25" stroke="#4a4038" strokeWidth=".8" />
          <circle cx="44" cy="68" r="4" fill="#c8a56a" />
          <circle cx="44" cy="68" r="1.2" fill="#3a2e22" />
          <g className="sd-platter" style={{ transformOrigin: "44px 68px" }}>
            <path d="M44 54v7M44 75v7" stroke="#6d6055" strokeWidth="1" />
            <circle cx="59" cy="68" r="1.6" fill="#8d7d6d" />
          </g>
          <path d="M76 50c-8 0-12 6-11 14" stroke="#cbd0d4" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <circle cx="76" cy="50" r="3.4" fill="#aeb5ba" />
          <rect x="14" y="80" width="12" height="3" rx="1.5" fill="#c8a56a" opacity="0.8" />
        </g>
      )}

      {kind === "figurines" && (
        <g>
          <ellipse cx="50" cy="88" rx="30" ry="6" fill="#2a1a10" opacity="0.35" />
          <rect x="22" y="80" width="56" height="9" rx="3" fill={tone} />
          <g fill={tone}>
            <circle cx="35" cy="44" r="8" />
            <path d="M28 78c0-11 3-17 7-17s7 6 7 17z" />
          </g>
          <g fill={shade(tone, 0.28)}>
            <circle cx="51" cy="36" r="9" />
            <path d="M43 78c0-14 3-21 8-21s8 7 8 21z" />
          </g>
          <g fill={shade(tone, -0.22)}>
            <circle cx="68" cy="48" r="7.4" />
            <path d="M61.5 78c0-10 3-15 6.5-15s6.5 5 6.5 15z" />
          </g>
          <circle cx="35" cy="43" r="1" fill="#2b1d14" />
          <circle cx="51" cy="35" r="1.1" fill="#2b1d14" />
          <circle cx="68" cy="47" r="1" fill="#2b1d14" />
        </g>
      )}

      {kind === "bookends" && (
        <g>
          <path d="M24 38h8v50h-8z" fill={`url(#${p}tone)`} />
          <path d="M24 84h30v6H24z" fill={dark} />
          <path d="M32 38c8 4 8 12 6 18-2 5-6 8-6 12h6V38z" fill={light} opacity="0.35" />
          <path d="M68 38h8v50h-8z" fill={`url(#${p}tone)`} />
          <path d="M68 84h30v6H68z" fill={dark} />
          <path d="M76 38c-8 4-8 12-6 18 2 5 6 8 6 12h-6V38z" fill={light} opacity="0.3" />
          <circle cx="28" cy="46" r="2" fill={light} opacity="0.7" />
          <circle cx="72" cy="46" r="2" fill={light} opacity="0.7" />
        </g>
      )}

      {kind === "pressed" && (
        <g>
          <rect x="20" y="14" width="60" height="76" rx="3" fill="#e9dcc0" opacity="0.9" />
          <rect x="24" y="18" width="52" height="68" fill="#f7eed7" />
          <g stroke="#7b8a64" strokeWidth="1.4" fill="none" strokeLinecap="round">
            <path d="M50 80c-2-22-6-34-14-44" />
            <path d="M50 80c2-24 8-32 16-40" />
            <path d="M50 80c4-18 2-30-4-42" />
          </g>
          <g fill="#c9a06a" opacity="0.9">
            <ellipse cx="36" cy="34" rx="7" ry="4" transform="rotate(-40 36 34)" />
            <ellipse cx="64" cy="38" rx="7" ry="4" transform="rotate(36 64 38)" />
            <ellipse cx="44" cy="46" rx="6" ry="3.4" transform="rotate(-18 44 46)" />
            <ellipse cx="56" cy="56" rx="6" ry="3.4" transform="rotate(22 56 56)" />
          </g>
          <g fill="#c98d86" opacity="0.85">
            <circle cx="35" cy="26" r="4" />
            <circle cx="66" cy="30" r="4.4" />
          </g>
          <rect x="20" y="14" width="60" height="76" rx="3" fill="#ffffff" opacity="0.12" />
          <path d="M20 14h60" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="1.6" />
        </g>
      )}

      {kind === "letters" && (
        <g>
          <g transform="rotate(-6 50 70)">
            <rect x="18" y="56" width="58" height="34" rx="2" fill={`url(#${p}paper)`} />
            <path d="M18 58l29 18 29-18" stroke="#b9a684" strokeWidth="1.4" fill="none" />
          </g>
          <g transform="rotate(4 50 66)">
            <rect x="24" y="48" width="54" height="34" rx="2" fill={`url(#${p}paper)`} />
            <path d="M24 50l27 17 27-17" stroke="#b9a684" strokeWidth="1.4" fill="none" />
            <circle cx="50" cy="64" r="3.4" fill="#a75f3d" />
          </g>
          <g transform="rotate(-2 50 62)">
            <rect x="30" y="62" width="42" height="24" rx="1.6" fill="#fffdf4" opacity="0.9" />
            <g stroke="#8a7a63" strokeWidth="1" opacity="0.7">
              <path d="M35 68h32M35 72h28M35 76h20" />
            </g>
          </g>
        </g>
      )}
    </svg>
  );
}

function CarArt({ p, tone, boxy }: { p: string; tone: string; boxy?: boolean }) {
  const light = shade(tone, 0.3);
  const dark = shade(tone, -0.4);
  return (
    <g>
      <path d={boxy
        ? "M8 76v-14l8-3 8-17h38l10 17 16 3v14z"
        : "M6 78c0-5 4-9 9-10l10-11c3-3 7-5 11-5h12l10-6 12 8 9 5c6 2 10 6 10 11v8z"}
        fill={`url(#${p}tone)`} />
      <path d={boxy ? "M26 62l6-15h30l8 15z" : "M28 58l8-10c2-2 4-3 7-3h10l8-5 9 7 8 4z"} fill="#2b3138" opacity="0.85" />
      <path d={boxy ? "M28 63l5-13h26l7 13z" : "M31 57l7-8h8l7-4 8 6 6 6z"} fill="#8fa6b5" opacity="0.35" />
      <path d={boxy ? "M28 47h38" : "M42 45h22"} stroke={light} strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
      <path d={boxy ? "M8 72h84" : "M7 72h85"} stroke={dark} strokeWidth="1.2" opacity="0.5" />
      {boxy && <path d="M8 58h9l4-15h4l-4 15" fill={dark} opacity="0.4" />}
      <g className="sd-car-wheel" style={{ transformOrigin: "30px 78px" }}>
        <circle cx="30" cy="78" r="10" fill="#25211d" />
        <circle cx="30" cy="78" r="4.6" fill="#b9b4ac" />
        <path d="M30 69v4M30 83v4" stroke="#6a635a" strokeWidth="1.2" />
      </g>
      <g className="sd-car-wheel" style={{ transformOrigin: "70px 78px" }}>
        <circle cx="70" cy="78" r="10" fill="#25211d" />
        <circle cx="70" cy="78" r="4.6" fill="#b9b4ac" />
        <path d="M70 69v4M70 83v4" stroke="#6a635a" strokeWidth="1.2" />
      </g>
      <path d={boxy ? "M8 62h84" : "M8 64h84"} stroke="#ffffff" strokeOpacity="0.18" strokeWidth="2" />
      {boxy && <path d="M60 48h10l-2 6H58z" fill="#2b3138" opacity="0.7" />}
      <rect x="78" y="66" width="6" height="3" rx="1.5" fill="#ffe6b0" opacity="0.85" />
    </g>
  );
}

export function shade(hex: string, amount: number) {
  const value = hex.replace("#", "");
  const full = value.length === 3 ? value.split("").map((char) => char + char).join("") : value;
  const number = Number.parseInt(full || "8b6844", 16);
  const channels = [(number >> 16) & 255, (number >> 8) & 255, number & 255].map((channel) => {
    const next = amount < 0 ? channel * (1 + amount) : channel + (255 - channel) * amount;
    return Math.max(0, Math.min(255, Math.round(next)));
  });
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}
