import { describe, expect, it } from 'vitest';
import { describeData, describeDuration, describeSpeed, formatAmount, formatCountdown, groupAccount, isolateLtr } from './format';
import { hotspotQuery, isSafeLoginUrl, readHotspotContext } from './hotspot';
import { cleanTrxInput, normalizeTrxId } from './trx';

const params = (q: string) => new URLSearchParams(q);

describe('transaction numbers', () => {
  it('accepts exactly 11 digits, with Arabic or Persian digits, spaces and a #', () => {
    expect(normalizeTrxId('20540662887')).toBe('20540662887');
    expect(normalizeTrxId('٢٠٥٤٠٦٦٢٨٨٧')).toBe('20540662887');
    expect(normalizeTrxId('۲۰۵۴۰۶۶۲۸۸۷')).toBe('20540662887');
    expect(normalizeTrxId(' #2054 0662 887 ')).toBe('20540662887');
  });
  it('refuses anything else', () => {
    for (const bad of ['', '2054066288', '205406628877', '2054066288a', '20-54066288']) expect(normalizeTrxId(bad)).toBeNull();
  });
  it('keeps what is typed to digits and 11 of them', () => {
    expect(cleanTrxInput('٢٠٥٤-0662887999')).toBe('20540662887');
    expect(cleanTrxInput('abc')).toBe('');
  });
});

describe('the router login address', () => {
  it('accepts a router on the customer’s own network', () => {
    for (const ok of ['http://192.168.88.1/login', 'http://10.5.50.1/login', 'http://172.16.0.1/login', 'http://172.31.255.254/', 'http://hotspot.local/login', 'http://router.lan/login', 'http://hotspot/login', 'https://192.168.1.1/login']) {
      expect(isSafeLoginUrl(ok), ok).toBe(true);
    }
  });
  it('refuses anywhere a voucher could be stolen to: public hosts, look-alikes, odd schemes, embedded credentials', () => {
    for (const bad of [
      'https://evil.example/steal', 'http://8.8.8.8/login', 'http://172.32.0.1/', 'http://172.15.0.1/', 'http://192.169.1.1/',
      'http://192.168.1.1.evil.example/', 'http://hotspot.local.evil.example/', 'http://localhost/login', 'javascript:alert(1)',
      'ftp://192.168.1.1/', 'http://user:pw@192.168.1.1/', '//192.168.1.1/login', 'not a url', '', 'http://999.1.1.1/',
    ]) expect(isSafeLoginUrl(bad), bad).toBe(false);
  });
});

describe('the hotspot context', () => {
  it('reads what the hotspot adds, normalising the MAC address', () => {
    const c = readHotspotContext(params('mac=aa-bb-cc-11-22-33&ip=192.168.88.20&nas=router-1&login=http%3A%2F%2F192.168.88.1%2Flogin'));
    expect(c).toEqual({ mac: 'AA:BB:CC:11:22:33', ip: '192.168.88.20', nas: 'router-1', loginUrl: 'http://192.168.88.1/login' });
  });
  it('drops anything odd instead of passing it on to the API or the page', () => {
    const c = readHotspotContext(params('mac=zz&ip=<script>&nas=' + 'x'.repeat(80) + '&login=https%3A%2F%2Fevil.example'));
    expect(c).toEqual({});
  });
  it('carries it from page to page, and writes nothing when there is nothing', () => {
    expect(hotspotQuery({})).toBe('');
    expect(hotspotQuery({ mac: 'AA:BB:CC:11:22:33', loginUrl: 'http://192.168.88.1/login' })).toBe('?mac=AA%3ABB%3ACC%3A11%3A22%3A33&login=http%3A%2F%2F192.168.88.1%2Flogin');
  });
});

describe('formatting', () => {
  it('writes amounts with Western digits in both languages', () => {
    expect(formatAmount('1500.00', 'ar')).toBe('1,500');
    expect(formatAmount('1500.50', 'en')).toBe('1,500.5');
    expect(formatAmount('95000.00', 'ar')).toBe('95,000');
  });
  it('keeps an amount reading left to right inside Arabic text', () => {
    expect(isolateLtr('1,500 SDG')).toBe('⁦1,500 SDG⁩');
  });
  it('names a duration in its largest whole unit', () => {
    expect(describeDuration(86_400)).toEqual({ unit: 'days', count: 1 });
    expect(describeDuration(604_800)).toEqual({ unit: 'days', count: 7 });
    expect(describeDuration(21_600)).toEqual({ unit: 'hours', count: 6 });
    expect(describeDuration(5400)).toEqual({ unit: 'minutes', count: 90 });
    expect(describeDuration(30)).toEqual({ unit: 'minutes', count: 1 });
  });
  it('names speeds and data sizes', () => {
    expect(describeSpeed(2048)).toEqual({ unit: 'mbps', value: 2 });
    expect(describeSpeed(4096)).toEqual({ unit: 'mbps', value: 4.1 });
    expect(describeSpeed(512)).toEqual({ unit: 'kbps', value: 512 });
    expect(describeData(1024)).toEqual({ unit: 'gb', value: 1 });
    expect(describeData(300)).toEqual({ unit: 'mb', value: 300 });
  });
  it('counts down as m:ss, then h:mm:ss, and never goes negative', () => {
    expect(formatCountdown(59_000)).toBe('0:59');
    expect(formatCountdown(3_599_000)).toBe('59:59');
    expect(formatCountdown(3_600_000)).toBe('1:00:00');
    expect(formatCountdown(-5000)).toBe('0:00');
  });
  it('groups an account the way the bank shows it', () => {
    expect(groupAccount('1000200030000001')).toBe('1000 2000 3000 0001');
    expect(groupAccount('1000 2000 3000 0001')).toBe('1000 2000 3000 0001');
    expect(groupAccount('12345')).toBe('12345');
  });
});
