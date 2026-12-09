import type { Transition } from "framer-motion";

export const easeOut = [0.22, 1, 0.36, 1] as const;
export const fast = { duration: 0.17, ease: easeOut } satisfies Transition;
export const reveal = { duration: 0.32, ease: easeOut } satisfies Transition;
export const stagger = 0.055;
export const spring = { type: "spring", stiffness: 410, damping: 35, mass: 0.8 } satisfies Transition;
export const luxe = { type: "spring", stiffness: 170, damping: 26, mass: 1.1 } satisfies Transition;
export const bookSpring = { type: "spring", stiffness: 270, damping: 30, mass: 0.9 } satisfies Transition;
export const rouletteSpinMotion = { duration: 4.4, ease: [0.48, 0.03, 0.24, 1] } as const satisfies Transition;
