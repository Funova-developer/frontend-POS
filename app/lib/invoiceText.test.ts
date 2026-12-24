import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { blankLine, estimate, gstinCheckChar, gstinProblem, hsnProblem, ifscProblem, invoiceErrorText, isIntra, lineBefore, lineProblems, lineToBody, panOfGstin, partyBody, partyProblems, blankParty, rowLook, sendText, stateOfGstin, whatsappLink, whatsappNumber, mailtoLink, emailLooksRight } from "./invoiceText.ts";

const real = (first14: string) => first14 + gstinCheckChar(first14);

describe("GSTIN", () => {
  const good = real("05ABCDE1234F1Z");
  it("accepts a correct GSTIN and reads its state and PAN", () => {
    assert.equal(gstinProblem(good), null);
    assert.equal(stateOfGstin(good), "Uttarakhand");
    assert.equal(panOfGstin(good), "ABCDE1234F");
  });
  it("catches a short, badly shaped, wrong state or mistyped one", () => {
    assert.match(gstinProblem("05ABC")!, /15/);
    assert.match(gstinProblem("ABCDE1234F1Z5XY")!, /shape/);
    assert.match(gstinProblem(real("99ABCDE1234F1Z"))!, /state/);
    const typo = good.slice(0, 5) + (good[5] === "X" ? "Y" : "X") + good.slice(6);
    assert.match(gstinProblem(typo)!, /last character/);
  });
  it("is not fooled by small letters or spaces around it", () => { assert.equal(gstinProblem(` ${good.toLowerCase()} `), null); });
});

describe("other numbers", () => {
  it("HSN is 4 to 8 digits", () => { assert.equal(hsnProblem("9504"), null); assert.ok(hsnProblem("95")); assert.ok(hsnProblem("95A4")); assert.ok(hsnProblem("123456789")); });
  it("IFSC has the 0 in the fifth place", () => { assert.equal(ifscProblem("SBIN0001234"), null); assert.ok(ifscProblem("SBIN1001234")); assert.ok(ifscProblem("SBI0001234")); });
});

describe("lines", () => {
  const L = (o: Partial<ReturnType<typeof blankLine>>) => ({ ...blankLine("k"), description: "Game card", hsn_sac: "9504", rate: "250", ...o });
  it("a good line has no problem and becomes paise", () => {
    assert.deepEqual(lineProblems(L({})), {});
    assert.deepEqual(lineToBody(L({ quantity: "2", discount: "50.50" })), { description: "Game card", hsn_sac: "9504", quantity: 2, rate_paise: 25000, discount_paise: 5050, gst_bp: 1800 });
  });
  it("finds every wrong box", () => {
    const p = lineProblems(L({ description: " ", hsn_sac: "1", quantity: "0", rate: "abc" }));
    assert.deepEqual(Object.keys(p).sort(), ["description", "hsn_sac", "quantity", "rate"]);
    assert.ok(lineProblems(L({ quantity: "1.2345" })).quantity);
    assert.ok(lineProblems(L({ discount: "300" })).discount);
  });
  it("works out a line before GST", () => { assert.equal(lineBefore(L({ quantity: "3", discount: "50" })), 70000); assert.equal(lineBefore(L({ rate: "" })), null); });
});

describe("estimate", () => {
  const lines = [{ ...blankLine("a"), rate: "1000", quantity: "2" }];
  it("adds tax on top and splits it inside the state", () => {
    const e = estimate(lines, { inclusive: false, intra: true });
    assert.deepEqual(e, { taxable: 200000, tax: 36000, total: 236000, cgst: 18000, sgst: 18000, igst: 0 });
  });
  it("uses IGST for another state", () => { const e = estimate(lines, { inclusive: false, intra: false }); assert.equal(e.igst, 36000); assert.equal(e.cgst, 0); });
  it("takes the tax out when rates include GST", () => { const e = estimate([{ ...blankLine("a"), rate: "118" }], { inclusive: true, intra: true }); assert.equal(e.total, 11800); assert.equal(e.taxable, 10000); assert.equal(e.tax, 1800); });
  it("an odd paisa of tax goes to SGST so the halves add up", () => { const e = estimate([{ ...blankLine("a"), rate: "0.05", gst_bp: 1800 }], { inclusive: false, intra: true }); assert.equal(e.cgst + e.sgst, e.tax); });
});

describe("clients", () => {
  it("only a name is needed", () => { assert.deepEqual(partyProblems({ ...blankParty(), name: "Acme" }, { gstinRequired: false, addressRequired: false }), {}); });
  it("checks GSTIN, PAN against the GSTIN, PIN and email", () => {
    const g = real("05ABCDE1234F1Z");
    const p = partyProblems({ ...blankParty(), name: "A", gstin: "bad", pan: "ZZZZZ9999Z", pincode: "12", email: "x" }, { gstinRequired: false, addressRequired: true });
    assert.deepEqual(Object.keys(p).sort(), ["address_line1", "email", "gstin", "name", "pincode"]);
    assert.ok(partyProblems({ ...blankParty(), name: "Acme", gstin: g, pan: "ZZZZZ9999Z" }, { gstinRequired: false, addressRequired: false }).pan);
  });
  it("leaves empty boxes out and writes GSTIN in capitals", () => { assert.deepEqual(partyBody({ ...blankParty(), name: " Acme ", gstin: "abc" }), { name: "Acme", gstin: "ABC" }); });
});

describe("words", () => {
  it("same state is CGST+SGST, else IGST", () => { assert.equal(isIntra("05", "05"), true); assert.equal(isIntra("05", "07"), false); assert.equal(isIntra(null, "07"), false); });
  it("a late issued invoice says Overdue", () => {
    assert.equal(rowLook({ status: "issued", is_overdue: true, doc_type: "invoice" }).label, "Overdue");
    assert.equal(rowLook({ status: "paid", is_overdue: false, doc_type: "invoice" }).label, "Paid");
    assert.equal(rowLook({ status: "issued", is_overdue: false, doc_type: "credit_note" }).label, "Credit note");
  });
  it("known errors have plain words, others keep the server text", () => {
    assert.match(invoiceErrorText("INVOICE_HAS_PAYMENTS", "x"), /payments/);
    assert.equal(invoiceErrorText("SOMETHING_NEW", "From the server"), "From the server");
  });
});

describe("sending", () => {
  it("makes a wa.me number from a 10 digit Indian number and refuses nonsense", () => {
    assert.equal(whatsappNumber("98765 43210"), "919876543210"); assert.equal(whatsappNumber("+91 98765-43210"), "919876543210"); assert.equal(whatsappNumber("12345"), null);
    assert.equal(whatsappLink("9876543210", "Hi there"), "https://wa.me/919876543210?text=Hi%20there"); assert.equal(whatsappLink("abc", "x"), null);
  });
  it("makes a mail link with the words safely encoded", () => { assert.equal(mailtoLink("a@b.in", "Tax invoice 1", "Hello\nBye"), "mailto:a%40b.in?subject=Tax%20invoice%201&body=Hello%0ABye"); assert.equal(emailLooksRight("a@b"), false); assert.equal(emailLooksRight("a@b.in"), true); });
  it("writes the message with the amount still to pay", () => {
    const t = sendText({ invoice_no: "RST/1", doc_type: "invoice", buyer: { name: "Acme" }, seller: { legal_name: "Game On" }, due_paise: 118000, grand_total_paise: 118000, due_date: "2026-12-31" }, (p) => `Rs ${p / 100}`);
    assert.equal(t.subject, "Tax invoice RST/1 from Game On"); assert.match(t.body, /Hello Acme/); assert.match(t.body, /Amount to pay: Rs 1180, due by 31\/12\/2026/);
  });
});
