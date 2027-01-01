"use client";

import { useCallback, useEffect, useState } from "react";
import { FaBolt, FaDesktop, FaDownload, FaHistory, FaKey, FaShieldAlt, FaSignInAlt, FaUserPlus, FaUserShield } from "react-icons/fa";
import type { ReactNode } from "react";
import { AuditHistoryEntry } from "../../lib/api/types";
import { usersApi } from "../../lib/api/usersApi";
import { describeAudit } from "../../lib/auditText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import { SpCard, SpEmpty, SpLoading } from "./parts";
import type { StaffCtx } from "./shared";

const PAGE = 20;

const ICON: Array<[RegExp, ReactNode]> = [
  [/login|sign_?in|auth/, <FaSignInAlt key="i" size={13} />],
  [/session/, <FaDesktop key="s" size={13} />],
  [/role|access|assign/, <FaUserShield key="r" size={13} />],
  [/pin|password|email/, <FaKey key="k" size={13} />],
  [/mfa|two_step|2fa/, <FaShieldAlt key="m" size={13} />],
  [/created|invite/, <FaUserPlus key="c" size={13} />],
];
const iconFor = (action: string) => ICON.find(([re]) => re.test(action))?.[1] ?? <FaBolt size={13} />;
const TONE_COLOR: Record<string, string> = { success: "#16a34a", info: "#2563eb", warning: "#d97706", danger: "#dc2626", neutral: "#64748b" };

const dayKey = (iso: string) => new Date(iso).toDateString();
function dayTitle(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const y = new Date(now.getTime() - 86400000);
  if (d.toDateString() === now.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short", year: "numeric" });
}
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

export default function ActivityTab({ ctx, version }: { ctx: StaffCtx; version: number }) {
  const { user } = ctx;
  const { run } = useAction();
  const [relation, setRelation] = useState<"both" | "about" | "by">("both");
  const [items, setItems] = useState<AuditHistoryEntry[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (nextPage: number, rel: typeof relation, append: boolean) => {
    try {
      const res = await usersApi.getUserHistory(user.id, { page: nextPage, limit: PAGE, relation: rel });
      const list = Array.isArray(res) ? res : res.data || res.items || [];
      setItems((prev) => (append ? [...prev, ...list] : list));
      setPage(nextPage);
      setPages(Array.isArray(res) ? 1 : res.meta?.pages ?? 1);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the activity.");
    } finally {
      setLoaded(true);
    }
  }, [user.id]);

  useEffect(() => {
    const t = setTimeout(() => void load(1, relation, false), 0);
    return () => clearTimeout(t);
  }, [load, relation, version]);

  const groups: Array<{ key: string; title: string; rows: AuditHistoryEntry[] }> = [];
  for (const h of items) {
    const k = dayKey(h.created_at);
    const last = groups[groups.length - 1];
    if (last && last.key === k) last.rows.push(h);
    else groups.push({ key: k, title: dayTitle(h.created_at), rows: [h] });
  }
  const FILTERS: Array<{ v: typeof relation; label: string }> = [
    { v: "both", label: "Everything" },
    { v: "about", label: "Done to them" },
    { v: "by", label: "Done by them" },
  ];

  return (
    <SpCard
      icon={<FaHistory size={15} />}
      title="Activity"
      description="Everything that was done to this person or by this person."
      action={
        <Button variant="secondary" size="sm" leftIcon={<FaDownload size={11} />} onClick={() => void run(() => usersApi.exportUserHistory(user.id, { format: "csv", relation }), {})}>
          Export CSV
        </Button>
      }
    >
      <div className="sp-seg" role="group" aria-label="Which activity">
        {FILTERS.map((f) => (
          <button key={f.v} type="button" aria-pressed={relation === f.v} onClick={() => { setRelation(f.v); setLoaded(false); }}>{f.label}</button>
        ))}
      </div>
      {error && <div className="alert alert-danger py-2 mt-3" role="alert" style={{ fontSize: "0.84rem" }}>{error}</div>}
      {!loaded && <SpLoading />}
      {loaded && !error && items.length === 0 && <SpEmpty icon={<FaHistory size={18} />} title="Nothing recorded yet" text="Sign-ins, role changes and account changes will appear here." />}
      {groups.map((g) => (
        <div key={g.key} className="sp-day">
          <div className="sp-day-title">{g.title}<span>{g.rows.length}</span></div>
          <div className="sp-timeline">
            {g.rows.map((h) => {
              const d = describeAudit(h);
              return (
                <div key={h.id} className="sp-tl" style={{ "--k": TONE_COLOR[d.tone] ?? TONE_COLOR.neutral } as React.CSSProperties}>
                  <span className="sp-tl-ico" aria-hidden="true">{iconFor(h.action)}</span>
                  <div className="sp-tl-main">
                    <div className="sp-tl-line">
                      <strong>{d.sentence}</strong>
                      <span className="sp-tl-tag">{d.label}</span>
                    </div>
                    {d.details.length > 0 && <div className="sp-tl-det">{d.details.join(" · ")}</div>}
                  </div>
                  <div className="sp-tl-when">{timeOf(h.created_at)}{d.where ? <span>{d.where}</span> : null}</div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {page < pages && (
        <div className="text-center mt-3">
          <Button variant="secondary" size="sm" onClick={() => void load(page + 1, relation, true)}>Show older</Button>
        </div>
      )}
    </SpCard>
  );
}
