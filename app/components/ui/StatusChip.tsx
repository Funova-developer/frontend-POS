import { ReactNode } from "react";

export type ChipTone = "neutral" | "success" | "warning" | "danger" | "info";

/** Small coloured label for a status (Active, Disabled, Pending ...). Colour is never the only signal: the text always says it. */
export default function StatusChip({
  tone = "neutral",
  dot = true,
  children,
}: {
  tone?: ChipTone;
  dot?: boolean;
  children: ReactNode;
}) {
  return (
    <span className={`fv-chip ${tone !== "neutral" ? `fv-chip-${tone}` : ""}`}>
      {dot && <span className="fv-chip-dot" aria-hidden="true" />}
      {children}
    </span>
  );
}
