export type ShelfMoment = "page" | "celebrate" | "together" | "flowers" | "hands" | "wave";

export type ShelfCharacter = {
  key: "matildaa" | "whiskeyy";
  readerId: string;
  name: string;
};

export const shelfMomentEvent = "bookverse-shelf-moment";

/**
 * Sends a small pantomime to the shelf figurines. Without a readerId both
 * shelves answer, which is how shared moments are played.
 */
export function playShelfMoment(moment: ShelfMoment, readerId?: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(shelfMomentEvent, { detail: { moment, readerId, at: Date.now() } }));
}
