import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, Info, AlertTriangle, X } from "lucide-react";
import { useToastStore } from "../stores/toastStore";

export default function ToastHost({ compact = false }: { compact?: boolean }) {
  const { toasts, dismiss } = useToastStore();

  return (
    <div
      className={`fixed z-50 pointer-events-none flex flex-col gap-2 ${
        compact
          ? "top-2 left-1/2 -translate-x-1/2 w-[92%]"
          : "bottom-6 right-6 w-80"
      }`}
    >
      <AnimatePresence>
        {toasts.map((t) => {
          const Icon =
            t.kind === "success"
              ? CheckCircle2
              : t.kind === "warning"
              ? AlertTriangle
              : Info;

          const accentColor =
            t.kind === "success"
              ? "var(--color-success)"
              : t.kind === "warning"
              ? "var(--color-warning)"
              : "var(--color-accent)";

          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.18 }}
              className="pointer-events-auto rounded-[var(--radius-lg)] border border-[var(--color-border-strong)] bg-[var(--color-bg-secondary)]/95 backdrop-blur-md text-[var(--color-text-primary)] shadow-lg px-3.5 py-3 flex items-start gap-2.5"
              style={{ boxShadow: "var(--shadow-panel)" }}
            >
              <Icon
                size={16}
                style={{ color: accentColor }}
                className="shrink-0 mt-0.5"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium leading-tight">{t.title}</p>
                {t.message && (
                  <p className="text-[11px] text-[var(--color-text-secondary)] mt-0.5 leading-snug">
                    {t.message}
                  </p>
                )}
              </div>
              <button
                onClick={() => dismiss(t.id)}
                className="text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] p-0.5 shrink-0 transition-colors"
              >
                <X size={13} />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}