import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALLOWED } from './proxy-paths';

/** Every API path the screens' own code asks for must be one the proxy forwards (a missing one is a 404 only seen in a real browser). */
describe('the API proxy allowlist', () => {
  const source = readFileSync(resolve(process.cwd(), 'src/lib/admin-api.ts'), 'utf8');
  const literals = [
    ...[...source.matchAll(/\b(?:api|send)<[^>]*>\(\s*(?:'[A-Z]+',\s*)?([`'])([a-z][^`']*)\1/g)].map((m) => m[2]!),
    ...[...source.matchAll(/'\/api\/v1\/([a-z][^'?]*)/g)].map((m) => m[1]!),
    ...[...source.matchAll(/`\/api\/v1\/([a-z][^`?]*)/g)].map((m) => m[1]!),
  ];
  const paths = [...new Set(literals.map((p) => p.replace(/\$\{[^}]*\}/g, 'x')))];

  it('finds the calls it is meant to check', () => {
    expect(paths.length).toBeGreaterThan(60);
    expect(paths).toContain('platform/overview');
  });
  it.each(paths)('forwards %s', (path) => {
    expect(ALLOWED.test(path)).toBe(true);
  });
});
