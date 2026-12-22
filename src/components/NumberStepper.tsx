import { useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";

interface NumberStepperProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export default function NumberStepper({
  value,
  min,
  max,
  step = 1,
  suffix,
  disabled = false,
  onChange,
}: NumberStepperProps) {
  const [text, setText] = useState(String(value));
  const valueRef = useRef(value);

  const holdDelayRef = useRef<number | null>(null);
  const holdIntervalRef = useRef<number | null>(null);
  const holdingRef = useRef(false);
  const holdTickRef = useRef(0);

  useEffect(() => {
    valueRef.current = value;
    setText(String(value));
  }, [value]);

  const stopHold = () => {
    holdingRef.current = false;
    if (holdDelayRef.current !== null) {
      window.clearTimeout(holdDelayRef.current);
      holdDelayRef.current = null;
    }
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  };

  useEffect(() => () => stopHold(), []);

  const applyDelta = (delta: number): number => {
    const next = clamp(Math.round(valueRef.current + delta), min, max);
    if (next !== valueRef.current) {
      valueRef.current = next;
      setText(String(next));
      onChange(next);
    }
    return next;
  };

  const beginHold = (delta: number, e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    stopHold();
    holdingRef.current = true;
    holdTickRef.current = 0;

    const tick = () => {
      if (!holdingRef.current) return;
      const next = applyDelta(delta);
      holdTickRef.current += 1;

      if ((delta < 0 && next <= min) || (delta > 0 && next >= max)) {
        stopHold();
        return;
      }

      if (holdTickRef.current === 8 || holdTickRef.current === 20) {
        if (holdIntervalRef.current !== null) {
          window.clearInterval(holdIntervalRef.current);
          const speed = holdTickRef.current === 8 ? 45 : 25;
          holdIntervalRef.current = window.setInterval(tick, speed);
        }
      }
    };

    tick();

    holdDelayRef.current = window.setTimeout(() => {
      holdIntervalRef.current = window.setInterval(tick, 70);
    }, 450);

    const onRelease = () => stopHold();
    window.addEventListener("pointerup", onRelease, { once: true });
    window.addEventListener("pointercancel", onRelease, { once: true });
  };

  const commit = (n: number) => {
    const next = clamp(Math.round(n), min, max);
    valueRef.current = next;
    setText(String(next));
    if (next !== value) onChange(next);
  };

  const handleChange = (raw: string) => {
    const cleaned = raw.replace(/[^\d]/g, "");
    setText(cleaned);
    if (cleaned === "") return;
    const parsed = parseInt(cleaned, 10);
    if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
      valueRef.current = parsed;
      if (parsed !== value) onChange(parsed);
    }
  };

  const handleBlur = () => {
    if (text === "") {
      setText(String(value));
      return;
    }
    const parsed = parseInt(text, 10);
    if (!Number.isFinite(parsed)) {
      setText(String(value));
      return;
    }
    commit(parsed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;
    if (e.key === "ArrowUp") {
      e.preventDefault();
      applyDelta(step);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      applyDelta(-step);
    } else if (e.key === "Enter") {
      (e.target as HTMLInputElement).blur();
    }
  };

  return (
    <div className={`inline-flex items-center gap-1.5 ${disabled ? "opacity-50" : ""}`}>
      <div className="inline-flex items-center h-8 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg-tertiary)] overflow-hidden focus-within:border-[var(--color-accent)] focus-within:ring-2 focus-within:ring-[var(--color-accent)]/25 transition-all">
        <button
          type="button"
          onPointerDown={(e) => beginHold(-step, e)}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          onContextMenu={(e) => e.preventDefault()}
          disabled={disabled || value <= min}
          tabIndex={-1}
          aria-label="Kurangi"
          className="w-7 h-full flex items-center justify-center text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)] disabled:opacity-30 disabled:pointer-events-none transition-colors select-none touch-none"
        >
          <Minus size={12} />
        </button>

        <input
          type="text"
          inputMode="numeric"
          value={text}
          disabled={disabled}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          className="w-14 h-full bg-transparent text-center text-xs font-mono tabular-nums text-[var(--color-text-primary)] outline-none border-x border-[var(--color-border)]"
        />

        <button
          type="button"
          onPointerDown={(e) => beginHold(step, e)}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          onContextMenu={(e) => e.preventDefault()}
          disabled={disabled || value >= max}
          tabIndex={-1}
          aria-label="Tambah"
          className="w-7 h-full flex items-center justify-center text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)] disabled:opacity-30 disabled:pointer-events-none transition-colors select-none touch-none"
        >
          <Plus size={12} />
        </button>
      </div>

      {suffix && (
        <span className="text-xs text-[var(--color-text-tertiary)] min-w-[14px]">
          {suffix}
        </span>
      )}
    </div>
  );
}