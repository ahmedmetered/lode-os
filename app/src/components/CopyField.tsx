"use client";
import { useState } from "react";

/** A read-only value with a Copy button (calendar address, extension code). */
export default function CopyField({ value, label, copy, copied }: { value: string; label: string; copy: string; copied: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <label className="field flex-1">{label}
        <input className="input num" readOnly value={value} onFocus={(e) => e.currentTarget.select()} />
      </label>
      <button type="button" className="btn" aria-live="polite"
        onClick={() => navigator.clipboard.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 2000); })}>
        {done ? copied : copy}
      </button>
    </div>
  );
}
