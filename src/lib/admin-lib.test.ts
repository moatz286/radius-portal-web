import { describe, expect, it } from 'vitest';
import type { Transaction } from './admin-types';
import { toCsv } from './csv';
import { concatBytes, ticketBytes } from './printing/escpos';
import { rawbtUrl } from './printing/rawbt';
import { printCss } from './printing/css';
import { emptyPlanForm, planFormToPayload, planToForm } from './plan-form';
import { cleanAmountInput, cleanCodeInput, parseAmount, parseInteger } from './input';
import { addDays, formatDateTime, formatDay, khartoumDay } from './khartoum';
import { quote, shiftTotals } from './shift';
import { describeBytes, formatMoney, sumMoney } from './format';
import { withQuery } from './admin-api';

describe('Khartoum time', () => {
  it('puts 23:30 UTC on the next Khartoum day (UTC+2)', () => {
    expect(khartoumDay(new Date('2026-11-27T23:30:00Z'))).toBe('2026-11-28');
    expect(khartoumDay(new Date('2026-11-27T21:59:00Z'))).toBe('2026-11-27');
  });
  it('shows times in Khartoum, in Western digits even in Arabic', () => {
    expect(formatDateTime('2026-11-27T10:00:00Z', 'ar')).toMatch(/12:00/);
    expect(formatDateTime('2026-11-27T10:00:00Z', 'ar')).toMatch(/2026/);
    expect(formatDateTime(null, 'en')).toBe('—');
  });
  it('shows a calendar day without shifting it', () => {
    expect(formatDay('2026-01-01', 'en')).toMatch(/1 Jan 2026/);
  });
  it('adds days across a month end', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('typed input', () => {
  it('understands Arabic digits and decimal marks in amounts', () => {
    expect(cleanAmountInput('١٢٣٫٥٠٠')).toBe('123.50');
    expect(parseAmount('١٬٥٠٠')).toBe('1500');
    expect(parseAmount('0')).toBeNull();
    expect(parseAmount('12.345')).toBe('12.34');
    expect(parseAmount('abc')).toBeNull();
  });
  it('reads whole numbers in any digits', () => {
    expect(parseInteger('٥٠')).toBe(50);
    expect(parseInteger('۱۲')).toBe(12);
    expect(parseInteger('5.5')).toBeNaN();
    expect(parseInteger('')).toBeNaN();
  });
  it('cleans codes to capitals and digits', () => {
    expect(cleanCodeInput(' ab-12 ٣')).toBe('AB123');
  });
});

describe('csv', () => {
  it('quotes cells and defuses spreadsheet formulas', () => {
    const csv = toCsv([['a,b', '=SUM(1)', 'say "hi"'], ['ok']]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain('"a,b",\'=SUM(1),"say ""hi"""');
    expect(csv).toContain('\r\nok\r\n');
  });
});

describe('money', () => {
  it('keeps an amount left to right in Arabic text', () => {
    expect(formatMoney('1500.00', 'ar')).toBe('⁦1,500 SDG⁩');
  });
  it('sums without floating point drift', () => {
    expect(sumMoney(['0.10', '0.20'])).toBe('0.30');
  });
  it('describes traffic', () => {
    expect(describeBytes(5 * 1024 ** 3)).toEqual({ unit: 'gb', value: 5 });
    expect(describeBytes(1.5 * 1024 ** 2)).toEqual({ unit: 'mb', value: 1.5 });
  });
});

describe('quote', () => {
  it('rounds the discounted price half up, as the API does', () => {
    expect(quote('1500.00', 2, '0')).toEqual({ retail: '3000.00', walletCost: '3000.00' });
    expect(quote('1500.00', 2, '10')).toEqual({ retail: '3000.00', walletCost: '2700.00' });
    expect(quote('0.05', 1, '10')).toEqual({ retail: '0.05', walletCost: '0.05' }); // 0.045 rounds up
    expect(quote('100.00', 3, '33.33')).toEqual({ retail: '300.00', walletCost: '200.01' });
  });
});

const tx = (over: Partial<Transaction>): Transaction => ({ id: 'x', type: 'VOUCHER_SALE', status: 'SUCCEEDED', amount: '-900.00', balanceAfter: '0.00', resellerId: 'r1', batchId: 'b', meta: { planCode: 'DAY', quantity: 2, unitPrice: '500.00' }, createdAt: '2026-11-27T10:00:00Z', ...over });

describe('shift totals', () => {
  it('counts one Khartoum day, leaves out refunded sales, and separates cash from the wallet cost', () => {
    const totals = shiftTotals(
      [
        tx({ id: 'a' }),
        tx({ id: 'b', amount: '-450.00', meta: { planCode: 'DAY', quantity: 1, unitPrice: '500.00' } }),
        tx({ id: 'c' }), // refunded below
        tx({ id: 'r', type: 'REFUND', amount: '900.00', meta: { refundOf: 'c' } }),
        tx({ id: 'old', createdAt: '2026-11-26T10:00:00Z' }),
        tx({ id: 'late', createdAt: '2026-11-27T22:30:00Z' }), // 00:30 on the 28th in Khartoum
      ],
      '2026-11-27',
    );
    expect(totals.sales.map((s) => s.tx.id)).toEqual(['a', 'b', 'c']);
    expect(totals.count).toBe(2);
    expect(totals.vouchers).toBe(3);
    expect(totals.retail).toBe('1500.00');
    expect(totals.walletCost).toBe('1350.00');
    expect(totals.sales.find((s) => s.tx.id === 'c')?.refunded).toBe(true);
  });
});

describe('plan form', () => {
  it('turns the form into the API body, with Arabic digits and units', () => {
    const f = { ...emptyPlanForm(), code: 'DAY1', name: 'يومي', price: '1500', validity: '٢', validityUnit: 'days' as const, dataLimited: true, data: '5', dataUnit: 'gb' as const, down: '4', up: '1', speedUnit: 'mbps' as const, simultaneousUse: '2' };
    const r = planFormToPayload(f, false);
    expect(r.ok && r.payload).toMatchObject({ code: 'DAY1', price: '1500', validitySeconds: 172_800, dataMiB: 5120, downKbps: 4000, upKbps: 1000, simultaneousUse: 2, uptimeSeconds: null });
  });
  it('names the fields that are wrong', () => {
    const r = planFormToPayload({ ...emptyPlanForm(), code: 'x', name: '', price: '' }, false);
    expect(r.ok).toBe(false);
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(['code', 'name', 'price']);
  });
  it('round-trips an existing plan through the form', () => {
    const plan = { id: 'p', tenantId: 't', code: 'WK', name: 'Week', price: '8000.00', validitySeconds: 604_800, uptimeSeconds: 7200, dataMiB: 500, downKbps: 512, upKbps: 256, simultaneousUse: 1, macBind: true, idleTimeout: null, interimInterval: 300, isActive: true };
    const r = planFormToPayload(planToForm(plan), true);
    expect(r.ok && r.payload).toMatchObject({ validitySeconds: 604_800, uptimeSeconds: 7200, dataMiB: 500, downKbps: 512, upKbps: 256, macBind: true });
  });
});

describe('printing', () => {
  it('builds an ASCII ticket with the code and a cut', () => {
    const bytes = ticketBytes({ code: 'AB12CD34', planCode: 'DAY', planName: 'يومي', price: '1500.00', at: new Date('2026-11-27T10:00:00Z') });
    const text = Array.from(bytes).map((b) => String.fromCharCode(b)).join('');
    expect(text).toContain('AB12CD34');
    expect(Array.from(bytes).every((b) => b < 0x80)).toBe(true);
    expect(Array.from(bytes).slice(-4)).toEqual([0x1d, 0x56, 0x42, 0x00]);
  });
  it('hands bytes to RawBT as base64', () => {
    expect(rawbtUrl(concatBytes([Uint8Array.of(72, 105)]))).toBe('rawbt:base64,SGk=');
  });
  it('prints only the sheet, one ticket per page on a roll', () => {
    expect(printCss('T58')).toContain('58mm');
    expect(printCss('T58')).toContain('break-after: page');
    expect(printCss('A4')).toContain('size: A4');
  });
});

describe('api query strings', () => {
  it('leaves out empty values', () => {
    expect(withQuery('vouchers', { q: 'AB', status: undefined, planId: '', limit: 50 })).toBe('vouchers?q=AB&limit=50');
    expect(withQuery('plans')).toBe('plans');
  });
});
