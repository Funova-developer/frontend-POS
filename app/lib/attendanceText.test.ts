import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addDays, addMonths, attendanceErrorText, rupeesToPaise, paiseToInput, balanceLine, correctionProblems, leaveProblems, historyLine, loginsToAdd, loginReport, rangeText, daysText, expandCode, initials, minutesText, monthLabel, parseImport, pinOk, qrLink, registerStats, shiftMinutes, shiftText, staffProblems, timeOk, weekdayOf, weeklyOffText,
} from "./attendanceText.ts";

describe("minutes and days", () => {
  it("writes minutes as hours", () => {
    assert.equal(minutesText(485), "8h 05m");
    assert.equal(minutesText(480), "8h");
    assert.equal(minutesText(45), "45m");
    assert.equal(minutesText(0), "0m");
    assert.equal(minutesText(null), "0m");
  });
  it("writes half days", () => {
    assert.equal(daysText(22), "22");
    assert.equal(daysText(21.5), "21.5");
  });
});

describe("dates", () => {
  it("adds days across month and year ends", () => {
    assert.equal(addDays("2026-12-31", 1), "2027-01-01");
    assert.equal(addDays("2027-03-01", -1), "2027-02-28");
    assert.equal(addDays("2028-03-01", -1), "2028-02-29");
  });
  it("moves between months", () => {
    assert.equal(addMonths("2026-12", 1), "2027-01");
    assert.equal(addMonths("2027-01", -1), "2026-12");
    assert.equal(monthLabel("2026-12"), "December 2026");
  });
  it("knows the weekday", () => {
    assert.equal(weekdayOf("2026-12-25"), 5); // a Friday
    assert.equal(weekdayOf("2026-12-27"), 0);
  });
  it("lists the week off", () => {
    assert.equal(weeklyOffText([0]), "Sun");
    assert.equal(weeklyOffText([6, 0, 0]), "Sun, Sat");
    assert.equal(weeklyOffText([]), "No fixed day off");
  });
});

describe("shifts", () => {
  it("counts a day shift and a night shift", () => {
    assert.equal(shiftMinutes("09:00", "18:00"), 540);
    assert.equal(shiftMinutes("09:00", "18:00", 60), 480);
    assert.equal(shiftMinutes("22:00", "06:00"), 480);
    assert.equal(shiftMinutes("bad", "06:00"), 0);
  });
  it("says when a shift ends the next morning", () => {
    assert.equal(shiftText("09:00", "18:00"), "09:00 to 18:00");
    assert.equal(shiftText("22:00", "06:00"), "22:00 to 06:00 (next morning)");
  });
});

describe("small checks", () => {
  it("checks a PIN and a time", () => {
    assert.ok(pinOk("4821") && pinOk("123456"));
    assert.ok(!pinOk("123") && !pinOk("12a4") && !pinOk("1234567"));
    assert.ok(timeOk("09:30") && timeOk("23:59"));
    assert.ok(!timeOk("24:00") && !timeOk("9:30"));
  });
  it("expands a short code typed at the counter", () => {
    assert.equal(expandCode("7"), "EMP-0007");
    assert.equal(expandCode(" 0042 "), "EMP-0042");
    assert.equal(expandCode("emp-0009"), "EMP-0009");
    assert.equal(expandCode("COOK1"), "COOK1");
    assert.equal(expandCode("12345"), "12345");
  });
  it("makes initials", () => {
    assert.equal(initials("Asha Rawat"), "AR");
    assert.equal(initials("Ravi"), "RA");
    assert.equal(initials("  "), "?");
    assert.equal(initials("Mohan Lal Verma"), "MV");
  });
  it("finds what is wrong with the staff form", () => {
    const f = { name: "A", phone: "12", designation: "", department: "", joining_date: "2027-01-01", pin: "12", device_user_id: "", weekly_off: [0] };
    const p = staffProblems(f, { today: "2026-12-25", creating: true });
    assert.equal(p.length, 4);
    assert.deepEqual(staffProblems({ ...f, name: "Asha", phone: "9876500001", joining_date: "2026-12-01", pin: "4821" }, { today: "2026-12-25", creating: true }), []);
    assert.equal(staffProblems({ ...f, name: "Asha", phone: "", joining_date: "", pin: "1" }, { today: "2026-12-25", creating: false }).length, 0);
  });
});

describe("import file", () => {
  it("reads codes, machine numbers, two kinds of time and in/out", () => {
    const r = parseImport("code,time,direction\nEMP-0007, 2026-12-25 09:02, in\n17;2026-12-25;9:30\n\"EMP-0008\",2026-12-25T18:00:00+05:30");
    assert.deepEqual(r.problems, []);
    assert.deepEqual(r.rows, [
      { employee_code: "EMP-0007", at: "2026-12-25 09:02", direction: "in" },
      { device_user_id: "17", at: "2026-12-25 09:30" },
      { employee_code: "EMP-0008", at: "2026-12-25T18:00:00+05:30" },
    ]);
  });
  it("tells which line is wrong", () => {
    const r = parseImport("EMP-0007,2026-12-25 09:02\nEMP-0008,tomorrow");
    assert.equal(r.rows.length, 1);
    assert.equal(r.problems.length, 1);
    assert.match(r.problems[0], /Line 2/);
  });
  it("accepts an empty file", () => {
    assert.deepEqual(parseImport(""), { rows: [], problems: [] });
  });
});

describe("error words", () => {
  it("uses plain words and keeps the server's count of tries left", () => {
    assert.match(attendanceErrorText("MONTH_LOCKED", ""), /locked/);
    assert.equal(attendanceErrorText("CODE_OR_PIN_WRONG", "Wrong code or PIN. 3 tries left."), "Wrong code or PIN. 3 tries left.");
    assert.match(attendanceErrorText("EMPLOYEE_HAS_HISTORY", "", { days: 3, punches: 1 }), /3 recorded days and 1 punch,/);
    assert.equal(attendanceErrorText("NEW_CODE", "Server words"), "Server words");
    assert.match(attendanceErrorText(undefined, ""), /Could not do that/);
  });
});

describe("qr link and register totals", () => {
  it("builds the link from the server's address, or from this site", () => {
    assert.equal(qrLink("t.o.1.2.sig", "https://app.funova.in/a/", "http://x"), "https://app.funova.in/a/t.o.1.2.sig");
    assert.equal(qrLink("tok", null, "https://console.funova.in"), "https://console.funova.in/a/tok");
  });
  it("adds up the register", () => {
    const t = { present: 20, half_day: 1, absent: 2, unmarked_absent: 1, late_count: 3, overtime_minutes: 60, incomplete: 0 };
    assert.deepEqual(registerStats([{ totals: t }, { totals: t }]), { present: 40, half_day: 2, absent: 4, unmarked: 2, late: 6, overtime: 120, incomplete: 0 });
  });
});

describe("ATT-3 requests and logins", () => {
  it("a leave form: dates, order, length and reason", () => {
  assert.deepEqual(leaveProblems({ from_date: "2027-01-04", to_date: "2027-01-06", reason: "Cousin wedding" }), []);
  assert.ok(leaveProblems({ from_date: "2027-01-06", to_date: "2027-01-04", reason: "Cousin wedding" }).some((p) => /before the first/.test(p)));
  assert.ok(leaveProblems({ from_date: "2027-01-01", to_date: "2027-03-30", reason: "Long" }).some((p) => /60 days/.test(p)));
  assert.ok(leaveProblems({ from_date: "", to_date: "", reason: "" }).length >= 3);
});
  it("a correction form: not in the future, at most 31 days back, times in order", () => {
  const ok = { work_date: "2026-12-23", in_time: "09:05", out_time: "18:00", reason: "Machine was off" };
  assert.deepEqual(correctionProblems(ok, "2026-12-25"), []);
  assert.ok(correctionProblems({ ...ok, work_date: "2026-12-26" }, "2026-12-25").some((p) => /not come yet/.test(p)));
  assert.ok(correctionProblems({ ...ok, work_date: "2026-11-01" }, "2026-12-25").some((p) => /31 days/.test(p)));
  assert.ok(correctionProblems({ ...ok, in_time: "" }, "2026-12-25").some((p) => /came as well/.test(p)));
  assert.ok(correctionProblems({ ...ok, out_time: "25:00" }, "2026-12-25").some((p) => /not valid/.test(p)));
});
  it("a stretch of days reads as one line", () => {
  assert.match(rangeText("2027-01-04", "2027-01-04"), /Mon, 4 Jan 2027/);
  assert.match(rangeText("2027-01-04", "2027-01-06"), /^Mon, 4 Jan to Wed, 6 Jan 2027$/);
});
  it("the balance line says what is left", () => {
  assert.equal(balanceLine({ allowance: 12, used: 2, pending: 0, left: 10 }), "10 of 12 left");
  assert.equal(balanceLine({ allowance: 12, used: 2, pending: 3, left: 10 }), "10 of 12 left (3 waiting)");
  assert.equal(balanceLine({ allowance: null, used: 1, pending: 0, left: null }), "1 day taken");
});
  it("people with a login: those below me are added, the owner and my own level are offered, the rest say why", () => {
  const users = [
    { id: "a", name: "Asha", status: "active", can_manage: true, role_name: "Captain" },
    { id: "b", name: "Boss", status: "active", can_manage: true, role_name: "Owner" },
    { id: "c", name: "Above", status: "active", can_manage: false, role_name: "Outlet manager" },
    { id: "d", name: "Already", status: "active", can_manage: true },
    { id: "e", name: "Gone", status: "active", can_manage: true },
    { id: "f", name: "Off", status: "disabled", can_manage: true },
    { id: "g", name: "Platform", status: "active", realm: "platform", can_manage: true },
    { id: "h", name: "Wide", status: "active", can_manage: true, assignments: [{ scope_type: "tenant", role_name: "Anything" }] },
    { id: "j", name: "FromList", status: "active", can_manage: true, roles: [{ scope_type: "tenant", role_name: "Owner" }] },
    { id: "k", name: "OutletList", status: "active", can_manage: true, roles: [{ scope_type: "outlet", role_name: "Cashier" }] },
    { id: "i", name: "Local", status: "active", can_manage: true, assignments: [{ scope_type: "outlet", role_name: "Cashier" }] },
  ];
  const r = loginsToAdd(users, ["d"], ["e"]);
  assert.deepEqual(r.auto.map((u) => u.id), ["a", "k", "i"]);
  assert.deepEqual(r.manual.map((u) => u.id), ["b", "c", "h", "j"]);
  const rep = loginReport(users, ["d"], ["e"]);
  assert.deepEqual(rep.map((x) => x.why), ["auto", "wide", "peer", "in", "left", "off", "platform", "wide", "wide", "auto", "auto"]);
});
  it("server words are kept where they say how many days are left", () => {
  assert.equal(attendanceErrorText("LEAVE_BALANCE", "Only 2 days are left in 2026, but 3 are asked for.", undefined), "Only 2 days are left in 2026, but 3 are asked for.");
  assert.match(attendanceErrorText("CANNOT_CHANGE_OWN", "x", undefined), /your own/);
});
});

describe("history of a day", () => {
  it("says what changed, in words", () => {
    const h = historyLine({ action: "manual", before: { status: "present", worked_minutes: 480 }, after: { status: "half_day", worked_minutes: 240 } });
    assert.equal(h.title, "Set by hand");
    assert.deepEqual(h.changes, ["Present → Half day", "Worked: 8h → 4h"]);
  });
  it("a first write has no before", () => {
    assert.deepEqual(historyLine({ action: "manual", before: null, after: { status: "absent" } }).changes, ["Written as Absent"]);
  });
  it("unknown actions still read well", () => {
    assert.equal(historyLine({ action: "some_new_thing", before: null, after: null }).title, "Some new thing");
  });
});

it("payroll: rupees typed by a person become paise, and nonsense is refused", () => {
  assert.equal(rupeesToPaise("18000"), 1_800_000);
  assert.equal(rupeesToPaise(" ₹1,250.50 "), 125_050);
  assert.equal(rupeesToPaise("0"), null);
  assert.equal(rupeesToPaise("-5"), null);
  assert.equal(rupeesToPaise("12.345"), null);
  assert.equal(rupeesToPaise("abc"), null);
  assert.equal(paiseToInput(125_050), "1250.5");
  assert.equal(paiseToInput(null), "");
  assert.match(attendanceErrorText("RUN_CHANGED", ""), /Work it out again/);
});

import { boardCounts, hiddenEmployees } from "./attendanceRank.ts";
describe("people above the viewer", () => {
  it("hides login holders missing from the identity list, never himself and never people without a login", () => {
    const staff = [{ id: "e1", user_id: "u-owner" }, { id: "e2", user_id: "u-peer" }, { id: "e3", user_id: "u-me" }, { id: "e4", user_id: null }];
    assert.deepEqual([...hiddenEmployees(staff, new Set(["u-peer", "u-me"]), "u-me")], ["e1"]);
    assert.deepEqual([...hiddenEmployees(staff, new Set(), "u-me")].sort(), ["e1", "e2"]);
  });
  it("counts the board again from the people who are shown", () => {
    const p = (o: object) => ({ status: null, state: "pending", late_minutes: 0, inside_now: false, ...o }) as never;
    const c = boardCounts([p({ status: "present", late_minutes: 5 }), p({ status: "absent" }), p({ status: "leave_paid" }), p({ state: "not_in_yet" })]);
    assert.deepEqual(c, { total: 4, present: 1, half_day: 0, absent: 1, not_in_yet: 1, week_off: 0, on_leave: 1, incomplete: 0, late: 1, inside_now: 0 });
  });
});

import { csvCell, filterRegister, registerCsv, registerPrintHtml, registerRoles, usedStatuses } from "./attendanceRegister.ts";
describe("the monthly register", () => {
  const totals = { present: 1, half_day: 0, absent: 1, late_count: 0, overtime_minutes: 90, payable_days: 1.5 };
  const person = (name: string, code: string, designation: string | null, statuses: Array<string | null>) => ({
    employee_id: code, name, code, designation, totals, cells: statuses.map((status) => ({ status, state: "recorded", unmarked: false, flags: [], worked: 0, in_at: null, out_at: null, manual: false })),
  }) as never;
  const people = [person("Aarti", "EMP-1", "Cashier", ["present", "absent"]), person("Ashok Mishra", "EMP-2", "Technician", ["week_off", null])];
  it("lists roles once, and filters by words and role", () => {
    assert.deepEqual(registerRoles([{ designation: "Cashier" }, { designation: " Cashier " }, { designation: null }, { designation: "Manager" }]), ["Cashier", "Manager"]);
    assert.equal(filterRegister(people, "ash", "").length, 1);
    assert.equal(filterRegister(people, "emp-1", "").length, 1);
    assert.equal((filterRegister(people, "", "Technician")[0] as unknown as { name: string }).name, "Ashok Mishra");
    assert.equal(filterRegister(people, "aarti", "Technician").length, 0);
  });
  it("explains only the letters that appear, and always the three main ones", () => {
    assert.deepEqual(usedStatuses(people), ["present", "half_day", "absent", "week_off"]);
  });
  it("writes a spreadsheet that holds the people given, and never a live formula", () => {
    const csv = registerCsv({ days: ["2027-01-01", "2027-01-02"] }, people).split("\r\n");
    assert.equal(csv[0], "Code,Name,Role,1 Fri,2 Sat,Present,Half days,Absent,Late,Overtime,Days to pay for");
    assert.equal(csv[1], "EMP-1,Aarti,Cashier,P,A,1,0,1,0,1h 30m,1.5");
    assert.equal(csv[2], "EMP-2,Ashok Mishra,Technician,W,,1,0,1,0,1h 30m,1.5");
    assert.equal(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
    assert.equal(csvCell('a, "b"'), '"a, ""b"""');
    assert.equal(csvCell(-2), "-2");
  });
  it("keeps a name from breaking the printed page", () => {
    const html = registerPrintHtml({ outlet: "Main <b>", month: "2027-01", days: ["2027-01-01"], holidays: [], people: [person("<img src=x>", "E1", null, ["present"])] });
    assert.ok(!html.includes("<img src=x>") && html.includes("&lt;img src=x&gt;") && html.includes("Main &lt;b&gt;"));
  });
});

import { insightLines } from "./attendanceInsights.ts";
describe("what stands out in the insights", () => {
  const person = (id: string, name: string, rate: number | null, absent: number) => ({ employee_id: id, code: id, name, designation: null, came_days: 0, absent_days: absent, late_count: 0, overtime_minutes: 0, payable_days: 0, rate });
  const data = {
    from: "2027-01-01", to: "2027-01-31", days: 31,
    kpi: { rate: 88, previous_rate: 91.5, average_worked_minutes: 0, late_count: 0, late_minutes: 0, overtime_minutes: 0, absent_days: 6, people_count: 3 },
    split: { came: 0, half_day: 0, absent: 0, leave: 0, off: 0 }, daily: [],
    weekdays: [{ weekday: 1, absent: 4 }, { weekday: 3, absent: 2 }],
    people: [person("a", "Aarti", 100, 0), person("b", "Boss", 100, 0), person("c", "Chetan", 70, 4)],
    late_leaders: [{ employee_id: "b", name: "Boss", late_count: 3 }, { employee_id: "c", name: "Chetan", late_count: 2 }],
  } as never;
  it("writes the rate, the worst weekday, the regulars and who missed most", () => {
    const t = insightLines(data, new Set(), false).map((l) => l.text);
    assert.equal(t.length, 4);
    assert.match(t[0], /88% .* down 3.5 points/);
    assert.match(t[1], /Monday .* 4 absent days/);
    assert.match(t[2], /2 people came on every working day/);
    assert.match(t[3], /Chetan was absent the most: 4 days/);
  });
  it("names the latest-coming person only with punching on, and never a hidden person", () => {
    const t = insightLines(data, new Set(["b", "c"]), true).map((l) => l.text);
    assert.ok(!t.some((x) => /Boss|Chetan/.test(x)));
    assert.equal(insightLines(data, new Set(["b"]), true).some((l) => /Chetan was late most often: 2 times/.test(l.text)), true);
    assert.equal(insightLines(data, new Set(), false).some((l) => /late/.test(l.text)), false);
  });
});
