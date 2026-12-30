import type { Expense } from "../../lib/api/expenseApi";
import { PAID_FROM_TEXT, BILL_TEXT } from "../../lib/expenseText";
import { formatRupees } from "../../lib/money";

const esc = (s: string | null | undefined) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

/** Opens a clean printable list of the expenses in a new tab, with the browser's Print / Save as PDF ready to use. Nothing is sent anywhere. */
export function openPrintReport(opts: { outlet: string; periodText: string; filterText: string; rows: Expense[]; total: number }): boolean {
  const w = window.open("", "_blank");
  if (!w) return false;
  const body = opts.rows.map((r) => `<tr class="${r.status === "voided" ? "off" : ""}"><td>${esc(r.expense_date)}</td><td>EXP-${String(r.expense_no).padStart(5, "0")}</td><td><b>${esc(r.description)}</b><br><span>${esc(r.category_name)}${r.paid_to ? ` · to ${esc(r.paid_to)}` : ""}${r.status === "voided" ? " · CANCELLED" : ""}</span></td>
    <td>${esc(r.paid_from === "drawer" && r.counter_name ? `${r.counter_name}'s drawer` : PAID_FROM_TEXT[r.paid_from].title)}</td><td>${esc(BILL_TEXT[r.bill_type].title)}${r.bill_number ? `<br><span>No. ${esc(r.bill_number)}</span>` : ""}</td><td class="n">${esc(formatRupees(r.amount_paise))}</td></tr>`).join("");
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Expenses - ${esc(opts.outlet)}</title><style>
    body{font:13px/1.45 system-ui,Segoe UI,Arial,sans-serif;color:#14181F;margin:28px}h1{font-size:20px;margin:0 0 2px}.sub{color:#5B6472;margin-bottom:16px}
    table{width:100%;border-collapse:collapse}th{text-align:left;font-size:11.5px;color:#5B6472;border-bottom:2px solid #14181F;padding:6px 8px}td{padding:7px 8px;border-bottom:1px solid #E2E6EC;vertical-align:top}
    td span{color:#5B6472;font-size:12px}.n{text-align:right;white-space:nowrap;font-weight:700}tr.off td{color:#8a93a0;text-decoration:line-through}tfoot td{border-top:2px solid #14181F;font-weight:800;font-size:14px}
    .bar{position:sticky;top:0;background:#fff;padding:0 0 12px}button{font:600 14px system-ui;padding:9px 18px;border-radius:9px;border:0;background:#1D5BD8;color:#fff;cursor:pointer}@media print{.bar{display:none}body{margin:12mm}}
  </style></head><body><div class="bar"><button onclick="window.print()">Print or save as PDF</button></div>
  <h1>Expenses · ${esc(opts.outlet)}</h1><div class="sub">${esc(opts.periodText)}${opts.filterText ? ` · ${esc(opts.filterText)}` : ""} · ${opts.rows.length} ${opts.rows.length === 1 ? "expense" : "expenses"} · printed ${esc(new Date().toLocaleString("en-IN"))}</div>
  <table><thead><tr><th>Date</th><th>No.</th><th>Expense</th><th>Paid from</th><th>Bill</th><th style="text-align:right">Amount</th></tr></thead><tbody>${body}</tbody>
  <tfoot><tr><td colspan="5" style="text-align:right">Total (cancelled ones not counted)</td><td class="n">${esc(formatRupees(opts.total))}</td></tr></tfoot></table></body></html>`);
  w.document.close();
  return true;
}
