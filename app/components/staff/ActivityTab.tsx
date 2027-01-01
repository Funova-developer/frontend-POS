"use client";

import { useCallback, useEffect, useState } from "react";
import { FaDownload, FaHistory } from "react-icons/fa";
import { AuditHistoryEntry } from "../../lib/api/types";
import { usersApi } from "../../lib/api/usersApi";
import { describeAudit } from "../../lib/auditText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import Select from "../ui/Select";
import { SectionCard } from "../profile/shared";
import type { StaffCtx } from "./shared";

const PAGE = 20;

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

  return (
    <SectionCard
      icon={<FaHistory size={15} />}
      title="Activity"
      description="Everything that was done to this person or by this person."
      status={
        <Button variant="secondary" size="sm" leftIcon={<FaDownload size={11} />} onClick={() => void run(() => usersApi.exportUserHistory(user.id, { format: "csv", relation }), {})}>
          Export CSV
        </Button>
      }
    >
      <div style={{ width: 240 }} className="mb-3">
        <Select
          value={relation}
          onValueChange={(v) => { setRelation(v as typeof relation); setLoaded(false); }}
          aria-label="Which activity"
          options={[
            { value: "both", label: "Done to them and by them" },
            { value: "about", label: "Done to them" },
            { value: "by", label: "Done by them" },
          ]}
        />
      </div>
      {error && <div className="alert alert-danger py-2" role="alert" style={{ fontSize: "0.84rem" }}>{error}</div>}
      {!loaded && <div style={{ color: "var(--text-secondary)", fontSize: "0.86rem" }}>Loading...</div>}
      {loaded && !error && items.length === 0 && (
        <div className="text-center py-4" style={{ color: "var(--text-secondary)", fontSize: "0.86rem" }}>Nothing recorded yet.</div>
      )}
      <div className="sp-timeline">
        {items.map((h) => {
          const d = describeAudit(h);
          return (
            <div key={h.id} className="sp-tl">
              <span className="sp-tl-dot" aria-hidden />
              <div className="fw-semibold">{d.sentence}</div>
              {d.details.length > 0 && <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>{d.details.join(" · ")}</div>}
              <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>{d.when}{d.where ? ` · ${d.where}` : ""}</div>
            </div>
          );
        })}
      </div>
      {page < pages && (
        <div className="text-center mt-3">
          <Button variant="secondary" size="sm" onClick={() => void load(page + 1, relation, true)}>Show older</Button>
        </div>
      )}
    </SectionCard>
  );
}
