import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toMapBook } from "@/lib/book-map";
import { resolveCatalogueBook } from "@/lib/book-map-catalogue";
import { formatDate } from "@/lib/bookverse";
import { BookMapLink } from "./BookMapLink";
import { Stars } from "./primitives";
import { EditionVolume } from "./EditionVolume";
import type { ShelfSelection } from "./ShelfDisplay";

export function ShelfPreview({ selected, neighbours, onOpen, onMove }: {
  selected: ShelfSelection;
  neighbours: string[];
  onOpen: () => void;
  onMove: (target: string, after: boolean) => void;
}) {
  const { entry, reader, origin } = selected;
  const [community, setCommunity] = useState<{ rating: number; count: number }>();
  const record = entry.records.find((item) => item.readerId === reader.userId);
  const before = neighbours[neighbours.indexOf(origin.bookId) - 1];
  const after = neighbours[neighbours.indexOf(origin.bookId) + 1];

  useEffect(() => {
    if (!entry.book.isbn && !entry.book.externalRef) return;
    let active = true;
    void resolveCatalogueBook(toMapBook(entry.book)).then((book) => {
      if (active && book.workId && book.rating && book.ratingCount) setCommunity({ rating: book.rating, count: book.ratingCount });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [entry.book]);

  return (
    <DialogContent className="shelf-preview bg-card sm:max-w-md">
      <DialogHeader>
        <DialogTitle className="font-display text-3xl leading-tight">{entry.book.title}</DialogTitle>
        <DialogDescription>{entry.book.author}</DialogDescription>
      </DialogHeader>
      <div className="shelf-preview-edition">
        <EditionVolume book={{ ...origin, spineColor: origin.spineColor ?? origin.spineTint }} coverRef={null} />
        <div className="shelf-preview-facts">
          <strong>{reader.displayName}’s copy</strong>
          <p>{record?.completionDate ? `Finished ${formatDate(record.completionDate)}` : "Completed"}</p>
          {origin.pageCount ? <p>{origin.pageCount} pages</p> : null}
          {record?.rating ? <div className="shelf-preview-rating"><Stars value={record.rating} size={13} /><span>{record.rating}/5</span></div> : null}
          {community && <p>{community.rating.toFixed(1)}/5 · {community.count.toLocaleString()} Open Library ratings</p>}
        </div>
      </div>
      <div className="shelf-preview-actions">
        <Button type="button" onClick={onOpen} className="bg-forest text-primary-foreground hover:bg-forest/90"><BookOpen size={15} /> Open book</Button>
        <BookMapLink book={toMapBook(entry.book)} />
      </div>
      {neighbours.length > 1 && <div className="shelf-toolbar-group shelf-preview-reorder" role="group" aria-label="Move book within shelf">
        <button type="button" disabled={!before} onClick={() => before && onMove(before, false)}><ArrowLeft size={14} /> Move earlier</button>
        <button type="button" disabled={!after} onClick={() => after && onMove(after, true)}>Move later <ArrowRight size={14} /></button>
      </div>}
    </DialogContent>
  );
}
