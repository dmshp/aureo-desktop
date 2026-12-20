import { useEffect, useMemo, useState } from "react";
// import { getCurrentWebview } from "@tauri-apps/api/webview";
import {
  FolderOpen,
  Plus,
  FolderPlus,
  Trash2,
  ExternalLink,
  Pencil,
  Check,
  X,
  AlertTriangle,
} from "lucide-react";
import { useShelfStore } from "../../stores/shelfStore";
import type { ShelfItem } from "../../lib/shelf";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

export default function ShelfView() {
  const { items, addPaths, pickFiles, pickFolder, update, remove, open } = useShelfStore();
  const [groupInput, setGroupInput] = useState("");
  const [activeGroup, setActiveGroup] = useState<string>("");
  const [dragOver, setDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editGroup, setEditGroup] = useState("");

  // Drag-and-drop dari Windows Explorer
  useEffect(() => {
    let unlisten: (() => void) | null = null;

  getCurrentWebviewWindow()
  .onDragDropEvent((event) => {
    if (event.payload.type === "enter" || event.payload.type === "over") {
      setDragOver(true);
    } else if (event.payload.type === "leave") {
      setDragOver(false);
    } else if (event.payload.type === "drop") {
      setDragOver(false);
      const paths = event.payload.paths ?? [];
      if (paths.length > 0) {
        addPaths(paths, groupInput || null).catch((e) => {
          setErrorMsg(`Gagal menambahkan file: ${String(e)}`);
        });
      }
    }
  })
  .then((fn) => {
    unlisten = fn;
  })
  .catch((e) => console.error("drag-drop listener failed:", e));

    return () => {
      if (unlisten) unlisten();
    };
  }, [groupInput, addPaths]);

  const groups = useMemo(() => {
    const set = new Set<string>();
    items.forEach((i) => {
      if (i.group_name) set.add(i.group_name);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const visible = useMemo(() => {
    if (!activeGroup) return items;
    if (activeGroup === "__none__") return items.filter((i) => !i.group_name);
    return items.filter((i) => i.group_name === activeGroup);
  }, [items, activeGroup]);

  const grouped = useMemo(() => {
    const map = new Map<string, ShelfItem[]>();
    const keyFor = (i: ShelfItem) => i.group_name ?? "Tanpa grup";
    visible.forEach((i) => {
      const k = keyFor(i);
      const arr = map.get(k) ?? [];
      arr.push(i);
      map.set(k, arr);
    });
    return Array.from(map.entries());
  }, [visible]);

  const handleOpen = async (id: number) => {
    setErrorMsg(null);
    try {
      await open(id);
    } catch (e) {
      setErrorMsg(String(e));
    }
  };

  const startEdit = (i: ShelfItem) => {
    setEditingId(i.id);
    setEditLabel(i.label);
    setEditGroup(i.group_name ?? "");
  };

  const saveEdit = async (id: number) => {
    if (!editLabel.trim()) return;
    await update(id, editLabel.trim(), editGroup.trim() || null);
    setEditingId(null);
  };

  return (
    <div className="max-w-5xl">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Shelf</h2>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Simpan file dan shortcut penting. Drag-and-drop dari Explorer atau pilih file di bawah.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => pickFiles(groupInput.trim() || null)}
            className="flex items-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] px-3 py-1.5 text-xs font-medium text-white transition-colors"
          >
            <Plus size={13} /> Pilih File
          </button>
          <button
            onClick={() => pickFolder(groupInput.trim() || null)}
            className="flex items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-border)] hover:bg-[var(--color-bg-hover)] px-3 py-1.5 text-xs transition-colors"
          >
            <FolderPlus size={13} /> Pilih Folder
          </button>
        </div>
      </div>

      {/* Drop zone + group input */}
      <div
        onDragOver={(e) => e.preventDefault()}
        className={`mt-5 rounded-[var(--radius-xl)] border-2 border-dashed p-5 transition-colors ${
          dragOver
            ? "border-[var(--color-accent)] bg-[var(--color-accent)]/10"
            : "border-[var(--color-border)] bg-[var(--color-bg-secondary)]"
        }`}
      >
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-[var(--color-text-secondary)]">
            <FolderOpen size={18} className="text-[var(--color-accent)]" />
            <span>
              Lepaskan file atau folder di mana saja pada jendela ini untuk menambahkannya ke Shelf.
            </span>
          </div>

          <div className="flex items-center gap-2">
            <input
              value={groupInput}
              onChange={(e) => setGroupInput(e.target.value)}
              placeholder="Grup untuk item baru (opsional)"
              className="w-52 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] px-3 py-1.5 text-xs outline-none focus:border-[var(--color-accent)]"
            />
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="mt-3 rounded-[var(--radius-md)] border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/10 px-3 py-2 text-xs text-[var(--color-danger)] flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)}>
            <X size={13} />
          </button>
        </div>
      )}

      {/* Group filter */}
      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        <button
          onClick={() => setActiveGroup("")}
          className={`px-3 py-1.5 rounded-[var(--radius-md)] text-xs transition-colors ${
            activeGroup === ""
              ? "bg-[var(--color-bg-tertiary)] text-[var(--color-text-primary)]"
              : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-secondary)]"
          }`}
        >
          Semua ({items.length})
        </button>
        <button
          onClick={() => setActiveGroup("__none__")}
          className={`px-3 py-1.5 rounded-[var(--radius-md)] text-xs transition-colors ${
            activeGroup === "__none__"
              ? "bg-[var(--color-bg-tertiary)] text-[var(--color-text-primary)]"
              : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-secondary)]"
          }`}
        >
          Tanpa grup ({items.filter((i) => !i.group_name).length})
        </button>
        {groups.map((g) => (
          <button
            key={g}
            onClick={() => setActiveGroup(g)}
            className={`px-3 py-1.5 rounded-[var(--radius-md)] text-xs transition-colors ${
              activeGroup === g
                ? "bg-[var(--color-bg-tertiary)] text-[var(--color-text-primary)]"
                : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-secondary)]"
            }`}
          >
            {g} ({items.filter((i) => i.group_name === g).length})
          </button>
        ))}
      </div>

      {/* Item list */}
      <div className="mt-4 space-y-5">
        {items.length === 0 && (
          <div className="rounded-[var(--radius-xl)] border border-dashed border-[var(--color-border)] p-10 text-center text-sm text-[var(--color-text-tertiary)]">
            Shelf masih kosong. Drag file dari Windows Explorer ke jendela ini atau klik “Pilih File”.
          </div>
        )}

        {grouped.map(([groupName, groupItems]) => (
          <div key={groupName}>
            <h3 className="text-xs uppercase tracking-wider text-[var(--color-text-tertiary)] mb-2">
              {groupName}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {groupItems.map((item) => {
                const isEditing = editingId === item.id;
                return (
                  <div
                    key={item.id}
                    className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-3.5 py-3 flex items-start gap-3"
                  >
                    <div className="w-9 h-9 rounded-[var(--radius-md)] bg-[var(--color-bg-tertiary)] flex items-center justify-center shrink-0 mt-0.5">
                      {item.is_dir ? (
                        <FolderOpen size={16} className="text-[var(--color-accent)]" />
                      ) : (
                        <ExternalLink size={15} className="text-[var(--color-text-secondary)]" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            value={editLabel}
                            onChange={(e) => setEditLabel(e.target.value)}
                            className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] px-2.5 py-1 text-xs outline-none focus:border-[var(--color-accent)]"
                          />
                          <input
                            value={editGroup}
                            onChange={(e) => setEditGroup(e.target.value)}
                            placeholder="Grup (kosongkan untuk tanpa grup)"
                            className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] px-2.5 py-1 text-xs outline-none focus:border-[var(--color-accent)]"
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => saveEdit(item.id)}
                              className="flex items-center gap-1 rounded-[var(--radius-md)] bg-[var(--color-accent)] px-2 py-1 text-[11px] text-white"
                            >
                              <Check size={11} /> Simpan
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              className="flex items-center gap-1 rounded-[var(--radius-md)] border border-[var(--color-border)] px-2 py-1 text-[11px]"
                            >
                              <X size={11} /> Batal
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-1.5">
                            <p className="text-sm font-medium truncate">{item.label}</p>
                            {!item.exists && (
                              <span
                                className="inline-flex items-center gap-1 text-[10px] text-[var(--color-warning)] shrink-0"
                                title="File atau folder tidak ditemukan"
                              >
                                <AlertTriangle size={11} /> hilang
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[var(--color-text-tertiary)] truncate mt-0.5 font-mono" title={item.path}>
                            {item.path}
                          </p>
                        </>
                      )}
                    </div>

                    {!isEditing && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => handleOpen(item.id)}
                          className="p-1.5 rounded-[var(--radius-md)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] transition-colors"
                          title="Buka file"
                        >
                          <ExternalLink size={14} />
                        </button>
                        <button
                          onClick={() => startEdit(item)}
                          className="p-1.5 rounded-[var(--radius-md)] text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] transition-colors"
                          title="Edit label/grup"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          onClick={() => remove(item.id)}
                          className="p-1.5 rounded-[var(--radius-md)] text-[var(--color-text-tertiary)] hover:text-[var(--color-danger)] hover:bg-[var(--color-bg-hover)] transition-colors"
                          title="Hapus dari Shelf"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}