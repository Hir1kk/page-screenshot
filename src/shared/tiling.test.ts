import { describe, expect, it } from 'vitest';
import { planParts, splitHeight, MAX_SIDE } from './tiling';
import { buildFilename, sanitize } from './filename';

describe('tiling', () => {
  it('splits into chunks', () => expect(splitHeight(10000, 4096)).toEqual([4096, 4096, 1808]));
  it('single part for small page', () => expect(planParts(1920, 5000)).toEqual([5000]));
  it('respects side and area limits', () => {
    const parts = planParts(1920, 200_000);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(200_000);
    for (const h of parts) { expect(h).toBeLessThanOrEqual(MAX_SIDE); expect(h * 1920).toBeLessThanOrEqual(250_000_000); }
  });
});

describe('filename', () => {
  it('sanitizes', () => expect(sanitize('a/b:c*?')).toBe('a_b_c__'));
  it('builds', () => expect(buildFilename('{title}_{date}_{time}', 'Hi', 'https://x.com/', new Date(2026, 0, 2, 3, 4, 5))).toBe('Hi_2026-01-02_03-04-05'));
});
