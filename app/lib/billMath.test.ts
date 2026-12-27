import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeBill, effectiveInclusive, type BillLineIn, type BillOptions } from './billMath.ts';

const base: BillOptions = { service_charge_bp: 0, charge_gst: true, rounding: 'none' };
const line = (id: string, price: number, qty: number, bp: number, inclusive: boolean): BillLineIn => ({ id, unit_price_paise: price, quantity: qty, tax_rate_bp: bp, tax_inclusive: inclusive });

describe('bill math', () => {
  it('exclusive price: GST is added on top and split into CGST and SGST', () => {
    const b = computeBill([line('a', 28_000, 2, 500, false)], base);
    assert.equal(b.subtotal_paise, 56_000); assert.equal(b.taxable_paise, 56_000); assert.equal(b.cgst_paise, 1_400); assert.equal(b.sgst_paise, 1_400); assert.equal(b.grand_total_paise, 58_800);
  });
  it('inclusive price: the guest pays the menu price, the tax is taken out of it', () => {
    const b = computeBill([line('a', 10_500, 1, 500, true)], base);
    assert.equal(b.grand_total_paise, 10_500); assert.equal(b.taxable_paise, 10_000); assert.equal(b.cgst_paise, 250); assert.equal(b.sgst_paise, 250);
  });
  it('the same menu gives a bigger bill when exclusive and the same bill when inclusive', () => {
    const items = (inc: boolean) => [line('a', 11_800, 1, 1800, inc), line('b', 5_000, 3, 500, inc)];
    assert.equal(computeBill(items(true), base).grand_total_paise, 11_800 + 15_000);
    assert.equal(computeBill(items(false), base).grand_total_paise, 11_800 + 2_124 + 15_000 + 750);
  });
  it('the parts always add up: discount shared over lines, CGST+SGST = tax, total = taxable + tax', () => {
    for (const inc of [true, false]) {
      const b = computeBill([line('a', 3_333, 3, 500, inc), line('b', 12_345, 1, 1800, inc), line('c', 999, 7, 1200, inc)], { ...base, discount: { type: 'amount', value_paise: 1_001 } });
      assert.equal(b.lines.reduce((s, l) => s + l.discount_paise, 0), 1_001);
      assert.equal(b.cgst_paise + b.sgst_paise, b.tax_paise);
      assert.equal(b.tax_by_rate.reduce((s, r) => s + r.tax_paise, 0), b.tax_paise);
      assert.equal(b.grand_total_paise, b.lines.reduce((s, l) => s + l.line_total_paise, 0));
      if (!inc) assert.equal(b.grand_total_paise, b.taxable_paise + b.tax_paise);
    }
  });
  it('percent discount, and a discount bigger than the bill is refused', () => {
    assert.equal(computeBill([line('a', 10_000, 1, 0, false)], { ...base, discount: { type: 'percent', value_bp: 1000 } }).grand_total_paise, 9_000);
    assert.throws(() => computeBill([line('a', 10_000, 1, 0, false)], { ...base, discount: { type: 'amount', value_paise: 10_001 } }), /more than the bill/);
  });
  it('service charge is taken on the taxable value and carries GST at the rate of its line', () => {
    const b = computeBill([line('a', 10_000, 1, 500, false)], { ...base, service_charge_bp: 1000 });
    assert.equal(b.service_charge_paise, 1_000); assert.equal(b.service_charge_tax_paise, 50); assert.equal(b.grand_total_paise, 10_000 + 500 + 1_000 + 50);
    const inc = computeBill([line('a', 10_500, 1, 500, true)], { ...base, service_charge_bp: 1000 });
    assert.equal(inc.service_charge_paise, 1_000); assert.equal(inc.grand_total_paise, 10_500 + 1_000 + 50);
  });
  it('rounding shows as its own line and never changes the tax; a tip comes after rounding with no GST', () => {
    const b = computeBill([line('a', 10_049, 1, 0, false)], { ...base, rounding: 'nearest_rupee', tip_paise: 2_000 });
    assert.equal(b.before_rounding_paise, 10_049); assert.equal(b.grand_total_paise, 10_000); assert.equal(b.round_off_paise, -49); assert.equal(b.payable_paise, 12_000);
    assert.equal(computeBill([line('a', 10_001, 1, 0, false)], { ...base, rounding: 'up' }).grand_total_paise, 10_100);
    assert.equal(computeBill([line('a', 10_099, 1, 0, false)], { ...base, rounding: 'down' }).grand_total_paise, 10_000);
  });
  it('complimentary: everything is free, no tax, no service charge, no tip', () => {
    const b = computeBill([line('a', 10_000, 2, 1800, false)], { ...base, complimentary: true, service_charge_bp: 1000, tip_paise: 500 });
    assert.equal(b.discount_paise, 20_000); assert.equal(b.grand_total_paise, 0); assert.equal(b.tax_paise, 0); assert.equal(b.service_charge_paise, 0); assert.equal(b.payable_paise, 0);
  });
  it('a business that may not charge GST (composition / unregistered) bills the plain price', () => {
    const b = computeBill([line('a', 10_000, 1, 500, false)], { ...base, charge_gst: false });
    assert.equal(b.tax_paise, 0); assert.equal(b.grand_total_paise, 10_000);
  });
  it('a bill with nothing on it is refused; tax display overrides what an item says', () => {
    assert.throws(() => computeBill([], base), /nothing to bill/);
    assert.equal(effectiveInclusive('per_item', true), true); assert.equal(effectiveInclusive('inclusive', false), true); assert.equal(effectiveInclusive('exclusive', true), false);
  });
  it('odd quantities (1.5 kg) and tiny amounts keep paise exact', () => {
    const b = computeBill([line('a', 333, 1.5, 500, false)], base);
    assert.equal(b.subtotal_paise, 500); assert.equal(b.grand_total_paise, 526);   // 5% of 500 = 25: CGST and SGST are 12.5 each and each rounds up to 13
  });
});
