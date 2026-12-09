import { Network } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { mapPath, type MapBook } from "@/lib/book-map";
import { cn } from "@/lib/utils";

export type MapOrigin = { left: number; top: number; width: number; height: number };
export type BookMapState = { book?: MapBook; trail?: MapBook[]; nearby?: MapBook[]; origin?: MapOrigin };

export function BookMapLink({ book, compact, className }: { book: MapBook; compact?: boolean; className?: string }) {
  const navigate = useNavigate();
  const target = mapPath(book);
  return (
    <Link to={target} state={{ book }} className={cn("book-map-link", compact && "book-map-link-compact", className)}
      aria-label={`Explore ${book.title} in Book Map`} title="Explore Book Map"
      onClick={(event) => {
        event.stopPropagation();
        if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
        const container = event.currentTarget.closest("[data-map-source], article, .book-journal");
        const rect = container?.querySelector(".cover-shell, .spine")?.getBoundingClientRect();
        if (!rect?.width) return;
        event.preventDefault();
        const { left, top, width, height } = rect;
        navigate(target, { state: { book, origin: { left, top, width, height } } satisfies BookMapState });
      }}>
      <Network aria-hidden size={15} />{!compact && "Explore Book Map"}
    </Link>
  );
}
