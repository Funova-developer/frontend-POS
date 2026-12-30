"use client";

import { useState } from "react";
import { FaChartBar, FaDownload } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { insightsApi, type InsightsApi } from "../lib/api/insightsApi";
import { daysAgoIso, todayIso } from "../lib/autoView";
import { saveFile } from "../lib/saveFile";
import { useAction } from "../lib/useAction";
import { useLoad } from "../lib/useLoad";
import AutoView from "./data/AutoView";
import OutletPage, { Tabs } from "./data/OutletPage";
import Alerts from "./reports/Alerts";
import Button from "./ui/Button";
import FormField from "./ui/FormField";
import Select from "./ui/Select";
import { ErrorState, LoadingState } from "./ui/StateBoxes";

/** Reports the server answers on screen. The Z and X reports are on the Day close page. */
const ON_SCREEN = ["sales", "dishes", "gst", "exceptions", "discounts", "tips", "customers", "tables", "kitchen", "qr", "outlets", "compare", "profit", "pnl"];
const GROUPS: [string, string][] = [["day", "Day"], ["hour", "Hour of the day"], ["item", "Item"], ["category", "Category"], ["payment", "Payment method"], ["channel", "Channel"], ["staff", "Staff"], ["table", "Table"], ["outlet", "Outlet"]];
const WITH: [string, string][] = [["previous", "The period just before"], ["last_week", "The same days a week before"], ["last_year", "A year before"]];
const opt = (rows: [string, string][]) => rows.map(([value, text]) => ({ value, label: text }));

export default function ReportsView() {
  return (
    <OutletPage permissions={["report.view"]} badge="Reports" title="Reports and warnings" icon={<FaChartBar />} subtitle="Sales, items, GST, staff exceptions and profit, for any period. Warnings tell you when something looks wrong.">
      {(outletId) => <Inner outletId={outletId} />}
    </OutletPage>
  );
}

function Inner({ outletId }: { outletId: string }) {
  const [api] = useState(() => insightsApi(outletId));
  const [tab, setTab] = useState<"reports" | "alerts">("reports");
  const { can } = useAuth();
  return (
    <div className="pos-surface p-3 p-md-4">
      <Tabs tabs={[["reports", "Reports"], ["alerts", "Warnings"]]} value={tab} onChange={setTab} />
      {tab === "reports" ? <Reports api={api} canExport={can("report.export", outletId)} /> : <Alerts api={api} canManage={can("report.manage", outletId)} />}
    </div>
  );
}

function Reports({ api, canExport }: { api: InsightsApi; canExport: boolean }) {
  const list = useLoad(() => api.reportList(), [api]);
  const [report, setReport] = useState("sales");
  const [from, setFrom] = useState(daysAgoIso(6));
  const [to, setTo] = useState(todayIso());
  const [group, setGroup] = useState("day");
  const [compare, setCompare] = useState("previous");
  const [all, setAll] = useState(false);
  const { busy, run } = useAction();
  const oneOutlet = report === "gst"; // GST belongs to one registration.
  const query = { from, to, ...(report === "sales" ? { group_by: group } : {}), ...(report === "compare" ? { with: compare } : {}), ...(all && !oneOutlet ? { outlets: "all" } : {}) };
  const valid = from <= to;
  const result = useLoad(() => (valid ? api.report(report, query) : Promise.reject(new Error("The period ends before it starts."))), [api, report, JSON.stringify(query)]);
  const choices = (list.data?.data ?? []).filter((r) => r.allowed && ON_SCREEN.includes(r.key));
  const download = (format: string) => void run(async () => saveFile(await api.exportReport({ ...query, report, format })), { errorTitle: "Could not make the file" });
  const date = (text: string, value: string, set: (v: string) => void) => (
    <div style={{ width: 170 }}><FormField label={text}>{(p) => <input {...p} type="date" className="form-control fv-input" value={value} max={todayIso()} onChange={(e) => e.target.value && set(e.target.value)} />}</FormField></div>
  );
  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap gap-3 align-items-end">
        <div style={{ width: 280 }}><FormField label="Report">{(p) => <Select id={p.id} value={report} onValueChange={setReport} options={choices.length ? choices.map((r) => ({ value: r.key, label: r.label })) : [{ value: "sales", label: "Sales" }]} />}</FormField></div>
        {date("From", from, setFrom)}
        {date("To", to, setTo)}
        {report === "sales" && <div style={{ width: 200 }}><FormField label="Group by">{(p) => <Select id={p.id} value={group} onValueChange={setGroup} options={opt(GROUPS)} />}</FormField></div>}
        {report === "compare" && <div style={{ width: 260 }}><FormField label="Compare with">{(p) => <Select id={p.id} value={compare} onValueChange={setCompare} options={opt(WITH)} />}</FormField></div>}
        {!oneOutlet && <label className="d-flex gap-2 align-items-center mb-2"><input type="checkbox" className="form-check-input m-0" checked={all} onChange={(e) => setAll(e.target.checked)} /> All my outlets</label>}
      </div>
      {canExport && <div className="d-flex gap-2">{["xlsx", "pdf", "csv"].map((f) => <Button key={f} size="sm" variant="secondary" leftIcon={<FaDownload />} disabled={busy || !valid} onClick={() => download(f)}>{f.toUpperCase()}</Button>)}</div>}
      {result.error ? <ErrorState message={result.error} onRetry={result.reload} /> : result.loading || !result.data ? <LoadingState /> : <AutoView data={result.data} skip={["from", "to"]} />}
    </div>
  );
}
