/** One place for how dates and addresses are shown, so every screen reads the same. */

export function formatDateTime(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}

export function formatDate(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** "5 minutes ago", "Yesterday", or the date when it is older than a week. */
export function timeAgo(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  const secs = Math.round((Date.now() - d.getTime()) / 1000);
  if (secs < 45) return "Just now";
  if (secs < 3600) return `${Math.max(1, Math.round(secs / 60))} min ago`;
  if (secs < 86400) return `${Math.round(secs / 3600)} h ago`;
  if (secs < 172800) return "Yesterday";
  if (secs < 604800) return `${Math.round(secs / 86400)} days ago`;
  return formatDate(value);
}

/** "x seconds ago" for an age that the server counted (so a wrong clock on this computer cannot show a counter as "just now" while it is offline). */
export function agoFromSeconds(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 15) return "Just now";
  if (s < 60) return `${s} sec ago`;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 172800) return "Yesterday";
  return `${Math.round(s / 86400)} days ago`;
}

/** Network addresses are for support, not for reading: show "This computer" for local ones. */
export function ipLabel(ip?: string | null): string {
  if (!ip) return "";
  if (ip === "::1" || ip === "127.0.0.1" || ip === "::ffff:127.0.0.1") return "This computer";
  return ip.replace(/^::ffff:/, "");
}

/** "legal_hold" -> "Legal hold" */
export function labelFromKey(key: string): string {
  const t = key.replace(/_/g, " ").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function plainValue(key: string, v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "number") return v.toLocaleString("en-IN");
  if (typeof v === "string") {
    if (/(_at|_on)$/.test(key) || /^\d{4}-\d{2}-\d{2}T/.test(v)) return formatDateTime(v);
    return v;
  }
  return null;
}

/** Turns an object the server sends (status, preview ...) into short "Label: value" lines. Ids and empty values are left out. */
export function humanLines(obj: unknown, prefix = ""): string[] {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return [];
  const out: string[] = [];
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (k === "id" || k === "chain" || k.endsWith("_id") || k === "key_ids_used") continue;
    const label = prefix ? `${prefix} ${k.replace(/_/g, " ")}` : labelFromKey(k);
    if (v && typeof v === "object" && !Array.isArray(v)) out.push(...humanLines(v, label));
    else if (Array.isArray(v)) {
      if (v.length > 0 && v.every((x) => typeof x !== "object")) out.push(`${label}: ${v.join(", ")}`);
      else if (v.length > 0) out.push(`${label}: ${v.length}`);
    } else {
      const text = plainValue(k, v);
      if (text !== null) out.push(`${label}: ${text}`);
    }
  }
  return out;
}

/** The answer of "check the audit log" in words a person understands. */
export function describeVerify(res: unknown): { ok: boolean; headline: string; problems: string[] } {
  const r = (res ?? {}) as { ok?: boolean; entries_checked?: number; problems?: { message?: string; seq?: number }[]; more_problems?: number };
  const n = r.entries_checked ?? 0;
  if (r.ok) return { ok: true, headline: `All good: ${n.toLocaleString("en-IN")} entries checked, nothing was changed, removed or added.`, problems: [] };
  const problems = (r.problems ?? []).map((p) => (p.seq ? `Entry ${p.seq}: ` : "") + (p.message || "Does not match"));
  if (r.more_problems) problems.push(`${r.more_problems} more`);
  return { ok: false, headline: "Something does not match. Contact support with the lines below.", problems };
}
