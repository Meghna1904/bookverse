import { Component, lazy, Suspense, useEffect, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { api } from "@/lib/data-api";
import { useQueryState } from "@/lib/data-hooks";
import { BookBack } from "./BookTransitionBack";
import { loadBookDetail, useBookTransition } from "./BookTransitionProvider";

const BookJournal = lazy(() => loadBookDetail().then((module) => ({ default: module.BookJournal })));

class JournalLoadBoundary extends Component<{ children: ReactNode; onError: () => void; back?: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="paper-panel book-transition-error" role="alert">
      <p>The reading journal couldn’t load.</p>
      <button type="button" className="journal-back" onClick={() => window.location.reload()}>Reload book</button>
      <BookBack onBack={this.props.back} />
    </div>;
  }
}

export function BookRoutes({ bookId }: { bookId: string }) {
  const { visit } = useBookTransition();
  return visit?.id === bookId ? <BookScreen key={bookId} bookId={bookId} /> : null;
}

function BookScreen({ bookId }: { bookId: string }) {
  const navigate = useNavigate();
  const { visit, opening, landing, coverRef, bookUnavailable, retryOpening } = useBookTransition();
  const { data, error, refresh } = useQueryState(api.books.bookDetail, { bookId }, visit?.preload);
  const back = visit?.source ? () => navigate(-1) : undefined;
  useEffect(() => {
    if (error || data === null) bookUnavailable();
  }, [bookUnavailable, data, error]);

  if (error) return <div className="paper-panel book-transition-error" role="alert">
    <p>The book couldn’t be opened.</p>
    <button type="button" className="journal-back" onClick={() => { retryOpening(); refresh(); }}>Try again</button>
    <BookBack onBack={back} />
  </div>;

  if (data === null) return <div className="paper-panel book-transition-error">
    <h1 className="font-display text-2xl">This book is unavailable.</h1>
    <BookBack onBack={back} />
  </div>;
  if (data === undefined) return opening ? null : <Link to="/shelf" className="journal-back">Our Shelf</Link>;

  return <JournalLoadBoundary onError={bookUnavailable} back={back}>
    <div inert={opening || undefined} className={opening ? landing ? "book-transition-arriving" : "book-transition-mask" : undefined}>
      <Suspense fallback={null}>
        <BookJournal data={data} preferredReader={visit?.source?.shelf?.readerId} coverRef={coverRef} onBack={back} />
      </Suspense>
    </div>
  </JournalLoadBoundary>;
}
