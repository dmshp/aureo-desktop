import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  Plus,
  Trash2,
  Pencil,
  Check,
  X,
  Flag,
  Calendar,
  Tag,
  CheckSquare,
} from "lucide-react";
import { useTodoStore } from "../../stores/todoStore";
import type { Todo } from "../../lib/todo";
import PageHeader from "../../components/PageHeader";
import EmptyState from "../../components/EmptyState";

const PRIORITY_LABELS = ["Rendah", "Sedang", "Tinggi"];
const PRIORITY_COLORS = ["#8b86a8", "#d99a2b", "#e05d6f"];

function formatDeadline(dl: string | null): string | null {
  if (!dl) return null;
  const d = new Date(dl);
  if (Number.isNaN(d.getTime())) return dl;
  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isOverdue(t: Todo): boolean {
  if (!t.deadline || t.done) return false;
  const d = new Date(t.deadline);
  return !Number.isNaN(d.getTime()) && d.getTime() < Date.now();
}

export default function TodoView() {
  const {
    todos,
    categories,
    create,
    update,
    toggle,
    remove,
    clearCompleted,
    addCategory,
    removeCategory,
  } = useTodoStore();

  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [priority, setPriority] = useState(1);
  const [categoryId, setCategoryId] = useState<string>("");
  const [deadline, setDeadline] = useState("");

  const [filter, setFilter] = useState<"all" | "active" | "done">("all");
  const [catFilter, setCatFilter] = useState<string>("");

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editPriority, setEditPriority] = useState(1);
  const [editCategoryId, setEditCategoryId] = useState<string>("");
  const [editDeadline, setEditDeadline] = useState("");

  const [newCategory, setNewCategory] = useState("");

  const activeCount = todos.filter((t) => !t.done).length;
  const doneCount = todos.filter((t) => t.done).length;

  const visible = useMemo(() => {
    return todos.filter((t) => {
      if (filter === "active" && t.done) return false;
      if (filter === "done" && !t.done) return false;
      if (catFilter && String(t.category_id ?? "") !== catFilter) return false;
      return true;
    });
  }, [todos, filter, catFilter]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await create({
      title: title.trim(),
      description: desc.trim() || null,
      priority,
      deadline: deadline || null,
      categoryId: categoryId ? Number(categoryId) : null,
    });
    setTitle("");
    setDesc("");
    setDeadline("");
    setPriority(1);
    setCategoryId("");
  };

  const startEdit = (t: Todo) => {
    setEditingId(t.id);
    setEditTitle(t.title);
    setEditDesc(t.description ?? "");
    setEditPriority(t.priority);
    setEditCategoryId(t.category_id != null ? String(t.category_id) : "");
    setEditDeadline(t.deadline ? t.deadline.slice(0, 16) : "");
  };

  const saveEdit = async (t: Todo) => {
    if (!editTitle.trim()) return;
    await update({
      id: t.id,
      title: editTitle.trim(),
      description: editDesc.trim() || null,
      done: t.done,
      priority: editPriority,
      deadline: editDeadline || null,
      categoryId: editCategoryId ? Number(editCategoryId) : null,
    });
    setEditingId(null);
  };

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!newCategory.trim()) return;
    await addCategory(newCategory.trim());
    setNewCategory("");
  };

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="To-do List"
        description={`${activeCount} aktif · ${doneCount} selesai · tersimpan permanen di SQLite`}
        icon={CheckSquare}
        actions={
          doneCount > 0 ? (
            <button
              onClick={() => clearCompleted()}
              className="aureo-btn aureo-btn-ghost hover:text-[var(--color-danger)]"
            >
              Hapus yang selesai
            </button>
          ) : undefined
        }
      />

      {/* Add form */}
      <form onSubmit={handleAdd} className="mt-5 aureo-card p-4 space-y-3">
        <div className="flex gap-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Tambah tugas baru…"
            className="aureo-input flex-1 text-sm"
          />
          <button
            type="submit"
            disabled={!title.trim()}
            className="aureo-btn aureo-btn-primary"
          >
            <Plus size={15} /> Tambah
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Deskripsi (opsional)"
            className="aureo-input sm:col-span-2 text-xs"
          />
          <select
            value={priority}
            onChange={(e) => setPriority(Number(e.target.value))}
            className="aureo-input text-xs"
          >
            {PRIORITY_LABELS.map((l, i) => (
              <option key={i} value={i}>
                Prioritas: {l}
              </option>
            ))}
          </select>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="aureo-input text-xs"
          >
            <option value="">Tanpa kategori</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)] flex-wrap">
          <Calendar size={13} />
          <input
            type="datetime-local"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            className="aureo-input text-xs py-1"
          />
          {deadline && (
            <button
              type="button"
              onClick={() => setDeadline("")}
              className="text-[11px] underline opacity-70 hover:opacity-100"
            >
              hapus deadline
            </button>
          )}
        </div>
      </form>

      {/* Filters */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {(
          [
            { id: "all", label: `Semua (${todos.length})` },
            { id: "active", label: `Aktif (${activeCount})` },
            { id: "done", label: `Selesai (${doneCount})` },
          ] as const
        ).map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`px-3 py-1.5 rounded-[var(--radius-md)] text-xs transition-colors border ${
              filter === f.id
                ? "bg-[var(--color-bg-tertiary)] border-[var(--color-border-strong)] text-[var(--color-text-primary)]"
                : "border-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-secondary)]"
            }`}
          >
            {f.label}
          </button>
        ))}

        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="aureo-input ml-auto text-xs py-1"
        >
          <option value="">Semua kategori</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* List */}
      <div className="mt-4 space-y-2">
        {visible.length === 0 && (
          <EmptyState
            icon={CheckSquare}
            title={
              todos.length === 0
                ? "Belum ada tugas"
                : "Tidak ada tugas yang cocok dengan filter"
            }
            description={
              todos.length === 0
                ? "Tambahkan tugas pertama di atas untuk mulai mengatur pekerjaan."
                : "Coba ubah filter status atau kategori."
            }
          />
        )}

        {visible.map((t) => {
          const overdue = isOverdue(t);
          const dlText = formatDeadline(t.deadline);
          const isEditing = editingId === t.id;

          return (
            <div
              key={t.id}
              className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-4 py-3 hover:border-[var(--color-border-strong)] transition-colors"
            >
              {isEditing ? (
                <div className="space-y-2.5">
                  <input
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="aureo-input w-full text-sm"
                  />
                  <input
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    placeholder="Deskripsi"
                    className="aureo-input w-full text-xs"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={editPriority}
                      onChange={(e) => setEditPriority(Number(e.target.value))}
                      className="aureo-input text-xs py-1"
                    >
                      {PRIORITY_LABELS.map((l, i) => (
                        <option key={i} value={i}>
                          Prioritas: {l}
                        </option>
                      ))}
                    </select>
                    <select
                      value={editCategoryId}
                      onChange={(e) => setEditCategoryId(e.target.value)}
                      className="aureo-input text-xs py-1"
                    >
                      <option value="">Tanpa kategori</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="datetime-local"
                      value={editDeadline}
                      onChange={(e) => setEditDeadline(e.target.value)}
                      className="aureo-input text-xs py-1"
                    />
                    <div className="ml-auto flex items-center gap-1.5">
                      <button
                        onClick={() => saveEdit(t)}
                        className="aureo-btn aureo-btn-primary py-1.5"
                      >
                        <Check size={13} /> Simpan
                      </button>
                      <button
                        onClick={() => setEditingId(null)}
                        className="aureo-btn aureo-btn-secondary py-1.5"
                      >
                        <X size={13} /> Batal
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-3">
                  <button
                    onClick={() => toggle(t.id, !t.done)}
                    className={`mt-0.5 w-[18px] h-[18px] min-w-[18px] rounded-[5px] border flex items-center justify-center transition-colors ${
                      t.done
                        ? "bg-[var(--color-accent)] border-[var(--color-accent)] text-white"
                        : "border-[var(--color-border-strong)] hover:border-[var(--color-accent)]"
                    }`}
                    aria-label={t.done ? "Tandai belum selesai" : "Tandai selesai"}
                  >
                    {t.done && <Check size={12} />}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p
                        className={`text-sm font-medium ${
                          t.done
                            ? "line-through text-[var(--color-text-tertiary)]"
                            : "text-[var(--color-text-primary)]"
                        }`}
                      >
                        {t.title}
                      </p>

                      <span
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium text-white"
                        style={{
                          backgroundColor: PRIORITY_COLORS[t.priority] ?? PRIORITY_COLORS[0],
                        }}
                      >
                        <Flag size={9} />
                        {PRIORITY_LABELS[t.priority] ?? "Rendah"}
                      </span>

                      {t.category_name && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-[var(--color-text-secondary)]">
                          <Tag size={9} />
                          {t.category_name}
                        </span>
                      )}

                      {dlText && (
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] ${
                            overdue
                              ? "text-[var(--color-danger)] font-medium"
                              : "text-[var(--color-text-tertiary)]"
                          }`}
                        >
                          <Calendar size={11} />
                          {dlText}
                          {overdue ? " (terlambat)" : ""}
                        </span>
                      )}
                    </div>

                    {t.description && (
                      <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                        {t.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      onClick={() => startEdit(t)}
                      className="aureo-icon-btn"
                      title="Edit"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      onClick={() => remove(t.id)}
                      className="aureo-icon-btn aureo-icon-btn-danger"
                      title="Hapus"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Categories manager */}
      <section className="mt-8 aureo-card p-4">
        <h3 className="aureo-section-title">Kategori</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {categories.length === 0 && (
            <span className="text-xs text-[var(--color-text-tertiary)]">
              Belum ada kategori.
            </span>
          )}
          {categories.map((c) => (
            <span
              key={c.id}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-[var(--color-bg-tertiary)] border border-[var(--color-border)]"
            >
              {c.name}
              <button
                onClick={() => removeCategory(c.id)}
                className="text-[var(--color-text-tertiary)] hover:text-[var(--color-danger)]"
                title="Hapus kategori"
              >
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
        <form onSubmit={handleAddCategory} className="mt-3 flex gap-2 max-w-sm">
          <input
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            placeholder="Kategori baru…"
            className="aureo-input flex-1 text-xs py-1"
          />
          <button
            type="submit"
            disabled={!newCategory.trim()}
            className="aureo-btn aureo-btn-secondary py-1"
          >
            Tambah
          </button>
        </form>
      </section>
    </div>
  );
}