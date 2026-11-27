import { formatDateTime } from '../khartoum';

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

export interface TicketInput {
  code: string;
  planCode: string;
  planName: string;
  price: string;
  currency?: string;
  at?: Date;
  /** Characters per line: 32 for a 58 mm roll, 48 for an 80 mm roll. */
  width?: number;
}

const ascii = (s: string) => Array.from(s).map((ch) => (ch.charCodeAt(0) < 0x80 ? ch.charCodeAt(0) : 0x3f));

/**
 * One voucher as ESC/POS bytes. The ticket is plain ASCII on purpose: thermal printers sold in Sudan differ in
 * their Arabic code pages, but every one prints ASCII. The code is printed large, so it can be read and typed.
 */
export function ticketBytes(t: TicketInput): Uint8Array {
  const width = t.width ?? 32;
  const line = (s: string) => [...ascii(s.slice(0, width)), LF];
  const out: number[] = [
    ESC, 0x40, // reset
    ESC, 0x61, 0x01, // centre
    ...line('INTERNET VOUCHER'),
    ...line(`${t.planCode}  ${t.price} ${t.currency ?? 'SDG'}`),
    LF,
    GS, 0x21, 0x11, // double width and height
    ...line(t.code),
    GS, 0x21, 0x00,
    LF,
    ...line(formatDateTime((t.at ?? new Date()).toISOString(), 'en').replace(/[^\x20-\x7e]/g, ' ')),
    LF, LF, LF,
    GS, 0x56, 0x42, 0x00, // feed and cut
  ];
  return Uint8Array.from(out);
}

export function concatBytes(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
