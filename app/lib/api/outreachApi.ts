import { coreRequest } from "../coreApiClient";
import type { Row } from "../autoView";
import type { Paged } from "./insightsApi";

/** Messages to guests and staff, delivery apps, and reports that are sent on a schedule. Every call is for one outlet. */
export interface NotifySettings {
  language: "en" | "hi";
  ebill: "whatsapp" | "sms" | "email" | null;
  feedback: boolean;
  review_url: string | null;
  monthly_limit: number;
  contacts: { name: string; channel: "whatsapp" | "sms" | "email"; address: string; daily_summary: boolean; alerts: boolean }[];
}
export interface Template { key: string; language: "en" | "hi"; purpose: string; values: string[]; body: string; is_changed: boolean; whatsapp_name: string | null; whatsapp_status: string }
export interface InboxItem { id: string; kind: string; title: string; body: string; is_read: boolean; created_at: string }
export interface Channel { id: string; name: string; adapter: string; store_ref: string; credentials_ref: string; has_credentials: boolean; is_active: boolean; store_open?: boolean; auto_accept: boolean; accept_seconds: number; platform_pays_gst: boolean }
export interface ChannelOrder { id: string; channel: string; external_order_id: string; state: string; total_paise: number; prepaid: boolean; item_count: number; seconds_left: number | null; prep_minutes: number | null; reason: string | null; problem: string | null }
export interface Recipient { id: string; name: string; channel: "email" | "whatsapp"; address: string; is_active: boolean }
export interface Schedule {
  id: string; name: string; outlets: "all" | { id: string; name: string }[]; reports: string[]; kind: "report" | "reminder" | "tally"; format: "csv" | "xlsx" | "pdf";
  frequency: string; time: string; weekday: number | null; month_day: number | null; interval_n: number | null; run_on: string | null; period: string; language: "en" | "hi"; is_active: boolean;
  reminder: { type: string; title?: string; text?: string } | null; last_run_at: string | null; next_run_at: string | null; recipients: Recipient[];
}

export function outreachApi(outletId: string) {
  const get = <T>(path: string, query?: Record<string, unknown>) => coreRequest<T>(path, { outletId, query });
  const send = <T = unknown>(path: string, body: unknown = {}, method: "POST" | "PUT" | "PATCH" = "POST") => coreRequest<T>(path, { outletId, method, body });
  const remove = (path: string) => coreRequest<unknown>(path, { outletId, method: "DELETE" });
  return {
    inbox: (page: number) => get<{ data: InboxItem[]; meta: Paged["meta"]; unread: number }>("/notify/inbox", { page, limit: 20 }),
    readItem: (id: string) => send(`/notify/inbox/${id}/read`),
    readAll: () => send("/notify/inbox/read-all"),
    messages: (q: Record<string, unknown>) => get<Paged>("/notify/messages", q),
    message: (id: string) => get<Row>(`/notify/messages/${id}`),
    retry: (id: string) => send(`/notify/messages/${id}/retry`),
    retryAll: () => send<{ retried: number }>("/notify/messages/retry"),
    stats: () => get<Row>("/notify/stats"),
    settings: () => get<NotifySettings>("/notify/settings"),
    saveSettings: (b: NotifySettings) => send("/notify/settings", b, "PUT"),
    testMessage: (b: { channel: string; address: string }) => send("/notify/test", b),
    templates: () => get<{ data: Template[] }>("/notify/templates"),
    saveTemplate: (t: Template, b: Record<string, unknown>) => send(`/notify/templates/${t.key}/${t.language}`, b, "PUT"),
    previewTemplate: (t: Template, body: string) => send<{ subject: string; text: string; unknown_values: string[] }>(`/notify/templates/${t.key}/${t.language}/preview`, { body }),
    whatsappSpec: (t: Template) => get<Row>(`/notify/templates/${t.key}/${t.language}/whatsapp-spec`),
    submitTemplate: (t: Template) => send(`/notify/templates/${t.key}/${t.language}/submit`),
    syncTemplates: () => send<{ checked: number; updated: number }>("/notify/templates/sync"),

    channels: () => get<{ data: Channel[]; adapters: string[] }>("/channels"),
    addChannel: (b: { name: string; adapter: string }) => send("/channels", b),
    changeChannel: (id: string, b: Record<string, unknown>) => send(`/channels/${id}`, b, "PATCH"),
    setStore: (id: string, open: boolean, reason?: string) => send(`/channels/${id}/store`, { open, ...(reason ? { reason } : {}) }),
    pushMenu: (id: string) => send(`/channels/${id}/menu/push`),
    pushes: (id: string) => get<{ data: Row[] }>(`/channels/${id}/menu/pushes`),
    orders: (q: Record<string, unknown>) => get<{ data: ChannelOrder[]; meta: Paged["meta"] }>("/channels/orders", q),
    order: (id: string) => get<Row>(`/channels/orders/${id}`),
    accept: (id: string, prep_minutes?: number) => send(`/channels/orders/${id}/accept`, prep_minutes ? { prep_minutes } : {}),
    reject: (id: string, reason: string) => send(`/channels/orders/${id}/reject`, { reason }),
    orderState: (id: string, state: "ready" | "picked_up" | "delivered") => send(`/channels/orders/${id}/state`, { state }),
    payouts: (page: number) => get<Paged>("/channels/payouts", { page, limit: 20 }),
    payout: (id: string) => get<Row>(`/channels/payouts/${id}`),
    addPayout: (channelId: string, b: unknown) => send(`/channels/${channelId}/payouts`, b),

    schedules: () => get<{ data: Schedule[] }>("/report-schedules"),
    addSchedule: (b: Record<string, unknown>) => send("/report-schedules", b),
    changeSchedule: (id: string, b: Record<string, unknown>) => send(`/report-schedules/${id}`, b, "PATCH"),
    removeSchedule: (id: string) => remove(`/report-schedules/${id}`),
    runSchedule: (id: string, test: boolean) => send(`/report-schedules/${id}/${test ? "test" : "run"}`),
    deliveries: (id?: string) => get<{ data: Row[] }>(id ? `/report-schedules/${id}/deliveries` : "/report-schedules/deliveries"),
    addRecipient: (id: string, b: { name: string; channel: string; address: string }) => send(`/report-schedules/${id}/recipients`, b),
    changeRecipient: (id: string, rid: string, b: Record<string, unknown>) => send(`/report-schedules/${id}/recipients/${rid}`, b, "PATCH"),
    removeRecipient: (id: string, rid: string) => remove(`/report-schedules/${id}/recipients/${rid}`),
    testRecipient: (id: string, rid: string) => send(`/report-schedules/${id}/recipients/${rid}/test`),
    testAddress: (b: { channel: string; address: string }) => send("/report-schedules/test", b),
  };
}
export type OutreachApi = ReturnType<typeof outreachApi>;
