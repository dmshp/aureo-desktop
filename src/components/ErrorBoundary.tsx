import React from "react";
import { isNotchWindow } from "../lib/window";

interface Props {
  children: React.ReactNode;
  label?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export default class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(
      "[aureo][ErrorBoundary]",
      this.props.label ?? "unknown",
      error,
      info
    );
  }

  private handleReload = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  private handleCopy = () => {
    const text = `${this.props.label ?? "Aureo"}: ${
      this.state.error?.message ?? "Unknown error"
    }\n${this.state.error?.stack ?? ""}`;
    try {
      void navigator.clipboard?.writeText(text).catch(() => {});
    } catch {
      // abaikan
    }
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    // Notch window kecil: fallback pill minimal agar tetap bisa reload
    if (isNotchWindow()) {
      return (
        <div className="w-full h-full flex items-center justify-center p-1">
          <button
            type="button"
            onClick={this.handleReload}
            title={this.state.error?.message}
            className="w-full h-full rounded-full bg-[#121212]/95 border border-white/10 text-white text-[11px] px-3 flex items-center justify-between"
          >
            <span>⚠ Aureo error</span>
            <span className="opacity-70">Reload</span>
          </button>
        </div>
      );
    }

    const errorText = this.state.error?.message ?? "Unknown error";

    return (
      <div className="min-h-screen bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] p-8 flex items-center justify-center">
        <div className="max-w-lg w-full rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-6">
          <h1 className="text-lg font-semibold">Terjadi kesalahan tampilan</h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            {this.props.label
              ? `Bagian: ${this.props.label}`
              : "Aureo mengalami error saat merender UI."}
          </p>

          <pre className="mt-4 max-h-40 overflow-auto rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] p-3 text-[11px] font-mono whitespace-pre-wrap break-words">
            {errorText}
          </pre>

          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={this.handleReload}
              className="rounded-[var(--radius-md)] bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] px-3 py-1.5 text-xs font-medium text-white transition-colors"
            >
              Reload UI
            </button>
            <button
              type="button"
              onClick={this.handleCopy}
              className="rounded-[var(--radius-md)] border border-[var(--color-border)] hover:bg-[var(--color-bg-hover)] px-3 py-1.5 text-xs transition-colors"
            >
              Salin error
            </button>
          </div>

          <p className="text-[11px] text-[var(--color-text-tertiary)] mt-3">
            Data Anda di SQLite tidak terhapus. Jika masalah berulang, buka
            Settings → Data & Backup.
          </p>
        </div>
      </div>
    );
  }
}