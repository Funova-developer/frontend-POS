"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AttendanceApi } from "../../lib/api/attendanceApi";
import { listAllUsers } from "../../lib/attendanceUsers";
import { type IdentityUser } from "../../lib/api/types";
import { loginReport, type LoginUser } from "../../lib/attendanceText";
import { useToast } from "../../context/ToastContext";
import { errText } from "./shared";

const asLogin = (u: IdentityUser): LoginUser => ({ id: u.id, name: u.name, phone: u.phone, status: u.status, realm: u.realm, is_platform_admin: u.is_platform_admin, can_manage: u.can_manage, role: u.role, role_name: u.role_name, assignments: u.assignments, roles: u.roles as LoginUser["roles"] });

/**
 * People who already have a login at this outlet should be in attendance without being typed in twice (the owner and general managers are not added by themselves: use Add from logins in the Staff tab).
 * A manager who opens this page adds them quietly, each time he opens the page (it is safe to repeat, nobody is added twice): the people below him are added;
 * the owner and general managers are listed to choose from, because they usually do not punch.
 */
export default function LoginSync({ api, outletId, onChanged }: { api: AttendanceApi; outletId: string; onChanged: () => void }) {
  const toast = useToast();
  const [syncError, setSyncError] = useState<string | null>(null);
  const [summary, setSummary] = useState<{ total: number; inside: number; failed: string[] } | null>(null);
  const ran = useRef<string | null>(null);

  const send = useCallback(async (people: LoginUser[]) => {
    return api.fromLogins(people.map((u) => ({ user_id: u.id, name: u.name, phone: u.phone ?? null, designation: u.assignments?.[0]?.role_name ?? u.role_name ?? null })));
  }, [api]);

  const check = useCallback(async () => {
    const [users, linked] = await Promise.all([listAllUsers({ status: "active", outlet_id: outletId }), api.loginsLinked()]);
    const list = users.map(asLogin);
    const rep = loginReport(list, linked.linked.map((l) => l.user_id), linked.left_logins);
    const auto = rep.filter((r) => r.why === "auto").map((r) => r.user);
    let failed: string[] = []; let added = 0;
    if (auto.length) {
      const r = await send(auto);
      added = r.created;
      failed = r.results.filter((x) => x.result === "failed").map((x) => `${auto.find((u) => u.id === x.user_id)?.name ?? "Someone"}: ${x.reason ?? "could not be added"}`);
      if (r.created > 0) { toast.success(`${r.created} ${r.created === 1 ? "person" : "people"} with a login ${r.created === 1 ? "was" : "were"} added to attendance.`); onChanged(); }
    }
    setSummary({ total: rep.length, inside: rep.filter((r) => r.why === "in").length + added, failed });
  }, [api, outletId, onChanged, send, toast]);

  useEffect(() => {
    if (ran.current === outletId) return;
    // Marked as done only when the timer really fires: in development React runs every effect twice, and the first timer is cancelled.
    const t = setTimeout(() => { ran.current = outletId; void check().then(() => setSyncError(null)).catch((e) => setSyncError(`People with a login could not be added: ${errText(e)}`)); }, 0);
    return () => clearTimeout(t);
  }, [outletId, check]);

  if (syncError) return <div className="alert alert-warning py-2 px-3" role="alert" style={{ fontSize: "0.85rem" }}>{syncError}</div>;
  if (summary && summary.failed.length) return <div className="alert alert-warning py-2 px-3" role="alert" style={{ fontSize: "0.85rem" }}><strong>Some people with a login could not be added:</strong> {summary.failed.join(" · ")}</div>;
  return null;
}
