import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { useTodoStore } from "../../stores/todoStore";
import { useSettingsStore } from "../../stores/settingsStore";

const PRIORITY_DOT = ["#8b86a8", "#d99a2b", "#e05d6f"]

export default function TodoNotchTab() {
  const { todos, create, toggle } = useTodoStore();
  const isLight = useSettingsStore((s) => s.settings.theme === "light");
  const [quickTitle, setQuickTitle] = useState("");

  const active = todos.filter((t) => !t.done);
  const doneCount = todos.filter((t) => t.done).length;

  const borderColor = isLight
    ? "rgba(0, 16, 91, 0.12)"
    : "rgba(201, 181, 224, 0.14)";
  const mutedBg = isLight
    ? "rgba(0, 16, 91, 0.05)"
    : "rgba(201, 181, 224, 0.08)";
  const inputBg = isLight
    ? "rgba(0, 16, 91, 0.04)"
    : "rgba(201, 181, 224, 0.07)";

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    await create({ title: quickTitle.trim() });
    setQuickTitle("");
  };

  return (
    <div className="h-full flex flex-col gap-1.5 min-h-0">
      <form onSubmit={handleQuickAdd} className="flex gap-1.5 shrink-0">
        <input
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder="Tambah tugas cepat…"
          style={{ backgroundColor: inputBg, borderColor }}
          className="flex-1 rounded-md border px-2 py-1 text-[11px] outline-none focus:border-[var(--color-accent)]"
        />
        <button
          type="submit"
          disabled={!quickTitle.trim()}
          style={{ backgroundColor: "var(--color-accent)" }}
          className="flex items-center justify-center w-7 rounded-md text-white disabled:opacity-40"
        >
          <Plus size={13} />
        </button>
      </form>

      <div className="flex-1 overflow-y-auto space-y-1 pr-0.5 min-h-0">
        {active.length === 0 && (
          <p className="text-[11px] opacity-50 py-2 text-center">
            Semua tugas selesai 🎉
          </p>
        )}

        {active.slice(0, 3).map((t) => (
          <div
            key={t.id}
            style={{ backgroundColor: mutedBg }}
            className="flex items-center gap-2 px-2 py-1.5 rounded-md"
          >
            <button
              onClick={() => toggle(t.id, true)}
              style={{ borderColor }}
              className="w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 hover:border-[var(--color-accent)]"
              title="Tandai selesai"
            >
              <Check size={9} className="opacity-0 hover:opacity-100" />
            </button>
            <span className="text-[11px] truncate flex-1">{t.title}</span>
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: PRIORITY_DOT[t.priority] ?? PRIORITY_DOT[0] }}
            />
          </div>
        ))}

        {active.length > 3 && (
          <p className="text-[10px] opacity-45 text-center pt-0.5">
            +{active.length - 3} tugas lainnya
          </p>
        )}
      </div>

      <div className="text-[10px] opacity-50 flex justify-between shrink-0">
        <span>{active.length} aktif</span>
        <span>{doneCount} selesai</span>
      </div>
    </div>
  );
}