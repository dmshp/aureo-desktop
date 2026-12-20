import { useEffect, useState } from "react";
import { ping, dbHealth } from "./lib/tauri";

interface Status {
  ping?: string;
  db?: string;
  err?: string;
}

export default function App() {
  const [status, setStatus] = useState<Status>({});

  useEffect(() => {
    (async () => {
      try {
        const p = await ping();
        const d = await dbHealth();
        setStatus({ ping: p, db: d });
      } catch (e) {
        setStatus({ err: String(e) });
      }
    })();
  }, []);

  return (
    <main className="min-h-screen bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] p-8">
      <h1 className="text-3xl font-semibold tracking-tight">Aureo</h1>
      <p className="text-sm text-[var(--color-text-secondary)] mt-1">
        Foundation check — Package 2
      </p>

      <div className="mt-8 max-w-md rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-4 text-sm space-y-1.5">
        <div className="flex justify-between">
          <span className="text-[var(--color-text-tertiary)]">ping</span>
          <span className="font-mono">{status.ping ?? "…"}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--color-text-tertiary)]">database</span>
          <span className="font-mono">{status.db ?? "…"}</span>
        </div>
        {status.err && (
          <div className="text-[var(--color-danger)] pt-1">error: {status.err}</div>
        )}
      </div>
    </main>
  );
}