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

/** Network addresses are for support, not for reading: show "This computer" for local ones. */
export function ipLabel(ip?: string | null): string {
  if (!ip) return "";
  if (ip === "::1" || ip === "127.0.0.1" || ip === "::ffff:127.0.0.1") return "This computer";
  return ip.replace(/^::ffff:/, "");
}
