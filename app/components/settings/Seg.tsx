"use client";

/** A small row of choices where exactly one is picked (like Light / Dark). Keyboard: arrow keys move, Tab leaves. */
export default function Seg<T extends string>({ value, onChange, options, label, disabled }: {
  value: T; onChange: (v: T) => void; options: { id: T; name: string; hint?: string }[]; label: string; disabled?: boolean;
}) {
  return (
    <div className="df-seg-group" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          title={o.hint}
          disabled={disabled}
          tabIndex={value === o.id ? 0 : -1}
          className={`df-seg-btn ${value === o.id ? "active" : ""}`}
          onClick={() => onChange(o.id)}
          onKeyDown={(e) => {
            const i = options.findIndex((x) => x.id === value);
            const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
            if (!step) return;
            e.preventDefault();
            const next = options[(i + step + options.length) % options.length];
            onChange(next.id);
            (e.currentTarget.parentElement?.querySelectorAll("button")[options.indexOf(next)] as HTMLElement | undefined)?.focus();
          }}
        >
          {o.name}
        </button>
      ))}
    </div>
  );
}
