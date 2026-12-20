"use client";

import { useEffect, useMemo, useState } from "react";
import { FaCheckCircle, FaMinusCircle, FaTimesCircle } from "react-icons/fa";
import PasswordInput from "./PasswordInput";
import Button from "./ui/Button";
import Select from "./ui/Select";
import { usersApi } from "../lib/api/usersApi";
import type { IdentityUser } from "../lib/api/types";

export type BulkKind = "disable" | "enable" | "unlock" | "archive";

export interface BulkOutcome {
  user_id: string;
  name?: string | null;
  ok: boolean;
  error?: { message?: string } | null;
}

const LABEL: Record<BulkKind, { verb: string; done: string }> = {
  disable: { verb: "Disable", done: "disabled" },
  enable: { verb: "Enable", done: "enabled" },
  unlock: { verb: "Unlock", done: "unlocked" },
  archive: { verb: "Archive", done: "archived" },
};

/** Why a person is left out, decided from what the list already knows (no waiting for the server). */
export function skipReason(kind: BulkKind, u: IdentityUser): string | null {
  if (u.status === "archived") return kind === "archive" ? "Already archived" : "Archived: restore first";
  switch (kind) {
    case "disable":
      return u.status === "disabled" ? "Already disabled" : null;
    case "enable":
      if (u.status === "locked") return "Locked: use Unlock";
      return u.status === "disabled" ? null : "Already active";
    case "unlock":
      return u.status === "locked" ? null : "Not locked";
    default:
      return null;
  }
}

/**
 * The bar shown when people are ticked in the staff list. It says plainly who will be changed and who will be left alone (and why),
 * so nobody has to guess what "Run" will do.
 */
export default function BulkActionBar({
  people,
  action,
  onActionChange,
  password,
  onPasswordChange,
  busy,
  outcome,
  onApply,
  onClear,
  onDismissOutcome,
}: {
  people: IdentityUser[];
  action: BulkKind;
  onActionChange: (a: BulkKind) => void;
  password: string;
  onPasswordChange: (v: string) => void;
  busy: boolean;
  outcome: BulkOutcome[] | null;
  onApply: (ids: string[]) => void;
  onClear: () => void;
  onDismissOutcome: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [serverSkips, setServerSkips] = useState<Record<string, string>>({});

  const { willChange, skipped } = useMemo(() => {
    const will: IdentityUser[] = [];
    const skip: { user: IdentityUser; reason: string }[] = [];
    for (const u of people) {
      const reason = skipReason(action, u) ?? serverSkips[u.id] ?? null;
      if (reason) skip.push({ user: u, reason });
      else will.push(u);
    }
    return { willChange: will, skipped: skip };
  }, [people, action, serverSkips]);

  // Archive can fail for reasons only the server knows (the last owner, ...). Ask it to try without doing it.
  const idsKey = people.map((p) => p.id).join(",");
  useEffect(() => {
    if (!open || action !== "archive" || people.length === 0) return;
    let alive = true;
    usersApi
      .bulkUsers({ action: "archive", user_ids: people.filter((p) => p.status !== "archived").map((p) => p.id), dry_run: true })
      .then((res) => {
        if (!alive) return;
        const map: Record<string, string> = {};
        for (const r of (res.results ?? []) as BulkOutcome[]) if (!r.ok) map[r.user_id] = r.error?.message || "Cannot be archived";
        setServerSkips(map);
      })
      .catch(() => alive && setServerSkips({}));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, action, idsKey]);

  const needsPassword = action === "archive";
  const canRun = willChange.length > 0 && !busy && (!needsPassword || password.length > 0);
  const { verb } = LABEL[action];

  return (
    <div className="pos-surface p-3 d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-center gap-3">
        <div className="d-flex flex-column me-auto">
          <span className="fw-semibold" style={{ fontSize: "0.9rem" }}>
            {people.length} {people.length === 1 ? "person" : "people"} selected
          </span>
          <span style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
            {verb}: <strong>{willChange.length}</strong> will change
            {skipped.length > 0 && <>, {skipped.length} will be left as they are</>}
          </span>
        </div>

        <div style={{ width: 150 }}>
          <Select
            size="sm"
            value={action}
            onValueChange={(v) => {
              onActionChange(v as BulkKind);
              setServerSkips({});
            }}
            options={[
              { value: "disable", label: "Disable" },
              { value: "enable", label: "Enable" },
              { value: "unlock", label: "Unlock" },
              { value: "archive", label: "Archive" },
            ]}
          />
        </div>

        {needsPassword && (
          <div style={{ width: 190 }}>
            <PasswordInput
              placeholder="Your password"
              value={password}
              onChange={(e) => onPasswordChange(e.target.value)}
              className="py-1"
              style={{ fontSize: "0.82rem" }}
              autoComplete="current-password"
            />
          </div>
        )}

        <Button variant="secondary" size="sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? "Hide list" : "See who"}
        </Button>
        <Button
          variant={action === "archive" ? "danger" : "primary"}
          size="sm"
          loading={busy}
          disabled={!canRun}
          onClick={() => onApply(willChange.map((u) => u.id))}
          style={{ whiteSpace: "nowrap" }}
        >
          {willChange.length > 0 ? `${verb} ${willChange.length}` : "Nothing to change"}
        </Button>
        <Button variant="ghost" size="sm" onClick={onClear}>
          Clear
        </Button>
      </div>

      {open && (
        <div className="row g-3">
          <div className="col-md-6">
            <div className="fw-semibold mb-2 d-flex align-items-center gap-2" style={{ fontSize: "0.82rem" }}>
              <FaCheckCircle size={13} style={{ color: "var(--accent)" }} aria-hidden="true" /> Will be {LABEL[action].done} ({willChange.length})
            </div>
            <ul className="list-unstyled mb-0 d-flex flex-column gap-1" style={{ fontSize: "0.84rem" }}>
              {willChange.length === 0 && <li style={{ color: "var(--text-secondary)" }}>Nobody. Everyone selected is already in this state.</li>}
              {willChange.map((u) => (
                <li key={u.id}>{u.name}</li>
              ))}
            </ul>
          </div>
          <div className="col-md-6">
            <div className="fw-semibold mb-2 d-flex align-items-center gap-2" style={{ fontSize: "0.82rem" }}>
              <FaMinusCircle size={13} style={{ color: "var(--text-secondary)" }} aria-hidden="true" /> Left as they are ({skipped.length})
            </div>
            <ul className="list-unstyled mb-0 d-flex flex-column gap-1" style={{ fontSize: "0.84rem" }}>
              {skipped.length === 0 && <li style={{ color: "var(--text-secondary)" }}>Nobody is skipped.</li>}
              {skipped.map(({ user, reason }) => (
                <li key={user.id}>
                  {user.name} <span style={{ color: "var(--text-secondary)" }}>· {reason}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {outcome && (
        <div className="pos-surface-muted p-3 d-flex flex-column gap-2" style={{ fontSize: "0.84rem" }}>
          <div className="d-flex justify-content-between align-items-center">
            <div className="fw-semibold">
              Result: {outcome.filter((o) => o.ok).length} done
              {outcome.some((o) => !o.ok) ? `, ${outcome.filter((o) => !o.ok).length} could not be changed` : ""}
            </div>
            <Button variant="ghost" size="sm" onClick={onDismissOutcome}>
              Close
            </Button>
          </div>
          <ul className="list-unstyled mb-0 d-flex flex-column gap-1">
            {outcome.map((o) => (
              <li key={o.user_id} className="d-flex gap-2 align-items-start">
                {o.ok ? (
                  <FaCheckCircle size={13} style={{ color: "var(--accent)", marginTop: 3 }} aria-hidden="true" />
                ) : (
                  <FaTimesCircle size={13} style={{ color: "#b42318", marginTop: 3 }} aria-hidden="true" />
                )}
                <span>
                  {o.name || "Person"}
                  {!o.ok && <span style={{ color: "#b42318" }}> · {o.error?.message || "Could not be changed"}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
