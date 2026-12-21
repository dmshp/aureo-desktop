import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Pencil,
  Check,
  X,
  Calendar as CalendarIcon,
  StickyNote,
} from "lucide-react";
import { useTodoStore } from "../../stores/todoStore";
import { useNoteStore } from "../../stores/noteStore";
import type { Todo } from "../../lib/todo";
import type { Note } from "../../lib/notes";
import PageHeader from "../../components/PageHeader";

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const DAY_NAMES = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

function NoteEditor({
  noteDate,
  onClose,
}: {
  noteDate: string | null;
  onClose: () => void;
}) {
  const { create } = useNoteStore();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    await create(title.trim() || null, content.trim(), noteDate);
    setTitle("");
    setContent("");
    onClose();
  };

  return (
    <form
      onSubmit={submit}
      className="mt-2 space-y-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] p-3"
    >
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Judul (opsional)"
        className="aureo-input w-full text-xs py-1"
      />
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Tulis catatan cepat…"
        rows={3}
        className="aureo-input w-full text-xs py-1 resize-none"
      />
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={!content.trim()}
          className="aureo-btn aureo-btn-primary py-1"
        >
          Simpan Catatan
        </button>
        <button
          type="button"
          onClick={onClose}
          className="aureo-btn aureo-btn-secondary py-1"
        >
          Batal
        </button>
      </div>
    </form>
  );
}

function NoteItem({ note }: { note: Note }) {
  const { update, remove } = useNoteStore();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content);

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] px-3 py-2">
      {editing ? (
        <div className="space-y-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="aureo-input w-full text-xs py-1"
          />
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={2}
            className="aureo-input w-full text-xs py-1 resize-none"
          />
          <div className="flex items-center gap-1.5">
            <button
              onClick={async () => {
                if (!content.trim()) return;
                await update(note.id, title.trim() || null, content.trim(), note.note_date);
                setEditing(false);
              }}
              className="aureo-btn aureo-btn-primary py-1"
            >
              <Check size={11} /> Simpan
            </button>
            <button
              onClick={() => setEditing(false)}
              className="aureo-btn aureo-btn-secondary py-1"
            >
              <X size={11} /> Batal
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium">{note.title}</p>
            <p className="text-[11px] text-[var(--color-text-secondary)] mt-0.5 whitespace-pre-wrap">
              {note.content}
            </p>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              onClick={() => setEditing(true)}
              className="aureo-icon-btn"
              title="Edit"
            >
              <Pencil size={12} />
            </button>
            <button
              onClick={() => remove(note.id)}
              className="aureo-icon-btn aureo-icon-btn-danger"
              title="Hapus"
            >
              <Trash2 size={12} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CalendarView() {
  const { todos, toggle } = useTodoStore();
  const { notes } = useNoteStore();

  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState(toDateKey(today));
  const [addingNote, setAddingNote] = useState(false);
  const [addingGeneralNote, setAddingGeneralNote] = useState(false);

  const grid = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1);
    const startDay = first.getDay();
    const cells: { date: Date; key: string; inMonth: boolean }[] = [];

    for (let i = 0; i < 42; i++) {
      const d = new Date(viewYear, viewMonth, 1 - startDay + i);
      cells.push({
        date: d,
        key: toDateKey(d),
        inMonth: d.getMonth() === viewMonth,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const todosByDate = useMemo(() => {
    const map = new Map<string, Todo[]>();
    todos.forEach((t) => {
      if (!t.deadline) return;
      const key = t.deadline.slice(0, 10);
      const arr = map.get(key) ?? [];
      arr.push(t);
      map.set(key, arr);
    });
    return map;
  }, [todos]);

  const notesByDate = useMemo(() => {
    const map = new Map<string, Note[]>();
    notes.forEach((n) => {
      if (!n.note_date) return;
      const arr = map.get(n.note_date) ?? [];
      arr.push(n);
      map.set(n.note_date, arr);
    });
    return map;
  }, [notes]);

  const generalNotes = useMemo(() => notes.filter((n) => !n.note_date), [notes]);
  const selectedTodos = todosByDate.get(selectedDate) ?? [];
  const selectedNotes = notesByDate.get(selectedDate) ?? [];

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else setViewMonth((m) => m - 1);
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else setViewMonth((m) => m + 1);
  };

  const goToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDate(toDateKey(now));
  };

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
  });

  const todayKey = toDateKey(today);

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Calendar & Quick Notes"
        description="Kalender bulanan dengan deadline To-do dan catatan cepat per tanggal."
        icon={CalendarIcon}
        actions={
          <button onClick={goToday} className="aureo-btn aureo-btn-secondary">
            <CalendarIcon size={13} /> Hari ini
          </button>
        }
      />

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-[1.4fr_0.9fr] gap-6">
        {/* Calendar grid */}
        <section className="aureo-card p-5">
          <div className="flex items-center justify-between">
            <button
              onClick={prevMonth}
              className="aureo-icon-btn"
              title="Bulan sebelumnya"
            >
              <ChevronLeft size={16} />
            </button>
            <h3 className="text-base font-semibold capitalize">{monthLabel}</h3>
            <button
              onClick={nextMonth}
              className="aureo-icon-btn"
              title="Bulan berikutnya"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-7 gap-1 text-center">
            {DAY_NAMES.map((d) => (
              <div
                key={d}
                className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-tertiary)] py-1"
              >
                {d}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1">
            {grid.map((cell) => {
              const countTodos = (todosByDate.get(cell.key) ?? []).filter((t) => !t.done).length;
              const countNotes = (notesByDate.get(cell.key) ?? []).length;
              const isSelected = cell.key === selectedDate;
              const isToday = cell.key === todayKey;

              return (
                <button
                  key={cell.key}
                  onClick={() => {
                    setSelectedDate(cell.key);
                    if (!cell.inMonth) {
                      setViewYear(cell.date.getFullYear());
                      setViewMonth(cell.date.getMonth());
                    }
                  }}
                  className={`relative h-16 rounded-[var(--radius-md)] border p-1.5 text-left transition-colors ${
                    isSelected
                      ? "border-[var(--color-accent)] bg-[var(--color-accent)]/10"
                      : "border-transparent hover:bg-[var(--color-bg-hover)]"
                  } ${!cell.inMonth ? "opacity-35" : ""}`}
                >
                  <span
                    className={`text-xs font-medium ${
                      isToday
                        ? "bg-[var(--color-accent)] text-white rounded-full w-5 h-5 inline-flex items-center justify-center"
                        : ""
                    }`}
                  >
                    {cell.date.getDate()}
                  </span>

                  <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1">
                    {countTodos > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-[9px] px-1 py-0.5 rounded bg-[var(--color-warning)]/20 text-[var(--color-warning)]">
                        {countTodos}
                      </span>
                    )}
                    {countNotes > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-[9px] px-1 py-0.5 rounded bg-[var(--color-accent)]/20 text-[var(--color-accent)]">
                        {countNotes}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Selected day detail */}
        <div className="flex flex-col gap-6 min-w-0">
          <section className="aureo-card p-5">
            <h3 className="aureo-section-title">Tanggal terpilih</h3>
            <p className="text-lg font-semibold mt-1">
              {new Date(`${selectedDate}T00:00:00`).toLocaleDateString("id-ID", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </p>

            {/* Todos due this date */}
            <div className="mt-4">
              <p className="aureo-section-title mb-1.5">
                To-do deadline ({selectedTodos.length})
              </p>
              {selectedTodos.length === 0 ? (
                <p className="text-xs text-[var(--color-text-tertiary)]">
                  Tidak ada to-do pada tanggal ini.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {selectedTodos.map((t) => (
                    <label
                      key={t.id}
                      className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] px-2.5 py-2 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={t.done}
                        onChange={(e) => toggle(t.id, e.target.checked)}
                        className="accent-[var(--color-accent)]"
                      />
                      <span className={t.done ? "line-through opacity-60" : ""}>
                        {t.title}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* Notes for selected date */}
            <div className="mt-5">
              <div className="flex items-center justify-between">
                <p className="aureo-section-title">
                  Catatan ({selectedNotes.length})
                </p>
                <button
                  onClick={() => setAddingNote((v) => !v)}
                  className="flex items-center gap-1 text-[11px] text-[var(--color-accent)] hover:underline"
                >
                  <Plus size={11} /> Tambah
                </button>
              </div>

              {addingNote && (
                <NoteEditor noteDate={selectedDate} onClose={() => setAddingNote(false)} />
              )}

              <div className="mt-2 space-y-2">
                {selectedNotes.length === 0 && !addingNote && (
                  <p className="text-xs text-[var(--color-text-tertiary)]">
                    Belum ada catatan untuk tanggal ini.
                  </p>
                )}
                {selectedNotes.map((n) => (
                  <NoteItem key={n.id} note={n} />
                ))}
              </div>
            </div>
          </section>

          {/* General quick notes */}
          <section className="aureo-card p-5">
            <div className="flex items-center justify-between">
              <h3 className="aureo-section-title flex items-center gap-1.5">
                <StickyNote size={12} /> Quick Notes Umum
              </h3>
              <button
                onClick={() => setAddingGeneralNote((v) => !v)}
                className="flex items-center gap-1 text-[11px] text-[var(--color-accent)] hover:underline"
              >
                <Plus size={11} /> Tambah
              </button>
            </div>

            {addingGeneralNote && (
              <NoteEditor noteDate={null} onClose={() => setAddingGeneralNote(false)} />
            )}

            <div className="mt-2 space-y-2">
              {generalNotes.length === 0 && !addingGeneralNote && (
                <p className="text-xs text-[var(--color-text-tertiary)]">
                  Belum ada catatan umum.
                </p>
              )}
              {generalNotes.map((n) => (
                <NoteItem key={n.id} note={n} />
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}