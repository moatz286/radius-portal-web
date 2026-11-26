import { describe, expect, it } from 'vitest';
import ar from '../messages/ar.json';
import en from '../messages/en.json';

const keys = (o: Record<string, unknown>, prefix = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' && v ? keys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`]));

describe('translations', () => {
  it('have the same keys in Arabic and English, so no screen ever shows a raw key', () => {
    expect(keys(ar).sort()).toEqual(keys(en).sort());
  });
  it('have no empty text', () => {
    for (const messages of [ar, en]) for (const k of keys(messages)) {
      const value = k.split('.').reduce<unknown>((o, p) => (o as Record<string, unknown>)[p], messages);
      expect(String(value).trim(), k).not.toBe('');
    }
  });
});
