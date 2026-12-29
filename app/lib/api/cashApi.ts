import { coreRequest } from "../coreApiClient";

/**
 * The cash book of an outlet: the safe, the petty box, every drawer, cash sent between outlets, the day close and the owner's rules.
 * Money is whole paise. Every write takes a `key`: the same key sent twice makes ONE entry, so a retry after a bad network never doubles money.
 */

export type Account = "main" | "petty";
export type DrawerMode = "shared" | "personal";
export type OpeningPolicy = "manual" | "zero" | "fixed_float" | "carry_over";
export type BlindCount = "off" | "cashier" | "everyone";
export type VarianceAction = "none" | "note" | "approval";
export type EntryKind =
  | "cash_in" | "cash_out" | "bank_deposit" | "bank_withdrawal" | "transfer_out" | "transfer_in" | "float_out" | "shift_deposit" | "drop" | "paid_in_from_safe"
  | "handover_out" | "handover_in" | "handover_cancel" | "count_adjustment" | "adjustment" | "reversal" | "expense" | "expense_void";
export type Paged<T> = { data: T[]; meta: { page: number; limit: number; total: number; pages: number } };

export interface CashSettings {
  drawer_mode: DrawerMode; shift_opening: OpeningPolicy; float_paise: number; petty_enabled: boolean; petty_target_paise: number; petty_low_paise: number;
  blind_count: BlindCount; require_denominations: boolean; variance_tolerance_paise: number; variance_action: VarianceAction; paid_out_limit_paise: number;
  drop_alert_paise: number; day_close_needs_settled_bills: boolean;
  /** Close forgotten counters and the day by itself at `auto_close_time` (outlet clock, HH:MM). */
  auto_close_enabled: boolean; auto_close_time: string;
}
export interface SettingsDoc { version: number; settings: CashSettings; updated_at: string | null; changed_by_name: string | null; reason: string | null }
export interface SettingsVersion { version: number; settings: CashSettings; reason: string | null; changed_by_name: string | null; created_at: string }
/** What a cashier needs to know before opening or closing a shift (GET /till/rules). */
export interface TillRules {
  version: number; drawer_mode: DrawerMode; shift_opening: OpeningPolicy; float_paise: number; blind_count: BlindCount; require_denominations: boolean;
  variance_tolerance_paise: number; variance_action: VarianceAction; paid_out_limit_paise: number; petty_enabled: boolean;
}

export interface Entry {
  id: string; account: Account; seq: number; kind: EntryKind; kind_label: string; amount_paise: number; balance_after_paise: number; business_date: string; reason: string;
  reference: string | null; shift_id: string | null; source_type: string | null; source_id: string | null; other_outlet_name: string | null; reverses_id: string | null;
  approval_id: string | null; created_by: string; created_by_name: string | null; created_at: string;
}
export interface VerifyRow { account: Account; entries: number; ok: boolean; first_bad_seq: number | null; problem: string | null; balance_paise: number }

export interface Handover {
  id: string; from_outlet_id: string; from_outlet_name: string | null; to_outlet_id: string; to_outlet_name: string | null; amount_paise: number; status: "pending" | "received" | "cancelled";
  note: string; received_paise: number | null; shortfall_paise: number | null; receive_note: string | null; cancel_reason: string | null; created_by_name: string | null; created_at: string;
  received_by_name: string | null; received_at: string | null; cancelled_by_name: string | null; cancelled_at: string | null;
}
export interface AutoRun { business_date: string; ran_at: string; shifts_closed: number; moved_to_safe_paise: number; cash_day_closed: boolean; sales_day_closed: boolean; problem: string | null }
export interface Drawer {
  shift_id: string; business_date: string; forgotten: boolean; auto_close_at: string | null; register_id: string; register_name: string; cashier_id: string; cashier_name: string | null; opened_at: string; opening_cash_paise: number;
  expected_cash_paise: number; sales_total_paise: number; cash_taken_paise: number; counted_paise: number | null;
}
export interface Attention { code: string; severity: "info" | "warning" | "critical"; text: string; shift_id?: string }
export interface DayHead { status: "open" | "closed"; closed_at: string | null; closed_by_name: string | null; reopen_count: number }
export interface Overview {
  business_date: string; settings_version: number; settings: CashSettings; main_paise: number; petty_paise: number; in_drawers_paise: number; today_came_in_paise: number; today_went_out_paise: number;
  day: DayHead; auto_close: { enabled: boolean; time: string; next_at: string | null; last_run: AutoRun | null }; drawers: Drawer[]; incoming_handovers: Handover[]; outgoing_handovers: Handover[]; attention: Attention[];
  can: { see_expected: boolean; move: boolean; handover: boolean; adjust: boolean; settings: boolean };
}
export interface OutletLine {
  outlet_id: string; name: string; code: string | null; business_date: string; main_paise: number; petty_paise: number; in_drawers_paise: number; open_shifts: number;
  day_status: "open" | "closed"; handovers_waiting: number; on_the_way_paise: number;
  forgotten_shifts: number; today_came_in_paise: number; today_went_out_paise: number; auto_close_enabled: boolean;
}
export interface AllOutlets { outlets: OutletLine[]; total_main_paise: number; total_petty_paise: number; total_in_drawers_paise: number; total_on_the_way_paise: number;
  total_forgotten_shifts: number; total_today_came_in_paise: number; total_today_went_out_paise: number }

export interface DayDoc {
  business_date: string; status: "open" | "closed"; opening_main_paise: number; opening_petty_paise: number; book_main_paise: number | null; book_petty_paise: number | null;
  counted_main_paise: number | null; counted_petty_paise: number | null; variance_main_paise: number | null; variance_petty_paise: number | null; note: string | null; closed_by_name: string | null;
  closed_at: string | null; reopen_count: number; auto_closed: boolean; book_now_main_paise: number; book_now_petty_paise: number; came_in_paise: number; went_out_paise: number; entries: number;
  shifts_open: number; shifts_closed: number; shifts_with_difference: number; events: Array<{ kind: "closed" | "reopened"; reason: string | null; by_name: string | null; at: string }>;
}

export type Method = "cash" | "card" | "upi" | "wallet" | "store_credit" | "other";
export interface ShiftRow {
  id: string; outlet_id: string; register_id: string; register_name?: string | null; user_id: string; user_name: string | null; opened_at: string; closed_at: string | null; note: string | null;
  denominations: Record<string, number> | null; closed_by: string | null; closed_by_name: string | null; opening_cash_paise: number; closing_cash_paise: number | null;
  expected_cash_paise: number | null; business_date: string | null; settings_version: number; opening_source: "manual" | "zero" | "float" | "carry"; opening_expected_paise: number | null;
  opening_variance_paise: number; opening_note: string | null; deposited_paise: number | null; retained_paise: number; variance_paise: number | null; variance_note: string | null;
  variance_approval_id: string | null; forced_close: boolean; auto_closed: boolean; reopen_count: number; last_reopened_at: string | null; last_reopened_by_name: string | null; last_reopen_reason: string | null;
  sales_total_paise: number; order_count: number; change_given_paise: number | null; paid_in_paise: number; paid_out_paise: number; drops_paise: number; expenses_paise: number;
  by_method: Array<{ method: Method; taken_paise: number | null; refunded_paise: number | null; count: number }>; blind: boolean; drop_suggested: boolean;
  /** Only after a close. */
  difference_paise?: number; unpaid_bills?: number; within_tolerance?: boolean; needs?: "nothing" | "note" | "approval";
}
export interface CountResult { attempt: number; counted_paise: number; expected_cash_paise: number; variance_paise: number; within_tolerance: boolean; needs: "nothing" | "note" | "approval" }
export interface ShiftCount { id: string; attempt: number; counted_paise: number; denominations: Record<string, number> | null; reason: string | null; is_close: boolean; counted_by_name: string | null; created_at: string }
/** One shift with everything that happened on it. `counts` and `movements` are empty while a blind count hides them. */
export interface ShiftDetail extends ShiftRow { register_name: string | null; counts: ShiftCount[]; movements: ShiftMovement[]; ledger: Entry[] }
export interface ShiftMovement { id: string; shift_id: string; kind: "paid_in" | "paid_out" | "drop" | "expense"; amount_paise: number; reason: string; account: Account | null; ledger_id: string | null; approval_id: string | null; created_by_name: string | null; created_at: string }

export type BookBox = "safe" | "petty" | "counter";
export type BookGroup = "sales" | "expenses" | "bank" | "moves" | "handovers" | "corrections" | "other";
/** One line of the cash book: a cash sale, an expense, a bank deposit... `effect` says if it is money in, money out, or only moved between boxes. */
export interface BookLine {
  id: string; at: string; business_date: string | null; box: BookBox; group: BookGroup; kind: string; title: string; detail: string | null; amount_paise: number; effect: "in" | "out" | "inside";
  balance_after_paise: number | null; by_name: string | null; register_name: string | null; shift_id: string | null; bill: { order_id: string; bill_number: string | null } | null; reference: string | null;
  ledger_id: string | null; can_reverse: boolean; reverses_id: string | null; reversed: boolean; reversal: boolean;
  expense?: { id: string; no: number; label: string; description: string | null; category: string; paid_to: string | null; bill_number: string | null; status: "posted" | "voided"; files: number } | null;
}
export interface BookPage {
  data: BookLine[]; summary: { came_in_paise: number; went_out_paise: number; moved_inside_paise: number; cash_sales_paise: number; lines: number; by_group: Array<{ group: BookGroup; in_paise: number; out_paise: number; lines: number }> };
  meta: { page: number; limit: number; total: number; pages: number; window_limited: boolean };
}
export type BookQuery = { page?: number; limit?: number; from?: string; to?: string; box?: BookBox; group?: BookGroup; person?: string; search?: string };
export interface CloseShiftIn { closing_cash_paise?: number; denominations?: Record<string, number>; note?: string; reason?: string; deposit_paise?: number }

export type MoveIn = { account: Account; amount_paise: number; reason: string; reference?: string };
export interface SettingsIn extends CashSettings { expected_version: number; reason?: string }

export const makeCashApi = (outletId: string | null) => {
  const o = { outletId };
  /** Writes carry the key twice: as the header (replay protection) and in the body (kept on the entry). */
  const w = <T,>(path: string, body: Record<string, unknown>, key: string, method: "POST" | "PUT" = "POST") =>
    coreRequest<T>(path, { ...o, method, body: { ...body, idempotency_key: key }, idempotencyKey: key });
  return {
    overview: () => coreRequest<Overview>("/cash/overview", o),
    ledger: (q: { page?: number; limit?: number; account?: Account; kind?: string; from?: string; to?: string; shift_id?: string } = {}) =>
      coreRequest<Paged<Entry>>("/cash/ledger", { ...o, query: { limit: 30, ...q } }),
    book: (q: BookQuery = {}) => coreRequest<BookPage>("/cash/book", { ...o, query: { limit: 30, ...q } }),
    verify: () => coreRequest<VerifyRow[]>("/cash/verify", o),
    add: (b: MoveIn, key: string) => w<Entry>("/cash/add", b, key),
    takeOut: (b: MoveIn, key: string) => w<Entry>("/cash/take-out", b, key),
    bank: (b: MoveIn & { direction: "deposit" | "withdrawal" }, key: string) => w<Entry>("/cash/bank", b, key),
    transfer: (b: { from: Account; amount_paise: number; reason: string }, key: string) => w<{ out: Entry; in: Entry }>("/cash/transfer", b, key),
    adjust: (b: { account: Account; amount_paise: number; reason: string }, key: string) => w<Entry>("/cash/adjust", b, key),
    reverse: (id: string, reason: string) => coreRequest<Entry>(`/cash/ledger/${id}/reverse`, { ...o, method: "POST", body: { reason } }),
    settings: () => coreRequest<SettingsDoc>("/cash/settings", o),
    settingsHistory: () => coreRequest<SettingsVersion[]>("/cash/settings/history", o),
    saveSettings: (b: SettingsIn) => coreRequest<SettingsDoc>("/cash/settings", { ...o, method: "PUT", body: b }),
    handoverTargets: () => coreRequest<Array<{ id: string; name: string; code: string | null }>>("/cash/handover-targets", o),
    handovers: (q: { status?: string; page?: number; limit?: number } = {}) => coreRequest<Paged<Handover>>("/cash/handovers", { ...o, query: { limit: 20, ...q } }),
    sendHandover: (b: { to_outlet_id: string; amount_paise: number; note: string }, key: string) => w<Handover>("/cash/handovers", b, key),
    receiveHandover: (id: string, b: { received_paise: number; note?: string }) => coreRequest<Handover>(`/cash/handovers/${id}/receive`, { ...o, method: "POST", body: b }),
    cancelHandover: (id: string, reason: string) => coreRequest<Handover>(`/cash/handovers/${id}/cancel`, { ...o, method: "POST", body: { reason } }),
    day: (business_date?: string) => coreRequest<DayDoc>("/cash/day", { ...o, query: business_date ? { business_date } : undefined }),
    closeDay: (b: { business_date?: string; counted_main_paise: number; counted_petty_paise?: number; denominations?: { main?: Record<string, number>; petty?: Record<string, number> }; note?: string }) =>
      coreRequest<DayDoc>("/cash/day/close", { ...o, method: "POST", body: b }),
    reopenDay: (date: string, reason: string) => coreRequest<DayDoc>(`/cash/day/${date}/reopen`, { ...o, method: "POST", body: { reason } }),
    shifts: (q: { page?: number; limit?: number; status?: string; from?: string; to?: string; user_id?: string; register_id?: string; with_difference?: boolean } = {}) =>
      coreRequest<Paged<ShiftRow>>("/till/shifts", { ...o, query: { limit: 20, ...q } }),
    shift: (id: string) => coreRequest<ShiftDetail>(`/till/shifts/${id}`, o),
    shiftMovements: (id: string) => coreRequest<ShiftMovement[]>(`/till/shifts/${id}/cash-movements`, o),
    closeShift: (id: string, b: CloseShiftIn) => coreRequest<ShiftRow>(`/till/shifts/${id}/close`, { ...o, method: "POST", body: b }),
    registers: () => coreRequest<Array<{ id: string; name: string; is_active: boolean }>>("/till/registers", o),
    reopenShift: (id: string, reason: string) => coreRequest<ShiftRow>(`/till/shifts/${id}/reopen`, { ...o, method: "POST", body: { reason } }),
  };
};
export type CashApi = ReturnType<typeof makeCashApi>;

/** The owner's list: every outlet the person may see. No outlet header, it is across outlets. */
export const cashOutlets = () => coreRequest<AllOutlets>("/cash/outlets");
/** What a cashier needs to open and close a shift at this outlet. */
export const tillRules = (outletId: string | null) => coreRequest<TillRules>("/till/rules", { outletId });
