import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePayout, parseSettlement } from "./settlementFile.ts";

test("reads a payout file with a header and quoted cells", () => {
  const rows = parseSettlement('payment id,amount,fee,tax,settled on\n"pay_1",100.50,2,0.36,2026-12-29\npay_2,10,,,2026-12-29\n');
  assert.deepEqual(rows[0], { gateway_payment_id: "pay_1", amount_paise: 10050, fee_paise: 200, tax_paise: 36, settled_on: "2026-12-29" });
  assert.equal(rows[1].fee_paise, 0);
});

test("says which line is wrong", () => {
  assert.throws(() => parseSettlement("id,amount\npay_1,abc,0,0,2026-12-29"), /Line 2/);
  assert.throws(() => parseSettlement(""), /no payment/);
});

test("reads a delivery payout, empty deductions count as zero", () => {
  const [r] = parsePayout("order,value,commission,gst,tcs,tds,other,received\nZ1,500,100,18,,,,382");
  assert.equal(r.gross_paise, 50000);
  assert.equal(r.tcs_paise, 0);
  assert.equal(r.net_paise, 38200);
  assert.throws(() => parsePayout("Z1,500"), /Line 1/);
});
