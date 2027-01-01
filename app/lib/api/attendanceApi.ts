import { ApiError } from "../apiClient";
import { CORE_API_BASE_URL, coreBlob, coreRequest } from "../coreApiClient";

/**
 * Attendance of the staff of one outlet: who came, who did not, and how the punches are taken.
 * Times travel as ISO text; the outlet's own clock is used for "in" and "out" typed by a manager (HH:MM).
 */

export type DayStatus =
  | "present" | "half_day" | "absent" | "incomplete" | "week_off" | "holiday" | "on_duty"
  | "leave_paid" | "leave_sick" | "leave_casual" | "leave_unpaid";
/** The statuses a manager may set by hand ("incomplete" only ever comes from the punches). */
export type SettableStatus = Exclude<DayStatus, "incomplete">;
export type DayState = "recorded" | "pending" | "not_in_yet" | "working" | "derived" | "upcoming" | "not_applicable";
export type Direction = "in" | "out";
export type Source = "manual" | "kiosk" | "qr" | "self" | "device" | "import";
export type StaffStatus = "active" | "disabled" | "left";
export type SelfieMode = "off" | "optional" | "required";

export interface Settings {
  outlet_id: string; allow_kiosk: boolean; allow_qr: boolean; allow_self: boolean; self_needs_qr: boolean; allow_device: boolean; feat_overview: boolean; feat_reports: boolean; feat_requests: boolean; feat_punches: boolean; feat_payroll: boolean; selfie_mode: SelfieMode;
  geo_required: boolean; geo_lat: number | null; geo_lng: number | null; geo_radius_m: number; qr_rotate_seconds: number; full_day_minutes: number; half_day_minutes: number;
  overtime_after_minutes: number; overtime_on: boolean; grace_late_minutes: number; grace_early_minutes: number; double_punch_minutes: number; edit_window_days: number;
  weekly_off: number[]; leave_paid_days: number; leave_sick_days: number; leave_casual_days: number; revision: number; updated_at: string | null; updated_by_name: string | null;
}
export type SettingsPatch = Partial<Omit<Settings, "outlet_id" | "revision" | "updated_at" | "updated_by_name">>;

export interface Shift {
  id: string; name: string; start_time: string; end_time: string; crosses_midnight: boolean; break_minutes: number; grace_late_minutes: number | null; grace_early_minutes: number | null;
  full_day_minutes: number | null; half_day_minutes: number | null; overtime_after_minutes: number | null; is_active: boolean; staff_count: number;
}
export interface ShiftIn { name: string; start_time: string; end_time: string; break_minutes: number }
export interface Holiday { id: string; holiday_date: string; name: string; scope: "outlet" | "business"; created_by_name: string | null }
export interface Qr { token: string; url: string | null; rotates_every_seconds: number | null; enabled: boolean }
export interface Device {
  id: string; name: string; key_prefix: string; is_active: boolean; last_seen_at: string | null; clock_skew_seconds: number | null; revoked_at: string | null; created_at: string; created_by_name: string | null;
}
export interface DeviceCreated extends Device { key: string; note: string }

export interface Staff {
  id: string; code: string; name: string; phone: string | null; designation: string | null; department: string | null; outlet_id: string; joining_date: string; outlet_since: string;
  leaving_date: string | null; status: StaffStatus; left_reason: string | null; weekly_off: number[]; shift_id: string | null; device_user_id: string | null; user_id: string | null;
  has_pin: boolean; pin_locked_until: string | null; note: string | null; erased: boolean; created_at: string; created_by_name: string | null; shift_name: string | null;
}
export interface StaffHistoryRow { action: string; reason: string | null; changes: Record<string, unknown>; by_name: string | null; at: string | null }
export interface StaffDetail extends Staff { can_delete: boolean; history: StaffHistoryRow[] }
export interface StaffPage { data: Staff[]; meta: { page: number; limit: number; total: number; pages: number; counts: Record<string, number> } }
export interface StaffIn {
  name: string; phone?: string | null; designation?: string | null; department?: string | null; joining_date?: string; weekly_off?: number[]; shift_id?: string | null;
  device_user_id?: string | null; user_id?: string | null; note?: string | null; pin?: string;
}
export type StaffPatch = Partial<Omit<StaffIn, "pin">> & { code?: string };

export interface Punch {
  id: string; employee_id: string | null; device_user_id: string | null; at: string; received_at: string; direction: Direction | null; source: Source; work_date: string | null; geo_ok: boolean | null;
  has_selfie: boolean; note: string | null; created_by_name: string | null; ignored: boolean; ignored_reason: string | null; ignored_by_name: string | null;
}
export interface PunchRow extends Punch { employee_name: string | null; employee_code: string | null }
export interface PunchPage { data: PunchRow[]; meta: { page: number; limit: number; total: number; pages: number } }
export interface DayBrief { status: DayStatus; in_at: string | null; out_at: string | null; worked_minutes: number; late_minutes: number }
export interface Recorded { punch: Punch; duplicate: boolean; direction: Direction; day_locked: boolean; day: DayBrief | null }
export interface WhoPunched extends Recorded { employee: { id: string; code: string; name: string } }
export interface RowResult { index: number; result: "accepted" | "duplicate" | "unmatched" | "rejected"; reason?: string; code?: string; punch_id?: string; employee_code?: string }
export interface BatchResult { accepted: number; duplicate: number; unmatched: number; rejected: number; results: RowResult[] }

export interface DayRow {
  status: DayStatus; in_at: string | null; out_at: string | null; worked_minutes: number; late_minutes: number; early_out_minutes: number; overtime_minutes: number; flags: string[]; is_manual: boolean;
  note: string | null; shift_id: string | null; punch_count: number; revision: number; updated_by_name: string | null; updated_at: string | null;
}
export interface DayHistoryRow { action: string; reason: string | null; before: Record<string, unknown> | null; after: Record<string, unknown> | null; by_name: string | null; at: string | null }
export interface DayDetail {
  employee: { id: string; code: string; name: string; status: string }; date: string; status: DayStatus | null; status_text: string | null; state: DayState; unmarked: boolean; holiday_name: string | null;
  day: DayRow | null; punches: Punch[]; locked: boolean; can_edit: boolean; history: DayHistoryRow[];
}
export interface BoardPerson {
  employee_id: string; user_id: string | null; code: string; name: string; designation: string | null; employee_status: string; shift_name: string | null; shift_time: string | null; status: DayStatus | null; status_text: string; state: DayState;
  unmarked: boolean; in_at: string | null; out_at: string | null; worked_minutes: number; late_minutes: number; flags: string[]; is_manual: boolean; note: string | null; punch_count: number; inside_now: boolean;
}
export interface Board {
  date: string; is_today: boolean; locked: boolean; can_edit: boolean; holiday_name: string | null; unmatched_punches: number;
  counts: { total: number; present: number; half_day: number; absent: number; not_in_yet: number; week_off: number; on_leave: number; incomplete: number; late: number; inside_now: number };
  people: BoardPerson[];
}
export interface BulkResult { done: number; skipped: number; failed: number; results: Array<{ employee_id: string; result: "done" | "skipped" | "failed"; reason?: string }> }
export interface MarkIn { status: SettableStatus; in_time?: string; out_time?: string; note?: string; reason: string }

export interface Totals {
  present: number; half_day: number; absent: number; week_off: number; holiday: number; on_duty: number; leave_paid: number; leave_sick: number; leave_casual: number; leave_unpaid: number;
  incomplete: number; unmarked_absent: number; late_count: number; late_minutes: number; overtime_minutes: number; worked_minutes: number; payable_days: number; days_counted: number;
}
export interface Cell { status: DayStatus | null; state: DayState; unmarked: boolean; flags: string[]; worked: number; in_at: string | null; out_at: string | null; manual: boolean }
export interface PersonTotals {
  employee_id: string; user_id: string | null; code: string; name: string; designation: string | null; employee_status: string; joining_date: string; leaving_date: string | null; at_this_outlet: boolean; totals: Totals;
}
export interface Register {
  month: string; from: string; to: string; days: string[]; today: string; holidays: Array<{ date: string; name: string }>; people: Array<PersonTotals & { cells: Cell[] }>;
  locked: boolean; locked_at: string | null; locked_by_name: string | null;
}
export interface Overview {
  from: string; to: string; days: number;
  kpi: { rate: number | null; previous_rate: number | null; average_worked_minutes: number; late_count: number; late_minutes: number; overtime_minutes: number; absent_days: number; people_count: number };
  split: { came: number; half_day: number; absent: number; leave: number; off: number };
  daily: Array<{ date: string; came: number; half_day: number; absent: number; leave: number; off: number; late: number; rate: number | null }>;
  weekdays: Array<{ weekday: number; absent: number }>;
  people: Array<{ employee_id: string; code: string; name: string; designation: string | null; came_days: number; absent_days: number; late_count: number; overtime_minutes: number; payable_days: number; rate: number | null }>;
  late_leaders: Array<{ employee_id: string; name: string; late_count: number }>;
}
export interface Summary { from: string; to: string; people: PersonTotals[] }
export interface Months {
  locked: Array<{ month: string; locked_at: string | null; locked_by_name: string | null }>;
  history: Array<{ month: string; action: "lock" | "reopen"; reason: string | null; by_name: string | null; at: string | null }>;
}
export interface Me {
  linked: boolean; methods: { self: boolean; needs_qr: boolean; selfie: string; location_required: boolean };
  employee: { id: string; code: string; name: string; status: string } | null;
  today: { date: string; status: DayStatus | null; status_text: string; in_at: string | null; out_at: string | null; worked_minutes: number; late_minutes: number } | null;
  punches: Punch[]; joined?: string;
}
export interface PublicInfo { outlet_name: string; enabled: boolean; selfie: SelfieMode; location_required: boolean }
export interface ImportRow { employee_code?: string; device_user_id?: string; at: string; direction?: Direction }

// ---- ATT-3: leave, corrections, staff from logins
export type LeaveKind = "leave_paid" | "leave_sick" | "leave_casual" | "leave_unpaid";
export type RequestStatus = "pending" | "approved" | "rejected" | "cancelled";

export type PayType = "monthly" | "daily" | "hourly";
export type PayWarning = "NO_PAY_SET" | "ONE_PUNCH_DAYS" | "UNMARKED_ABSENT" | "DEDUCTION_MORE_THAN_PAY";
export interface PayProfile { employee_id: string; code: string; name: string; designation: string | null; employee_status: string; pay_type: PayType | null; rate_paise: number | null; overtime_rate_paise: number | null; updated_at: string | null; updated_by_name: string | null }
export interface Advance { id: string; employee: PersonRef; amount_paise: number; monthly_recovery_paise: number; recovered_paise: number; balance_paise: number; given_on: string; note: string | null; status: "open" | "closed"; closed_reason: string | null; created_by_name: string | null; created_at: string }
export interface Adjustment { id: string; employee: PersonRef; month: string; kind: "bonus" | "deduction"; amount_paise: number; note: string; created_by_name: string | null; created_at: string }
export interface PayLine {
  employee_id: string; code: string; name: string; designation: string | null; pay_type: PayType | null; rate_paise: number; overtime_rate_paise: number; days_in_month: number; payable_days: number; present_days: number; absent_days: number;
  worked_minutes: number; overtime_minutes: number; base_paise: number; overtime_paise: number; bonus_paise: number; deduction_paise: number; advance_recovery_paise: number; gross_paise: number; net_paise: number;
  recoveries: Array<{ advance_id: string; paise: number }>; warnings: PayWarning[];
}
export type RunStatus = "draft" | "checked" | "paid";
export interface PayRun { id: string; month: string; status: RunStatus; people_count: number; total_net_paise: number; created_at: string; created_by_name: string | null; calculated_at: string; checked_at: string | null; checked_by_name: string | null; paid_at: string | null; paid_by_name: string | null }
export interface PayRunDetail extends PayRun { lines: PayLine[] }
export interface PayPreview { month: string; run_id: string | null; run_status: RunStatus | null; people_count: number; total_net_paise: number; lines: PayLine[] }
export interface Payslip { run: PayRun; line: PayLine; notes: string[] }
export interface PersonRef { id: string; code: string; name: string }
export interface LeaveRequest {
  id: string; employee: PersonRef; kind: LeaveKind; from_date: string; to_date: string; days: number; reason: string; status: RequestStatus; requested_by_name: string | null; filed_by_manager: boolean;
  requested_at: string; decided_by_name: string | null; decided_at: string | null; decision_note: string | null; days_already_worked?: number;
}
export interface CorrectionRequest {
  id: string; employee: PersonRef; work_date: string; wanted_status: "present" | "half_day" | "on_duty"; in_time: string | null; out_time: string | null; reason: string; status: RequestStatus;
  requested_by_name: string | null; requested_at: string; decided_by_name: string | null; decided_at: string | null; decision_note: string | null;
}
export interface RequestPage<T> { data: T[]; meta: { page: number; limit: number; total: number; pages: number } }
export interface LeaveBalanceKind { kind: LeaveKind; allowance: number | null; used: number; pending: number; left: number | null }
export interface LeaveBalance { year: number; kinds: LeaveBalanceKind[] }
export interface MyRequests { linked: boolean; balance: LeaveBalance | null; leave: LeaveRequest[]; corrections: CorrectionRequest[] }
export interface LoginsLinked { linked: { user_id: string; outlet_id: string }[]; left_logins: string[] }
export interface FromLoginsResult { created: number; already: number; left_before: number; failed: number; results: { user_id: string; result: "created" | "already" | "left_before" | "failed"; employee_id?: string; code?: string; reason?: string }[] }
export interface LeaveIn { kind: LeaveKind; from_date: string; to_date: string; reason: string }
export interface CorrectionIn { work_date: string; wanted_status: "present" | "half_day" | "on_duty"; in_time?: string; out_time?: string; reason: string }

export const makeAttendanceApi = (outletId: string | null) => {
  const o = { outletId };
  return {
    settings: () => coreRequest<Settings>("/attendance/settings", o),
    saveSettings: (b: SettingsPatch) => coreRequest<Settings>("/attendance/settings", { ...o, method: "PUT", body: b }),
    shifts: (all = false) => coreRequest<{ data: Shift[] }>("/attendance/shifts", { ...o, query: { all: all ? "true" : undefined } }).then((r) => r.data),
    addShift: (b: ShiftIn) => coreRequest<Shift>("/attendance/shifts", { ...o, method: "POST", body: b }),
    editShift: (id: string, b: Partial<ShiftIn> & { is_active?: boolean }) => coreRequest<Shift>(`/attendance/shifts/${id}`, { ...o, method: "PATCH", body: b }),
    holidays: (year?: number) => coreRequest<{ data: Holiday[] }>("/attendance/holidays", { ...o, query: { year } }).then((r) => r.data),
    addHoliday: (b: { holiday_date: string; name: string; scope: "outlet" | "business" }) => coreRequest<Holiday>("/attendance/holidays", { ...o, method: "POST", body: b }),
    removeHoliday: (id: string) => coreRequest<{ removed: boolean }>(`/attendance/holidays/${id}`, { ...o, method: "DELETE" }),
    qr: () => coreRequest<Qr>("/attendance/qr", o),
    rotateQr: () => coreRequest<Qr>("/attendance/qr/rotate", { ...o, method: "POST", body: {} }),
    devices: () => coreRequest<{ data: Device[] }>("/attendance/devices", o).then((r) => r.data),
    addDevice: (name: string) => coreRequest<DeviceCreated>("/attendance/devices", { ...o, method: "POST", body: { name } }),
    renameDevice: (id: string, name: string) => coreRequest<Device>(`/attendance/devices/${id}`, { ...o, method: "PATCH", body: { name } }),
    revokeDevice: (id: string) => coreRequest<Device>(`/attendance/devices/${id}/revoke`, { ...o, method: "POST", body: {} }),

    staff: (q: { status?: StaffStatus | "all"; q?: string; shift_id?: string; page?: number; limit?: number } = {}) => coreRequest<StaffPage>("/attendance/employees", { ...o, query: { limit: 100, ...q } }),
    staffOne: (id: string) => coreRequest<StaffDetail>(`/attendance/employees/${id}`, o),
    addStaff: (b: StaffIn) => coreRequest<StaffDetail>("/attendance/employees", { ...o, method: "POST", body: b }),
    editStaff: (id: string, b: StaffPatch) => coreRequest<StaffDetail>(`/attendance/employees/${id}`, { ...o, method: "PATCH", body: b }),
    setStatus: (id: string, b: { action: "disable" | "enable" | "leave" | "rejoin"; reason: string; date?: string }) => coreRequest<StaffDetail>(`/attendance/employees/${id}/status`, { ...o, method: "POST", body: b }),
    transfer: (id: string, b: { to_outlet_id: string; reason: string; date?: string; shift_id?: string | null }) => coreRequest<StaffDetail>(`/attendance/employees/${id}/transfer`, { ...o, method: "POST", body: b }),
    setPin: (id: string, pin: string) => coreRequest<{ done: boolean }>(`/attendance/employees/${id}/pin`, { ...o, method: "POST", body: { pin } }),
    erase: (id: string, reason: string) => coreRequest<StaffDetail>(`/attendance/employees/${id}/erase`, { ...o, method: "POST", body: { reason } }),
    removeStaff: (id: string, reason?: string) => coreRequest<{ deleted: boolean }>(`/attendance/employees/${id}`, { ...o, method: "DELETE", body: reason ? { reason } : undefined }),

    punches: (q: { employee_id?: string; date?: string; unmatched?: boolean; page?: number; limit?: number } = {}) => coreRequest<PunchPage>("/attendance/punches", { ...o, query: { limit: 50, ...q, unmatched: q.unmatched ? "true" : undefined } }),
    addPunch: (b: { employee_id: string; at: string; direction?: Direction; reason: string }) => coreRequest<Recorded>("/attendance/punches", { ...o, method: "POST", body: b }),
    importPunches: (rows: ImportRow[]) => coreRequest<BatchResult>("/attendance/punches/import", { ...o, method: "POST", body: { rows } }),
    ignorePunch: (id: string, reason: string) => coreRequest<Punch>(`/attendance/punches/${id}/ignore`, { ...o, method: "POST", body: { reason } }),
    selfie: (id: string) => coreBlob(`/attendance/punches/${id}/selfie`, o),

    board: (date?: string) => coreRequest<Board>("/attendance/board", { ...o, query: { date } }),
    day: (employeeId: string, date: string) => coreRequest<DayDetail>(`/attendance/days/${employeeId}/${date}`, o),
    mark: (employeeId: string, date: string, b: MarkIn) => coreRequest<DayDetail>(`/attendance/days/${employeeId}/${date}`, { ...o, method: "PUT", body: b }),
    backToAuto: (employeeId: string, date: string, reason: string) => coreRequest<DayDetail>(`/attendance/days/${employeeId}/${date}/auto`, { ...o, method: "POST", body: { reason } }),
    bulk: (b: { date: string; employee_ids: string[]; status: SettableStatus; note?: string; reason: string; skip_marked: boolean }) => coreRequest<BulkResult>("/attendance/days/bulk", { ...o, method: "POST", body: b }),
    register: (month: string, status: "active" | "all" = "all") => coreRequest<Register>("/attendance/register", { ...o, query: { month, status } }),
    summary: (from: string, to: string) => coreRequest<Summary>("/attendance/summary", { ...o, query: { from, to } }),
    overview: (from: string, to: string) => coreRequest<Overview>("/attendance/overview", { ...o, query: { from, to } }),
    reportFile: (q: { from: string; to: string; kind: "summary" | "daywise"; format: "xlsx" | "csv" }) => coreBlob("/attendance/report", { ...o, query: q }),
    exportCsv: (month: string) => coreBlob("/attendance/export", { ...o, query: { month } }),
    months: () => coreRequest<Months>("/attendance/months", o),
    lockMonth: (month: string, reason?: string) => coreRequest<{ month: string; locked: boolean; unmarked_days_written: number }>(`/attendance/months/${month}/lock`, { ...o, method: "POST", body: reason ? { reason } : {} }),
    reopenMonth: (month: string, reason: string) => coreRequest<{ month: string; locked: boolean }>(`/attendance/months/${month}/reopen`, { ...o, method: "POST", body: { reason } }),

    kioskPunch: (b: { code: string; pin: string; direction?: Direction }) => coreRequest<WhoPunched>("/attendance/kiosk/punch", { ...o, method: "POST", body: b }),
    payProfiles: () => coreRequest<{ data: PayProfile[] }>("/attendance/payroll/pay", o).then((r) => r.data),
    setPay: (employeeId: string, b: { pay_type: PayType; rate_paise: number; overtime_rate_paise: number | null }) => coreRequest<PayProfile>(`/attendance/payroll/pay/${employeeId}`, { ...o, method: "PUT", body: b }),
    advances: (q: { employee_id?: string; status?: "open" | "closed" } = {}) => coreRequest<{ data: Advance[] }>("/attendance/payroll/advances", { ...o, query: q }).then((r) => r.data),
    giveAdvance: (b: { employee_id: string; amount_paise: number; monthly_recovery_paise: number; given_on?: string; note?: string }) => coreRequest<Advance>("/attendance/payroll/advances", { ...o, method: "POST", body: b }),
    closeAdvance: (id: string, reason: string) => coreRequest<Advance>(`/attendance/payroll/advances/${id}/close`, { ...o, method: "POST", body: { reason } }),
    adjustments: (month: string) => coreRequest<{ data: Adjustment[] }>("/attendance/payroll/adjustments", { ...o, query: { month } }).then((r) => r.data),
    addAdjustment: (b: { employee_id: string; month: string; kind: "bonus" | "deduction"; amount_paise: number; note: string }) => coreRequest<Adjustment>("/attendance/payroll/adjustments", { ...o, method: "POST", body: b }),
    removeAdjustment: (id: string) => coreRequest<{ id: string; removed: true }>(`/attendance/payroll/adjustments/${id}`, { ...o, method: "DELETE" }),
    payPreview: (month: string) => coreRequest<PayPreview>("/attendance/payroll/preview", { ...o, query: { month } }),
    payRuns: () => coreRequest<{ data: PayRun[] }>("/attendance/payroll/runs", o).then((r) => r.data),
    makeRun: (month: string) => coreRequest<PayRunDetail>("/attendance/payroll/runs", { ...o, method: "POST", body: { month } }),
    payRun: (id: string) => coreRequest<PayRunDetail>(`/attendance/payroll/runs/${id}`, o),
    checkRun: (id: string) => coreRequest<PayRunDetail>(`/attendance/payroll/runs/${id}/check`, { ...o, method: "POST", body: {} }),
    payRunPaid: (id: string) => coreRequest<PayRunDetail>(`/attendance/payroll/runs/${id}/pay`, { ...o, method: "POST", body: {} }),
    payslip: (id: string, employeeId: string) => coreRequest<Payslip>(`/attendance/payroll/runs/${id}/payslip/${employeeId}`, o),
    runFile: (id: string, format: "xlsx" | "csv") => coreBlob(`/attendance/payroll/runs/${id}/export`, { ...o, query: { format } }),
    me: () => coreRequest<Me>("/attendance/me", o),
    loginsLinked: () => coreRequest<LoginsLinked>("/attendance/employees/logins", o),
    fromLogins: (people: { user_id: string; name: string; phone?: string | null; designation?: string | null }[]) => coreRequest<FromLoginsResult>("/attendance/employees/from-logins", { ...o, method: "POST", body: { people } }),
    pending: () => coreRequest<{ leave: number; corrections: number; total: number }>("/attendance/requests/summary", o),
    leaveList: (q: { status: RequestStatus | "all"; employee_id?: string; page?: number; limit?: number }) => coreRequest<RequestPage<LeaveRequest>>("/attendance/leave", { ...o, query: q }),
    fileLeave: (b: LeaveIn & { employee_id: string; approve_now: boolean; allow_over?: boolean }) => coreRequest<LeaveRequest>("/attendance/leave", { ...o, method: "POST", body: b }),
    decideLeave: (id: string, b: { decision: "approve" | "reject"; note?: string; kind?: LeaveKind; allow_over?: boolean }) => coreRequest<LeaveRequest>(`/attendance/leave/${id}/decision`, { ...o, method: "POST", body: b }),
    cancelLeave: (id: string, reason: string) => coreRequest<LeaveRequest>(`/attendance/leave/${id}/cancel`, { ...o, method: "POST", body: { reason } }),
    balance: (employeeId: string, year?: number) => coreRequest<LeaveBalance & { employee: PersonRef }>(`/attendance/employees/${employeeId}/balance`, { ...o, query: { year } }),
    correctionList: (q: { status: RequestStatus | "all"; employee_id?: string; page?: number; limit?: number }) => coreRequest<RequestPage<CorrectionRequest>>("/attendance/corrections", { ...o, query: q }),
    decideCorrection: (id: string, b: { decision: "approve" | "reject"; note?: string; status?: "present" | "half_day" | "on_duty"; in_time?: string; out_time?: string }) => coreRequest<CorrectionRequest>(`/attendance/corrections/${id}/decision`, { ...o, method: "POST", body: b }),
    cancelCorrection: (id: string, reason: string) => coreRequest<CorrectionRequest>(`/attendance/corrections/${id}/cancel`, { ...o, method: "POST", body: { reason } }),
    myRequests: () => coreRequest<MyRequests>("/attendance/me/requests", o),
    myLeave: (b: LeaveIn) => coreRequest<LeaveRequest>("/attendance/me/leave", { ...o, method: "POST", body: b }),
    myLeaveCancel: (id: string, reason: string) => coreRequest<LeaveRequest>(`/attendance/me/leave/${id}/cancel`, { ...o, method: "POST", body: { reason } }),
    myCorrection: (b: CorrectionIn) => coreRequest<CorrectionRequest>("/attendance/me/corrections", { ...o, method: "POST", body: b }),
    myCorrectionCancel: (id: string, reason: string) => coreRequest<CorrectionRequest>(`/attendance/me/corrections/${id}/cancel`, { ...o, method: "POST", body: { reason } }),
    myPunch: (b: { direction?: Direction; qr?: string; lat?: number; lng?: number; selfie?: string }) => coreRequest<Recorded>("/attendance/me/punch", { ...o, method: "POST", body: b }),
  };
};
export type AttendanceApi = ReturnType<typeof makeAttendanceApi>;

/** The page a staff member opens by scanning the outlet's QR code. It needs no sign-in, so it talks to the server on its own. */
async function open<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${CORE_API_BASE_URL}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new ApiError("Cannot reach the server. Check the internet and try again.", 0, "NETWORK_ERROR");
  }
  const data = (await res.json().catch(() => null)) as (Record<string, unknown> & { error?: string; message?: string; code?: string }) | null;
  if (!res.ok) throw new ApiError(data?.error || data?.message || `Request failed (${res.status})`, res.status, data?.code, data?.details ?? data);
  return data as T;
}
export const publicAttendanceApi = {
  info: (qr: string) => open<PublicInfo>("/attendance-public/info", { qr }),
  punch: (b: { qr: string; code: string; pin: string; direction?: Direction; lat?: number; lng?: number; selfie?: string }) => open<WhoPunched>("/attendance-public/punch", b),
};
