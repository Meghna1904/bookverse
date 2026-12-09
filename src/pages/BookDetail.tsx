import { api, type DbRow, type QueryResultMap } from "@/lib/data-api";
import { BookMapLink } from "@/components/bookverse/BookMapLink";
import { toMapBook } from "@/lib/book-map";
import { ReadingJourney } from "@/components/bookverse/ReadingJourney";
import { JournalDisclosure, JournalTabs } from "@/components/bookverse/JournalMotion";
import { EditionVolume } from "@/components/bookverse/EditionVolume";
import { JournalRating } from "@/components/bookverse/JournalRating";
import { BookBack } from "@/components/bookverse/BookTransitionBack";
import {
  Avatar,
  BookCover,
  Stars,
} from "@/components/bookverse/primitives";
import {
  FinishDialog,
  ProgressDialog,
  ReviewDialog,
} from "@/components/bookverse/dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { errorMessage, formatDate, formatDayKey, formatMinutes, localDayKey, readingPercent } from "@/lib/bookverse";
import { useMutation } from "@/lib/data-hooks";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { motion, useReducedMotion } from "framer-motion";
import { reveal, spring } from "@/lib/motion";
import { editionArt, type EditionBook } from "@/lib/edition-art";
import { coverPaletteFromImage, editionCoverUrl } from "@/lib/cover-palette";
import { sessionPageCounts } from "@/lib/reading-pace";
import {
  Bookmark,
  BookOpen,
  ChartNoAxesCombined,
  Ellipsis,
  FileText,
  List,
  Loader2,
  PenLine,
  Quote,
} from "lucide-react";
import { useEffect, useState, type CSSProperties, type Ref } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

function toDateInput(value?: number | null) {
  if (!value) return "";
  const date = new Date(value);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function fromDateInput(value: string) {
  return value ? new Date(`${value}T12:00:00`).getTime() : null;
}

type BookEditDraft = Record<string, string>;
type RecordEditDraft = {
  status: string;
  mode: string;
  source: string;
  startDate: string;
  completionDate: string;
  currentPage: string;
  rating: string;
  review: string;
  notes: string;
};

const sections = [
  { value: "journey", label: "Journey", icon: <ChartNoAxesCombined aria-hidden size={16} /> },
  { value: "history", label: "History", icon: <List aria-hidden size={16} /> },
  { value: "review", label: "Review", icon: <Quote aria-hidden size={16} /> },
];

type DetailProps = {
  preferredReader?: string;
  coverRef: Ref<HTMLDivElement>;
  onBack?: () => void;
};

export function BookJournal({ data, preferredReader, coverRef, onBack }: DetailProps & {
  data: NonNullable<QueryResultMap["books.bookDetail"]>;
}) {
  const startReading = useMutation(api.books.startReading);
  const updateBookDetails = useMutation(api.books.updateDetails);
  const updateReadingRecord = useMutation(api.books.updateRecord);
  const completeRecord = useMutation(api.books.completeRecord);
  const [progressOpen, setProgressOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [bookEditOpen, setBookEditOpen] = useState(false);
  const [bookDraft, setBookDraft] = useState<BookEditDraft | null>(null);
  const [recordEditOpen, setRecordEditOpen] = useState(false);
  const [recordDraft, setRecordDraft] = useState<RecordEditDraft | null>(null);
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [selectedRecordId, setSelectedRecordId] = useState<string>();
  const [tab, setTab] = useState("journey");
  const [coverTint, setCoverTint] = useState<{ url: string; color?: string }>();
  const reduced = useReducedMotion();
  const coverUrl = editionCoverUrl(data.coverUrl ?? data.book.coverUrl, data.book.isbn);

  useEffect(() => {
    if (!coverUrl) return;
    let mounted = true;
    void coverPaletteFromImage(coverUrl).then((color) => { if (mounted) setCoverTint({ url: coverUrl, color }); });
    return () => { mounted = false; };
  }, [coverUrl]);

  const { book, records, readers, wishes, documents, myUserId } = data;
  const nameFor = (id: string) =>
    readers.find((reader) => reader.userId === id)?.displayName ?? "Reader";
  const myRecord = records.find(
    (record) => record.readerId === myUserId && record.status === "reading",
  );
  const myCompleted = records.find(
    (record) => record.readerId === myUserId && record.status === "completed",
  );
  const totalPages = book.pageCount ?? 0;
  const selected = records.find((record) => record._id === selectedRecordId)
    ?? records.find((record) => record.readerId === preferredReader)
    ?? myCompleted ?? records.find((record) => record.status === "completed") ?? myRecord ?? records[0];
  const recordPageCount = documents.find((doc) => doc._id === selected?.documentId)?.totalPages ?? totalPages;
  const volume: EditionBook = { title: book.title, author: book.author, coverUrl, isbn: book.isbn, format: book.format, pageCount: book.pageCount, spineColor: book.spineColor, genre: book.genre };
  const coverAccent = coverTint?.url === coverUrl ? coverTint?.color ?? undefined : undefined;
  const art = editionArt(volume, coverAccent);
  const tint = coverAccent ?? art.accent ?? book.spineColor;

  const startMyRecord = async () => {
    setStarting(true);
    try {
      await startReading({
        book: {
          title: book.title,
          author: book.author,
          isbn: book.isbn,
          description: book.description,
          coverUrl: book.coverUrl,
          genre: book.genre,
          language: book.language,
          pageCount: book.pageCount,
          publisher: book.publisher,
          publishedYear: book.publishedYear,
          series: book.series,
          externalRef: book.externalRef,
        },
        readerIds: [myUserId],
        mode: "individual",
      });
      toast.success("Your reading record is open.");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setStarting(false);
    }
  };

  const openBookEditor = () => {
    setBookDraft({
      title: book.title ?? "",
      author: book.author ?? "",
      isbn: book.isbn ?? "",
      description: book.description ?? "",
      coverUrl: book.coverUrl ?? "",
      genre: book.genre ?? "",
      language: book.language ?? "",
      pageCount: book.pageCount == null ? "" : String(book.pageCount),
      publisher: book.publisher ?? "",
      publishedYear: book.publishedYear == null ? "" : String(book.publishedYear),
      series: book.series ?? "",
      externalRef: book.externalRef ?? "",
      format: book.format ?? "",
      spineColor: book.spineColor ?? "",
    });
    setBookEditOpen(true);
  };

  const openRecordEditor = (record: (typeof records)[number]) => {
    setEditingRecordId(record._id);
    setRecordDraft({
      status: record.status ?? "reading",
      mode: record.mode ?? "individual",
      source: record.source ?? "physical",
      startDate: toDateInput(record.startDate),
      completionDate: toDateInput(record.completionDate),
      currentPage: String(record.currentPage ?? 0),
      rating: record.rating == null ? "" : String(record.rating),
      review: record.review ?? "",
      notes: record.notes ?? "",
    });
    setRecordEditOpen(true);
  };

  const saveBookDetails = async () => {
    if (!bookDraft) return;
    setSavingEdit(true);
    try {
      await updateBookDetails({ bookId: book._id, details: bookDraft });
      toast.success("Book details updated.");
      setBookEditOpen(false);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSavingEdit(false);
    }
  };

  const saveRecordDetails = async () => {
    if (!recordDraft || !editingRecordId) return;
    if (recordDraft.status === "completed" && !recordDraft.completionDate) {
      toast.error("Choose the date you finished reading.");
      return;
    }
    setSavingEdit(true);
    try {
      await updateReadingRecord({
        recordId: editingRecordId,
        record: {
          ...recordDraft,
          startDate: fromDateInput(recordDraft.startDate),
          completionDate: fromDateInput(recordDraft.completionDate),
        },
      });
      toast.success("Reading record updated.");
      setRecordEditOpen(false);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSavingEdit(false);
    }
  };

  const finishRecord = myRecord ?? myCompleted;
  const metadata = [
    ["Genre", book.genre],
    ["Language", book.language],
    ["Pages", book.pageCount],
    ["Published", [book.publishedYear, book.publisher].filter(Boolean).join(" · ")],
    ["ISBN", book.isbn],
    ["Series", book.series],
    ["Format", book.format],
  ].filter(([, value]) => value);

  return (
    <div className="book-journal" data-title-type={art.type} style={tint ? { "--edition-accent": tint } as CSSProperties : undefined}>
      <div className="journal-topline">
        <BookBack onBack={onBack} />
        <div className="journal-actions">
          <BookMapLink book={toMapBook({ ...volume, _id: book._id })} />
          <FavouriteBook key={`${myUserId}:${book._id}`} readerId={myUserId} bookId={book._id} />
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <motion.button type="button" aria-label="Book actions" className="journal-icon"
                whileTap={reduced ? undefined : { scale: 0.92 }} transition={spring}><Ellipsis size={20} /></motion.button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="journal-popover"
              onCloseAutoFocus={(event) => { if (bookEditOpen || recordEditOpen || reviewOpen) event.preventDefault(); }}>
              <DropdownMenuItem onSelect={openBookEditor}><PenLine /> Edit book details</DropdownMenuItem>
              {selected && <DropdownMenuItem onSelect={() => openRecordEditor(selected)}><BookOpen /> Edit reading record</DropdownMenuItem>}
              {myCompleted && <DropdownMenuItem onSelect={() => setReviewOpen(true)}><Quote /> Edit my review</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="journal-layout">
        <motion.header className="journal-title" initial={reduced ? false : { opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={reveal}>
          {(book.genre || totalPages > 0) && <p className="journal-kicker">{[book.genre, totalPages > 0 && `${totalPages} pages`].filter(Boolean).join(" · ")}</p>}
          <h1 tabIndex={-1} aria-label={book.title}>
            {art.titleArtwork ? <img src={art.titleArtwork} alt="" /> : art.titleLines && art.titleLines.join(" ").toLowerCase() === book.title.trim().toLowerCase()
              ? <><span>{art.titleLines[0]}</span>{" "}<strong>{art.titleLines[1]}</strong></> : book.title}
          </h1>
          <p className="journal-byline">{book.author}</p>
          {selected && (
            <motion.div key={selected._id} className="edition-record" initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={reveal}>
              <JournalRating recordId={selected._id} value={selected.rating} revision={selected.updatedAt} editable={selected.readerId === myUserId && selected.status === "completed"} />
              <p className="edition-record-meta">
                <strong>{selected.status === "completed" ? "Completed" : "In progress"}</strong>
                {selected.startDate && <span>{formatDate(selected.startDate)}{selected.completionDate && ` – ${formatDate(selected.completionDate)}`}</span>}
              </p>
              {selected.review && (
                <div className="edition-excerpt">
                  <p>“{selected.review}”</p>
                  <JournalDisclosure label="Read full review"><blockquote>{selected.review}</blockquote></JournalDisclosure>
                </div>
              )}
            </motion.div>
          )}
        </motion.header>

        <aside className="journal-book">
          <div className="journal-visual">
            <EditionVolume book={volume} coverRef={coverRef} />
          </div>
          <div className="journal-edition">
            <JournalDisclosure label="About this edition">
              {book.description && <p className="journal-synopsis">{book.description}</p>}
              {metadata.length > 0 && <dl className="journal-bibliography">
                {metadata.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
              </dl>}
              {wishes.length > 0 && <div className="journal-wishes">
                <strong>On the wishlist</strong>
                {wishes.map((wish) => <p key={wish._id}>{nameFor(wish.readerId)} · {wish.priority}{wish.note && ` · “${wish.note}”`}</p>)}
              </div>}
              {!book.description && !metadata.length && !wishes.length && <p className="journal-synopsis">No edition details recorded.</p>}
            </JournalDisclosure>
            {documents.length > 0 && <JournalDisclosure label="Digital copies">
              <ul className="journal-downloads">
                {documents.map((doc) => <li key={doc._id}><Link to={`/read/${doc._id}`}><FileText size={16} aria-hidden /> Read PDF · {doc.totalPages} pages</Link></li>)}
              </ul>
            </JournalDisclosure>}
          </div>
        </aside>

        <div className="journal-desk">
          {(records.length > 1 || myRecord) && (
            <div className="journal-reader-row">
              {records.length > 1 && <div className="journal-readers" role="group" aria-label="Reading records">
                {records.map((record) => {
                  const reader = readers.find((person) => person.userId === record.readerId);
                  const name = reader?.displayName ?? "Reader";
                  return (
                    <motion.button key={record._id} type="button" className="journal-reader"
                      aria-pressed={record._id === selected?._id}
                      whileTap={reduced ? undefined : { scale: 0.96 }} transition={spring}
                      onClick={() => setSelectedRecordId(record._id)}>
                      <Avatar name={name} src={reader?.avatarUrl} className="size-6" />
                      <span>{name}</span>
                    </motion.button>
                  );
                })}
              </div>}
              {myRecord ? (
                <div className="journal-reading-actions">
                  <Button size="sm" className="journal-primary" onClick={() => setProgressOpen(true)}>Update my progress</Button>
                  <Button size="sm" variant="ghost" onClick={() => setFinishOpen(true)}>Mark finished</Button>
                </div>
              ) : null}
            </div>
          )}
          {!myRecord && !myCompleted && (
            <div className="journal-reading-actions mb-4">
              <Button size="sm" className="journal-primary" onClick={startMyRecord} disabled={starting}>
                {starting ? <Loader2 aria-hidden size={15} className="animate-spin" /> : <BookOpen aria-hidden size={15} />}
                Start my reading record
              </Button>
            </div>
          )}

          <JournalTabs label="Book journal" options={sections} value={tab} onChange={setTab}>
            {tab === "journey" && (
              <>
                <div className="journal-section-head">
                  <div>
                    <h2>Reading Journey</h2>
                  </div>
                  {selected && <div className="journal-record-state">
                    <span className="capitalize">{selected.mode} · {selected.source}</span>
                  </div>}
                </div>
                {selected?.status === "completed" ? (
                  <ReadingJourney key={selected._id} intervals={selected.pace}
                    pageCount={recordPageCount || null}
                    startedDay={selected.startDate ? localDayKey(new Date(selected.startDate)) : null}
                    finishedDay={selected.completionDate ? localDayKey(new Date(selected.completionDate)) : null} />
                ) : selected ? (
                  <div className="journal-sheet journal-current">
                    <p><strong>{selected.currentPage}</strong> {recordPageCount ? `of ${recordPageCount} pages` : "pages read"}</p>
                    {recordPageCount > 0 && <div role="progressbar" aria-label="Reading progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={readingPercent(selected.currentPage, recordPageCount)}>
                      <motion.span initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: readingPercent(selected.currentPage, recordPageCount) / 100 }} transition={reveal} />
                    </div>}
                    <p className="text-muted-foreground">The full journey appears when the book is finished.</p>
                  </div>
                ) : <p className="journal-empty">No reading records for this book yet.</p>}
              </>
            )}
            {tab === "history" && (
              <BookHistory key={selected?._id ?? "all"} history={data.history.filter((session) => !selected || session.readerId === selected.readerId)} nameFor={selected ? undefined : nameFor} />
            )}
            {tab === "review" && (
              <>
                <div className="journal-section-head"><h2>Review</h2></div>
                <div className="journal-sheet journal-review">
                  {selected?.rating ? <div className="journal-rating"><Stars value={selected.rating} size={19} /><span>{selected.rating} / 5</span></div> : null}
                  {selected?.review ? <blockquote>{selected.review}</blockquote> : <p className="text-muted-foreground">No review has been written.</p>}
                  {selected?.readerId === myUserId && selected?.notes && (
                    <JournalDisclosure label="My private notes"><p className="journal-notes">{selected.notes}</p></JournalDisclosure>
                  )}
                  {selected?.readerId === myUserId && selected?.status === "completed" && (
                    <Button size="sm" variant="outline" className="mt-4" onClick={() => setReviewOpen(true)}><PenLine size={14} />{selected.review ? "Edit my review" : "Write a review"}</Button>
                  )}
                </div>
              </>
            )}
          </JournalTabs>
        </div>
      </div>

      <Dialog open={bookEditOpen} onOpenChange={setBookEditOpen}>
        <DialogContent className="journal-modal max-h-[92vh] overflow-y-auto bg-card sm:max-w-2xl">
          <DialogHeader>
            <p className="label-caps">Book details</p>
            <DialogTitle className="font-display text-2xl">Edit this book</DialogTitle>
            <DialogDescription>
              Update the shared book information shown across your shelves.
            </DialogDescription>
          </DialogHeader>
          {bookDraft ? (
            <div className="space-y-4 py-1">
              <div className="grid grid-cols-[5rem_minmax(0,1fr)] items-start gap-3 sm:grid-cols-[7rem_minmax(0,1fr)]">
                <BookCover
                  title={bookDraft.title || "Book cover"}
                  author={bookDraft.author}
                  coverUrl={bookDraft.coverUrl}
                  className="max-w-28"
                />
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="book-edit-cover">Cover image URL</Label>
                    <Input
                      id="book-edit-cover"
                      type="url"
                      value={bookDraft.coverUrl}
                      onChange={(event) => setBookDraft({ ...bookDraft, coverUrl: event.target.value })}
                      placeholder="https://…"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">The preview updates when you paste a valid image link.</p>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="book-edit-title">Title</Label>
                  <Input id="book-edit-title" value={bookDraft.title} onChange={(event) => setBookDraft({ ...bookDraft, title: event.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="book-edit-author">Author</Label>
                  <Input id="book-edit-author" value={bookDraft.author} onChange={(event) => setBookDraft({ ...bookDraft, author: event.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="book-edit-isbn">ISBN</Label>
                  <Input id="book-edit-isbn" value={bookDraft.isbn} onChange={(event) => setBookDraft({ ...bookDraft, isbn: event.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="book-edit-genre">Genre</Label>
                  <Input id="book-edit-genre" value={bookDraft.genre} onChange={(event) => setBookDraft({ ...bookDraft, genre: event.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="book-edit-language">Language</Label>
                  <Input id="book-edit-language" value={bookDraft.language} onChange={(event) => setBookDraft({ ...bookDraft, language: event.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="book-edit-pages">Pages</Label>
                    <Input id="book-edit-pages" type="number" min={1} value={bookDraft.pageCount} onChange={(event) => setBookDraft({ ...bookDraft, pageCount: event.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="book-edit-year">Published year</Label>
                    <Input id="book-edit-year" type="number" min={1} value={bookDraft.publishedYear} onChange={(event) => setBookDraft({ ...bookDraft, publishedYear: event.target.value })} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="book-edit-publisher">Publisher</Label>
                  <Input id="book-edit-publisher" value={bookDraft.publisher} onChange={(event) => setBookDraft({ ...bookDraft, publisher: event.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="book-edit-series">Series</Label>
                  <Input id="book-edit-series" value={bookDraft.series} onChange={(event) => setBookDraft({ ...bookDraft, series: event.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="book-edit-format">Format</Label>
                  <Input id="book-edit-format" value={bookDraft.format} onChange={(event) => setBookDraft({ ...bookDraft, format: event.target.value })} placeholder="Paperback, ebook, audiobook…" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="book-edit-spine">Spine color</Label>
                  <Input id="book-edit-spine" value={bookDraft.spineColor} onChange={(event) => setBookDraft({ ...bookDraft, spineColor: event.target.value })} placeholder="#6b754b" />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="book-edit-description">Description</Label>
                  <Textarea id="book-edit-description" rows={4} value={bookDraft.description} onChange={(event) => setBookDraft({ ...bookDraft, description: event.target.value })} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="book-edit-external">Catalogue reference</Label>
                  <Input id="book-edit-external" value={bookDraft.externalRef} onChange={(event) => setBookDraft({ ...bookDraft, externalRef: event.target.value })} />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setBookEditOpen(false)}>Cancel</Button>
                <Button type="button" disabled={savingEdit} onClick={saveBookDetails} className="rounded-full bg-forest text-primary-foreground hover:bg-forest/90">
                  {savingEdit ? <Loader2 className="mr-2 size-4 animate-spin" /> : null} Save book details
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={recordEditOpen} onOpenChange={setRecordEditOpen}>
        <DialogContent className="journal-modal max-h-[92vh] overflow-y-auto bg-card sm:max-w-lg">
          <DialogHeader>
            <p className="label-caps">Reading record</p>
            <DialogTitle className="font-display text-2xl">Edit reading details</DialogTitle>
            <DialogDescription>
              Change the reader’s progress, dates, status, rating and notes.
            </DialogDescription>
          </DialogHeader>
          {recordDraft ? (
            <div className="space-y-4 py-1">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="record-edit-status">Status</Label>
                  <select id="record-edit-status" className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm" value={recordDraft.status} onChange={(event) => setRecordDraft({ ...recordDraft, status: event.target.value })}>
                    <option value="reading">Currently reading</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="record-edit-mode">Reading together</Label>
                  <select id="record-edit-mode" className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm" value={recordDraft.mode} onChange={(event) => setRecordDraft({ ...recordDraft, mode: event.target.value })}>
                    <option value="individual">Individual</option>
                    <option value="together">Together</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="record-edit-source">Copy type</Label>
                  <select id="record-edit-source" className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm" value={recordDraft.source} onChange={(event) => setRecordDraft({ ...recordDraft, source: event.target.value })}>
                    <option value="physical">Physical copy</option>
                    <option value="digital">Digital copy</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="record-edit-page">Current page</Label>
                  <Input id="record-edit-page" type="number" min={0} max={book.pageCount ?? undefined} value={recordDraft.currentPage} onChange={(event) => setRecordDraft({ ...recordDraft, currentPage: event.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="record-edit-start">Started reading</Label>
                  <Input id="record-edit-start" type="date" value={recordDraft.startDate} onChange={(event) => setRecordDraft({ ...recordDraft, startDate: event.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="record-edit-finish">Finished reading</Label>
                  <Input id="record-edit-finish" type="date" value={recordDraft.completionDate} onChange={(event) => setRecordDraft({ ...recordDraft, completionDate: event.target.value })} disabled={recordDraft.status !== "completed"} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="record-edit-rating">Rating (½–5 stars)</Label>
                  <Input id="record-edit-rating" type="number" min={0.5} max={5} step={0.5} value={recordDraft.rating} onChange={(event) => setRecordDraft({ ...recordDraft, rating: event.target.value })} placeholder="Optional" />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="record-edit-review">Review</Label>
                  <Textarea id="record-edit-review" rows={3} value={recordDraft.review} onChange={(event) => setRecordDraft({ ...recordDraft, review: event.target.value })} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="record-edit-notes">Private notes</Label>
                  <Textarea id="record-edit-notes" rows={3} value={recordDraft.notes} onChange={(event) => setRecordDraft({ ...recordDraft, notes: event.target.value })} />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setRecordEditOpen(false)}>Cancel</Button>
                <Button type="button" disabled={savingEdit} onClick={saveRecordDetails} className="rounded-full bg-forest text-primary-foreground hover:bg-forest/90">
                  {savingEdit ? <Loader2 className="mr-2 size-4 animate-spin" /> : null} Save reading record
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {myRecord ? (
        <ProgressDialog
          open={progressOpen}
          onOpenChange={setProgressOpen}
          recordId={myRecord._id}
          book={{ _id: book._id, title: book.title, pageCount: book.pageCount }}
          totalPages={totalPages || 1}
          initialPage={myRecord.currentPage}
        />
      ) : null}

      {finishRecord ? (
        <FinishDialog
          open={finishOpen}
          onOpenChange={setFinishOpen}
          title={book.title}
          onComplete={async (input) => {
            await completeRecord({ recordId: finishRecord._id, ...input });
          }}
        />
      ) : null}

      {myCompleted ? (
        <ReviewDialog
          open={reviewOpen}
          onOpenChange={setReviewOpen}
          recordId={myCompleted._id}
          title={book.title}
          initialRating={myCompleted.rating}
          initialReview={myCompleted.review}
          initialNotes={myCompleted.notes}
        />
      ) : null}
    </div>
  );
}

function FavouriteBook({ readerId, bookId }: { readerId: string; bookId: string }) {
  const key = `bookverse-favourite:${readerId}:${bookId}`;
  const [saved, setSaved] = useState(() => {
    try { return localStorage.getItem(key) === "true"; }
    catch { return false; }
  });
  const reduced = useReducedMotion();
  const toggle = () => {
    setSaved(!saved);
    try {
      if (saved) localStorage.removeItem(key);
      else localStorage.setItem(key, "true");
    } catch {
      // The control still works for the current visit when storage is unavailable.
    }
  };
  return (
    <Tooltip delayDuration={300}>
      <TooltipTrigger asChild>
        <motion.button type="button" className="journal-icon journal-favourite" aria-pressed={saved} aria-label="Favourite book"
          whileTap={reduced ? undefined : { scale: 0.88 }} transition={spring} onClick={toggle}>
          <Bookmark aria-hidden size={18} />
        </motion.button>
      </TooltipTrigger>
      <TooltipContent sideOffset={7} className="journal-tooltip">{saved ? "Remove from favourites" : "Mark as a favourite"}</TooltipContent>
    </Tooltip>
  );
}

function BookHistory({ history, nameFor }: { history: DbRow[]; nameFor?: (readerId: string) => string }) {
  const [limit, setLimit] = useState(10);
  return (
    <>
      <div className="journal-section-head"><div><h2>Reading History</h2><p>The original entries, newest first.</p></div></div>
      {history.length ? (
        <div className="journal-sheet journal-history">
          <ol>
            {history.slice(0, limit).map((row) => {
              const { daily, checkpoint, credited, recorded } = sessionPageCounts({
                pages: row.pages, dailyPages: row.dailyPages, completionPages: row.completionPages,
              });
              return (
                <li key={row._id}>
                  <div>
                    <time dateTime={row.dayKey}>{formatDayKey(row.dayKey)}</time>
                    <p>{nameFor && `${nameFor(row.readerId)} · `}{daily > 0 && checkpoint > 0 ? `${daily} pages dated · ${checkpoint} at checkpoint` : daily > 0 ? "Dated reading log" : checkpoint > 0 ? "Progress checkpoint" : credited ? "Marked finished" : "Reading time"}</p>
                    {credited > 0 && <p>{credited} pages credited at completion</p>}
                  </div>
                  <div>{recorded > 0 && <strong>{recorded} pages logged</strong>}<p>{row.source}{row.minutes > 0 && ` · ${formatMinutes(row.minutes)}`}</p></div>
                </li>
              );
            })}
          </ol>
          {limit < history.length && <Button variant="ghost" className="mt-2" onClick={() => setLimit(limit + 10)}>Show older entries</Button>}
        </div>
      ) : <p className="journal-empty">No reading history recorded.</p>}
    </>
  );
}
