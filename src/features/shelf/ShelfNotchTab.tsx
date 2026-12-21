import { useRef } from "react";
import { FolderOpen, Plus, ExternalLink, Trash2 } from "lucide-react";
import { useShelfStore } from "../../stores/shelfStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { shelfStartDrag, type ShelfItem } from "../../lib/shelf";
import { reportError } from "../../lib/errors";

export default function ShelfNotchTab() {
  const { items, pickFiles, remove, open } = useShelfStore();
  const isLight = useSettingsStore((s) => s.settings.theme === "light");
  const dragStateRef = useRef<{ x: number; y: number; started: boolean } | null>(null);

  const handleItemPointerDown = (e: React.PointerEvent, item: ShelfItem) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest("button") || target.closest("input")) return;

    dragStateRef.current = { x: e.clientX, y: e.clientY, started: false };

    const onMove = (ev: PointerEvent) => {
      const st = dragStateRef.current;
      if (!st || st.started) return;
      if (Math.hypot(ev.clientX - st.x, ev.clientY - st.y) > 5) {
        st.started = true;
        shelfStartDrag([item.path]).catch((err) =>
          reportError("Gagal memulai drag", err)
        );
        cleanup();
      }
    };

    const onUp = () => cleanup();

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      dragStateRef.current = null;
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const borderColor = isLight
    ? "rgba(0, 16, 91, 0.12)"
    : "rgba(201, 181, 224, 0.14)";
  const mutedBg = isLight
    ? "rgba(0, 16, 91, 0.05)"
    : "rgba(201, 181, 224, 0.08)";

  return (
    <div className="h-full flex flex-col gap-1.5 min-h-0">
      <div className="flex items-center justify-between shrink-0">
        <span className="text-[10px] uppercase tracking-wider opacity-50">
          Shelf · {items.length} item
        </span>
        <button
          onClick={() => pickFiles(null).catch(() => {})}
          style={{ backgroundColor: mutedBg, borderColor }}
          className="flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] opacity-80 hover:opacity-100"
        >
          <Plus size={11} /> Tambah
        </button>
      </div>

      <div className="flex-1 overflow-y-auto space-y-1 pr-0.5 min-h-0">
        {items.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center opacity-55 py-2">
            <FolderOpen size={18} className="mb-1" />
            <p className="text-[11px]">Shelf kosong</p>
            <p className="text-[10px] opacity-75">
              Drop file ke sini atau klik Tambah
            </p>
          </div>
        )}

        {items.slice(0, 6).map((item) => (
          <div
            key={item.id}
            onPointerDown={(e) => handleItemPointerDown(e, item)}
            style={{ backgroundColor: mutedBg, borderColor }}
            className="flex items-center gap-2 px-2 py-1.5 rounded-md border cursor-grab active:cursor-grabbing select-none"
          >
            <FolderOpen size={12} className="opacity-65 shrink-0" />
            <button
              onClick={() => open(item.id).catch(() => {})}
              className="flex-1 text-left text-[11px] truncate hover:underline"
              title={item.path}
            >
              {item.label}
              {!item.exists ? " (hilang)" : ""}
            </button>
            <button
              onClick={() => open(item.id).catch(() => {})}
              className="p-0.5 opacity-60 hover:opacity-100 shrink-0"
              title="Buka"
            >
              <ExternalLink size={11} />
            </button>
            <button
              onClick={() => remove(item.id)}
              className="p-0.5 opacity-60 hover:opacity-100 shrink-0"
              title="Hapus"
            >
              <Trash2 size={11} />
            </button>
          </div>
        ))}

        {items.length > 6 && (
          <p className="text-[10px] opacity-45 text-center pt-0.5">
            +{items.length - 6} item lainnya
          </p>
        )}
      </div>
    </div>
  );
}