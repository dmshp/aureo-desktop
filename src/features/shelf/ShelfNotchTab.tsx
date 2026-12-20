import { useEffect } from "react";
// import { getCurrentWebview } from "@tauri-apps/api/webview";
import { FolderOpen, Plus, ExternalLink, Trash2 } from "lucide-react";
import { useShelfStore } from "../../stores/shelfStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

export default function ShelfNotchTab() {
  const { items, addPaths, pickFiles, remove, open } = useShelfStore();
  const isLight = useSettingsStore((s) => s.settings.theme === "light");

  useEffect(() => {
    let unlisten: (() => void) | null = null;
    getCurrentWebviewWindow()
  .onDragDropEvent((event) => {
    if (event.payload.type === "drop") {
      const paths = event.payload.paths ?? [];
      if (paths.length > 0) {
        addPaths(paths, null).catch(() => {});
      }
    }
  })
  .then((fn) => {
    unlisten = fn;
  })
  .catch((e) => console.error("notch drag-drop listener failed:", e));
    return () => {
      if (unlisten) unlisten();
    };
  }, [addPaths]);

  const borderColor = isLight ? "rgba(0,0,0,0.12)" : "rgba(255,255,255,0.12)";
  const mutedBg = isLight ? "rgba(0,0,0,0.05)" : "rgba(255,255,255,0.07)";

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
            <p className="text-[10px] opacity-75">Drop file ke sini atau klik Tambah</p>
          </div>
        )}

        {items.slice(0, 6).map((item) => (
          <div
            key={item.id}
            style={{ backgroundColor: mutedBg, borderColor }}
            className="flex items-center gap-2 px-2 py-1.5 rounded-md border"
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