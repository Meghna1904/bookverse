import { motion, useReducedMotion } from "framer-motion";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { api } from "@/lib/data-api";
import { errorMessage } from "@/lib/bookverse";
import { useMutation } from "@/lib/data-hooks";
import { spring } from "@/lib/motion";
import { Stars } from "./primitives";

export function JournalRating({ recordId, value = 0, revision, editable }: {
  recordId: string; value?: number | null; revision?: number; editable: boolean;
}) {
  const reduced = useReducedMotion();
  const saveReview = useMutation(api.books.saveReview);
  const [hovered, setHovered] = useState<number>();
  const [saved, setSaved] = useState<{ rating: number; revision?: number }>();
  const [feedback, setFeedback] = useState("");
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState(0);
  const busy = useRef(false);
  const rating = saved && saved.revision === revision ? saved.rating : value ?? 0;

  const updateRating = async (next: number) => {
    if (busy.current || next === rating) return;
    const previous = saved;
    busy.current = true;
    setSaving(true);
    setSaved({ rating: next, revision });
    setFeedback("");
    try {
      await saveReview({ recordId, rating: next || null });
      setFlash((count) => count + 1);
      setFeedback("Rating saved");
    } catch (error) {
      setSaved(previous);
      setFeedback(errorMessage(error));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const atPointer = (event: PointerEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    return Math.max(.5, Math.min(5, Math.ceil((event.clientX - left) / width * 10) / 2));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, number> = { ArrowLeft: -.5, ArrowDown: -.5, ArrowRight: .5, ArrowUp: .5 };
    if (!(event.key in steps) && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? 5 : Math.max(0, Math.min(5, rating + steps[event.key]));
    void updateRating(next);
  };

  return (
    <div className="edition-rating">
      {editable ? (
        <motion.div className="edition-rating-stars" role="slider" tabIndex={0}
          aria-label="My rating" aria-valuemin={0} aria-valuemax={5} aria-valuenow={rating}
          aria-valuetext={rating ? `${rating} out of five stars` : "Unrated"} aria-busy={saving}
          whileTap={reduced ? undefined : { scale: .97 }} transition={spring}
          onPointerMove={(event) => { if (event.pointerType === "mouse") setHovered(atPointer(event)); }}
          onPointerLeave={() => setHovered(undefined)}
          onPointerUp={(event) => { if (event.isPrimary && event.button === 0) void updateRating(atPointer(event)); }}
          onKeyDown={onKeyDown}>
          <Stars value={hovered ?? rating} size={19} />
          {flash > 0 && !reduced && <motion.span key={flash} aria-hidden className="edition-rating-shimmer"
            initial={{ x: "-100%", opacity: 0 }} animate={{ x: "100%", opacity: [0, .7, 0] }} transition={{ duration: .45 }} />}
        </motion.div>
      ) : <Stars value={rating} size={19} />}
      <span className="edition-rating-value">{rating ? `${rating} / 5` : "Unrated"}</span>
      <span className={feedback && feedback !== "Rating saved" ? "edition-rating-error" : "sr-only"} role="status">{feedback}</span>
    </div>
  );
}
