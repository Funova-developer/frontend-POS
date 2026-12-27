import type { Account, BlindCount, CashSettings, EntryKind, OpeningPolicy, VarianceAction } from "./api/cashApi";
import { formatRupees } from "./money.ts";

/** Words for the cash screens. Plain English a shopkeeper reads in one go; no database words, no codes. */

export const ACCOUNT_NAME: Record<Account, string> = { main: "Safe", petty: "Petty box" };

/** Every kind of line in the cash history, as the person reads it. */
export const ENTRY_TEXT: Record<EntryKind, string> = {
  cash_in: "Cash added", cash_out: "Cash taken out", bank_deposit: "Deposited in the bank", bank_withdrawal: "Taken from the bank", transfer_out: "Moved out", transfer_in: "Moved in",
  float_out: "Float given to a drawer", shift_deposit: "Takings from a closed shift", drop: "Drop from a drawer", paid_in_from_safe: "Cash given to a drawer",
  handover_out: "Sent to another outlet", handover_in: "Received from another outlet", handover_cancel: "Sending cancelled, cash came back", count_adjustment: "Difference found at day close",
  adjustment: "Corrected by the owner", reversal: "Entry taken back", expense: "Expense paid", expense_void: "Expense cancelled",
};

/** Does this kind put cash into the box (true) or take it out (false)? The amount itself is signed by the server, so this is only for the arrow and colour when the sign is unclear. */
export const isIn = (amountPaise: number): boolean => amountPaise > 0;

/** "+₹500" or "-₹500". */
export function signedRupees(paise: number): string {
  if (paise === 0) return formatRupees(0);
  return `${paise > 0 ? "+" : "-"}${formatRupees(Math.abs(paise))}`;
}

export const OPENING_TEXT: Record<OpeningPolicy, { title: string; help: string }> = {
  manual: { title: "Cashier types it", help: "The cashier enters the opening cash. Nothing comes out of the safe. This is how most counters work today." },
  zero: { title: "Start from zero", help: "Every shift starts with an empty drawer. The cashier sees exactly what he sold. Change for customers must be given by a manager." },
  fixed_float: { title: "Fixed float from the safe", help: "A set amount is taken from the safe when a shift opens and goes back when it closes. Best control, recommended." },
  carry_over: { title: "Carry over from the last shift", help: "The next cashier counts what the last one left and starts with it. A different count needs a note." },
};
export const OPENING_ORDER: OpeningPolicy[] = ["fixed_float", "manual", "zero", "carry_over"];

export const BLIND_TEXT: Record<BlindCount, { title: string; help: string }> = {
  off: { title: "Off", help: "The cashier always sees how much the drawer should hold." },
  cashier: { title: "Hide from the cashier", help: "The cashier counts first and sees the expected cash only after he submits. Managers and the owner always see it." },
  everyone: { title: "Hide from everyone until counted", help: "Nobody sees the expected cash of an open shift until its count is in." },
};
export const VARIANCE_TEXT: Record<VarianceAction, { title: string; help: string }> = {
  none: { title: "Only record it", help: "A shortage or excess is saved on the shift. Nothing more is asked." },
  note: { title: "Ask for a note", help: "A difference above the limit cannot be closed without a written reason." },
  approval: { title: "Ask for a manager's approval", help: "A difference above the limit needs a manager to approve it first." },
};

/** One line that says what the outlet's rules are, for the top of the settings and for the cashier. */
export function rulesLine(s: CashSettings): string {
  const parts = [OPENING_TEXT[s.shift_opening].title, s.drawer_mode === "personal" ? "one drawer per cashier" : "drawers are shared"];
  if (s.blind_count !== "off") parts.push("blind count");
  if (s.variance_action !== "none") parts.push(`${s.variance_action === "approval" ? "approval" : "note"} above ${formatRupees(s.variance_tolerance_paise)}`);
  return parts.join(" · ");
}

/** A readable summary of what a cashier is told before closing. */
export function varianceVerdict(variancePaise: number, tolerancePaise: number): { tone: "success" | "warning" | "danger"; text: string } {
  if (variancePaise === 0) return { tone: "success", text: "The cash matches." };
  const abs = formatRupees(Math.abs(variancePaise));
  const within = Math.abs(variancePaise) <= tolerancePaise;
  const what = variancePaise < 0 ? `Short by ${abs}` : `Over by ${abs}`;
  return { tone: within ? "warning" : "danger", text: within ? `${what}. This is within the allowed difference.` : `${what}. This is above the allowed difference of ${formatRupees(tolerancePaise)}.` };
}

/** Counting the notes and coins. Keys are the note or coin value in rupees; the value is how many pieces. */
export const DENOMINATIONS = [2000, 500, 200, 100, 50, 20, 10, 5, 2, 1] as const;
export type Counts = Record<string, number>;
export function denominationTotalPaise(counts: Counts): number {
  let total = 0;
  for (const d of DENOMINATIONS) total += d * 100 * Math.max(0, Math.trunc(Number(counts[String(d)]) || 0));
  return total;
}
/** Keeps only the notes and coins that were counted, so the server stores a clean record. */
export function cleanCounts(counts: Counts): Counts {
  const out: Counts = {};
  for (const d of DENOMINATIONS) { const n = Math.max(0, Math.trunc(Number(counts[String(d)]) || 0)); if (n > 0) out[String(d)] = n; }
  return out;
}

/** A new random key for one cash action. Keep it until the action succeeds, so a retry is one entry. */
export const newKey = (): string => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

/** Shown on top of the screen: the outlet's business date as a person reads it. */
export function dayText(date: string): string {
  const d = new Date(`${date}T00:00:00`);
  if (Number.isNaN(d.getTime())) return date;
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

/** Today in the browser's own time as YYYY-MM-DD (for date pickers). */
export function todayYmd(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

const ERROR_TEXT: Record<string, string> = {
  NOT_ENOUGH_CASH: "There is not enough cash there for that.",
  PETTY_OFF: "This outlet does not use a petty box. The owner can turn it on in the cash settings.",
  DAY_CLOSED: "This day is closed. Only the owner can open it again.",
  DAY_NOT_CLOSED: "That day is not closed.",
  SHIFTS_OPEN: "Close every open shift first.",
  BILLS_OPEN: "Some bills are still open. Settle or cancel them first.",
  IDEMPOTENCY_KEY_REUSED: "That was already sent with different numbers. Close this window and start again.",
  ALREADY_REVERSED: "That entry was already taken back.",
  NOT_REVERSIBLE: "This entry is undone from the place it came from (the shift, the sending or the expense).",
  CASH_SETTINGS_CHANGED: "Somebody else changed these settings a moment ago. Reload to see them, then save again.",
  DRAWER_NOT_YOURS: "This drawer belongs to another cashier. Only the person who opened it, or a manager, can take cash on it.",
  SHIFT_NOT_YOURS: "This shift was opened by another cashier.",
  SHIFT_ALREADY_OPEN: "A shift is already open on this register.",
  REGISTER_BUSY: "Another shift is open on this register. Close it first.",
  SHIFT_ALREADY_CLOSED: "This shift is already closed.",
  SHIFT_NOT_CLOSED: "This shift is not closed.",
  SHIFT_REQUIRED: "Open a shift first to take cash.",
  OPENING_COUNT_REQUIRED: "Count the cash in the drawer before opening.",
  OPENING_NOTE_REQUIRED: "The count is different from what the last shift left. Write why.",
  OPENING_FIXED: "The opening cash is fixed by the outlet's rules.",
  DEPOSIT_FIXED: "What goes to the safe is fixed by the outlet's rules.",
  DENOMINATIONS_REQUIRED: "Count the notes and coins one by one. This outlet asks for it.",
  VARIANCE_NOTE_REQUIRED: "The cash is not what it should be. Write what happened.",
  RECOUNT_REASON_REQUIRED: "You already counted once. Write why you are counting again.",
  APPROVAL_REQUIRED: "A manager must approve this first.",
  HANDOVER_NOT_PENDING: "This cash was already received or taken back.",
  NOT_YOUR_HANDOVER: "Only the outlet that sent it can take it back, and only the outlet it was sent to can receive it.",
  MORE_THAN_SENT: "More cash than was sent cannot be received.",
  SHORTFALL_NOTE_REQUIRED: "Less than was sent arrived. Write what happened.",
};

/** A message a person can act on, from an error code the server sent. */
export function cashErrorText(code: string | undefined, fallback: string, details?: unknown): string {
  if (code === "NOT_ENOUGH_CASH") {
    const have = (details as { available_paise?: number; in_drawer_paise?: number } | undefined);
    const n = have?.available_paise ?? have?.in_drawer_paise;
    return typeof n === "number" ? `There is only ${formatRupees(n)} there. Take out less, or put cash in first.` : ERROR_TEXT.NOT_ENOUGH_CASH;
  }
  return (code && ERROR_TEXT[code]) || fallback || "Could not do that. Try again.";
}

/** Attention lines: how loud each kind is, for the icon colour. */
export const ATTENTION_TONE = { info: "info", warning: "warning", critical: "danger" } as const;
