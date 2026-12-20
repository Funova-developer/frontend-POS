"use client";

import { useEffect, useMemo, useState } from "react";
import { FaCheckCircle, FaMinusCircle, FaTimesCircle } from "react-icons/fa";
import PasswordInput from "./PasswordInput";
import Button from "./ui/Button";
import Select from "./ui/Select";
import Modal from "./ui/Modal";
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
  if (u.can_manage === false) return "Has more access than you";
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
  /** Return true when it worked, so the review window closes; false keeps it open for another try. */
  onApply: (ids: string[]) => Promise<boolean> | void;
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
  const peopleWord = (n: number) => (n === 1 ? "person" : "people");

  const run = async () => {
    const ok = await onApply(willChange.map((u) => u.id));
    if (ok !== false) setOpen(false);
  };

  return (
    <div className="pos-surface p-3 d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-center gap-3">
        <div className="d-flex flex-column me-auto">
          <span className="fw-semibold" style={{ fontSize: "0.9rem" }}>
            {people.length} {peopleWord(people.length)} selected
          </span>
          <span style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
            {willChange.length === 0 ? (
              <>{verb}: nothing to change</>
            ) : (
              <>
                {verb}: <strong>{willChange.length}</strong> will change
                {skipped.length > 0 && <>, {skipped.length} left as they are</>}
              </>
            )}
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

        <Button variant="primary" size="sm" onClick={() => setOpen(true)} disabled={people.length === 0} style={{ whiteSpace: "nowrap" }}>
          Review
        </Button>
        <Button variant="ghost" size="sm" onClick={onClear}>
          Clear
        </Button>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        dismissible={!busy}
        size="lg"
        title={willChange.length > 0 ? `${verb} ${willChange.length} ${peopleWord(willChange.length)}?` : `${verb}: nothing to change`}
        description={
          willChange.length > 0
            ? "Check who will change and who will be left alone, then confirm."
            : "Everyone you selected is already in this state, or cannot be changed here."
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              {willChange.length > 0 ? "Cancel" : "Close"}
            </Button>
            {willChange.length > 0 && (
              <Button variant={action === "archive" || action === "disable" ? "danger" : "primary"} loading={busy} disabled={!canRun} onClick={() => void run()}>
                {verb} {willChange.length}
              </Button>
            )}
          </>
        }
      >
        <div className="d-flex flex-column gap-3">
          {willChange.length > 0 && (
            <div className="pos-surface-muted p-3">
              <div className="fw-semibold mb-2 d-flex align-items-center gap-2" style={{ fontSize: "0.84rem" }}>
                <FaCheckCircle size={14} style={{ color: "var(--accent)" }} aria-hidden="true" /> Will be {LABEL[action].done} ({willChange.length})
              </div>
              <ul className="list-unstyled mb-0 d-flex flex-column gap-1" style={{ fontSize: "0.86rem" }}>
                {willChange.map((u) => (
                  <li key={u.id}>{u.name}</li>
                ))}
              </ul>
            </div>
          )}

          {skipped.length > 0 && (
            <div className="pos-surface-muted p-3">
              <div className="fw-semibold mb-2 d-flex align-items-center gap-2" style={{ fontSize: "0.84rem" }}>
                <FaMinusCircle size={14} style={{ color: "var(--text-secondary)" }} aria-hidden="true" /> Left as they are ({skipped.length})
              </div>
              <ul className="list-unstyled mb-0 d-flex flex-column gap-1" style={{ fontSize: "0.86rem" }}>
                {skipped.map(({ user, reason }) => (
                  <li key={user.id}>
                    {user.name} <span style={{ color: "var(--text-secondary)" }}>· {reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {needsPassword && willChange.length > 0 && (
            <div>
              <label className="fw-semibold mb-1 d-block" style={{ fontSize: "0.84rem" }} htmlFor="bulk-archive-password">
                Your password
              </label>
              <PasswordInput
                id="bulk-archive-password"
                placeholder="Enter your password to confirm"
                value={password}
                onChange={(e) => onPasswordChange(e.target.value)}
                autoComplete="current-password"
              />
              <div className="fv-hint mt-1">Archiving removes people from the team. They can be restored later.</div>
            </div>
          )}
        </div>
      </Modal>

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
