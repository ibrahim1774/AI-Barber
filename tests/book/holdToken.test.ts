// H152 review round 4: the server hands a card hold back (its own open Checkout) only to a retry that sends the hold's
// manage token as holdToken. The booking page keeps that token for the browser tab (sessionStorage) once it sends the
// customer to Checkout, per shop and start, so a retry of the same time from this tab can send it. Storage that is missing
// or throws (private browsing) only means no token is sent: the server then takes the release way.
import { describe, expect, it } from 'vitest';
import { recallHold, rememberHold } from '../../src/book/logic';

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m };
}
const T10 = '2026-11-03T15:00:00.000Z';
const TOKEN = 'a'.repeat(40);
const url = `https://www.aibarber.org/book/manage/${TOKEN}`;

describe('rememberHold / recallHold', () => {
  it('keeps the token of the hold sent to Checkout, for that shop and start only', () => {
    const s = memory();
    rememberHold(s, 'fresh-cuts', T10, url);
    expect(recallHold(s, 'fresh-cuts', T10)).toBe(TOKEN);
    expect(recallHold(s, 'fresh-cuts', '2026-11-03T16:00:00.000Z')).toBeUndefined();
    expect(recallHold(s, 'other-shop', T10)).toBeUndefined();
  });

  it('a newer hold at the same time replaces the older token', () => {
    const s = memory();
    rememberHold(s, 'fresh-cuts', T10, url);
    rememberHold(s, 'fresh-cuts', T10, `https://www.aibarber.org/book/manage/${'b'.repeat(40)}?x=1`);
    expect(recallHold(s, 'fresh-cuts', T10)).toBe('b'.repeat(40));
  });

  it('no storage, or storage that throws: nothing kept, nothing sent, no error', () => {
    expect(() => rememberHold(null, 'fresh-cuts', T10, url)).not.toThrow();
    expect(recallHold(null, 'fresh-cuts', T10)).toBeUndefined();
    const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(() => rememberHold(broken, 'fresh-cuts', T10, url)).not.toThrow();
    expect(recallHold(broken, 'fresh-cuts', T10)).toBeUndefined();
  });

  it('a manage URL with no token keeps nothing', () => {
    const s = memory();
    rememberHold(s, 'fresh-cuts', T10, 'https://www.aibarber.org/book/fresh-cuts');
    expect(s.m.size).toBe(0);
    expect(recallHold(s, 'fresh-cuts', T10)).toBeUndefined();
  });
});
