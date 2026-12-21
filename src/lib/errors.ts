import { useToastStore } from "../stores/toastStore";

export function errorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

/**
 * Laporkan error aksi pengguna: log ke console + tampilkan toast.
 * Jangan dipakai untuk kegagalan background yang bisa memicu spam.
 */
export function reportError(context: string, err: unknown) {
  console.error(`[aureo] ${context}:`, err);
  useToastStore.getState().push({
    title: context,
    message: errorMessage(err),
    kind: "warning",
  });
}