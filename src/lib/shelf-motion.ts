import type { SpineBook } from "./spine-art";
import type { ShelfView } from "./shelf-layout";

export type BookBounds = { left: number; top: number; width: number; height: number };

export type ShelfOrigin = SpineBook & {
  bookId: string;
  readerId: string;
  bounds: BookBounds;
  scrollY: number;
  scrollX: number;
  spineTint?: string;
  presentation?: ShelfView;
};

export const shelfVolumeId = (bookId: string, readerId: string) => `volume-${bookId}-${readerId}`;

export function bookBounds(element: Element): BookBounds {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { left, top, width, height };
}
