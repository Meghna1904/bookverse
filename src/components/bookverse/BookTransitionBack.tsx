import { ArrowLeft } from "lucide-react";
import { Link } from "react-router";

export function BookBack({ onBack }: { onBack?: () => void }) {
  return onBack ? (
    <button type="button" className="journal-back" onClick={onBack}><ArrowLeft aria-hidden size={16} /> Back</button>
  ) : (
    <Link to="/shelf" className="journal-back"><ArrowLeft aria-hidden size={16} /> Our Shelf</Link>
  );
}
