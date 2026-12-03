// H80 (BOOK_FALLBACK_FIRST=1): booking slots in the repeated fall-back hour depended on the date the server runs on.
// luxon picks the offset of an ambiguous wall time from the current real time, so the same request gave the first
// occurrence (daylight time) while the server's clock was in daylight time and the second (standard time, an hour later)
// once it was in standard time. With the switch on the repeated hour is always its first occurrence. The clock is pinned
// here (luxon Settings.now) on both sides of the change, so the test does not depend on the date it runs on.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Settings } from 'luxon';
import { freeSlots, type SlotInput } from '../../lib/bookings/slots.js';

const realNow = Settings.now;
afterEach(() => { Settings.now = realNow; vi.unstubAllEnvs(); });

const DAYLIGHT_CLOCK = Date.parse('2026-10-25T12:00:00Z'); // New York on EDT
const STANDARD_CLOCK = Date.parse('2026-12-02T12:00:00Z'); // New York on EST
const at = (clock: number) => { Settings.now = () => clock; };
const h = (hh: number, mm = 0) => hh * 60 + mm;
const z = (...t: string[]) => t.map((x) => `2026-11-01T${x}:00.000Z`);

const fallBack = (over: Partial<SlotInput> = {}): SlotInput => ({
  timezone: 'America/New_York', date: '2026-11-01', availability: [{ weekday: 6, start_min: 0, end_min: h(4) }],
  timeOff: [], busy: [], durationMin: 30, now: '2026-10-25T12:00:00Z', ...over,
});

// The three fall-back cases of tests/bookings/slots.test.ts, with their expectations unchanged.
const CASES: [string, SlotInput, string[]][] = [
  ['the repeated 1:00-2:00 hour is offered once, at its first occurrence', fallBack(),
    z('04:00', '04:30', '05:00', '05:30', '07:00', '07:30', '08:00', '08:30')],
  ['fit is measured in real time (1:30 EDT + 60 min = 1:30 EST, before a 2:00 close)',
    fallBack({ availability: [{ weekday: 6, start_min: 0, end_min: h(2) }], durationMin: 60, stepMin: 30 }),
    z('04:00', '04:30', '05:00', '05:30')],
  ['an appointment in the second 1:00 hour blocks only real overlaps',
    fallBack({ busy: [{ start: '2026-11-01T01:00:00-05:00', end: '2026-11-01T02:30:00-05:00' }] }),
    z('04:00', '04:30', '05:00', '05:30', '07:30', '08:00', '08:30')],
];

describe('switch on: the same slots whatever the server date', () => {
  it.each(CASES)('%s', (_n, input, expected) => {
    vi.stubEnv('BOOK_FALLBACK_FIRST', '1');
    at(DAYLIGHT_CLOCK);
    expect(freeSlots(input)).toEqual(expected);
    at(STANDARD_CLOCK);
    expect(freeSlots(input)).toEqual(expected);
  });

  it('times outside the repeated hour are the same with the switch off and on', () => {
    const spring = fallBack({ date: '2026-03-08', now: '2026-03-01T12:00:00Z' });
    const day = fallBack({ date: '2026-11-02', availability: [{ weekday: 0, start_min: h(9), end_min: h(17) }] });
    for (const clock of [DAYLIGHT_CLOCK, STANDARD_CLOCK]) {
      at(clock);
      for (const input of [spring, day]) {
        vi.stubEnv('BOOK_FALLBACK_FIRST', '');
        const off = freeSlots(input);
        vi.stubEnv('BOOK_FALLBACK_FIRST', '1');
        expect(freeSlots(input)).toEqual(off);
      }
    }
  });
});

describe('switch off: unchanged, so the answer depends on the server date (the H80 fault)', () => {
  it('daylight-time clock: first occurrence', () => {
    vi.stubEnv('BOOK_FALLBACK_FIRST', '');
    at(DAYLIGHT_CLOCK);
    expect(freeSlots(CASES[0][1])).toEqual(CASES[0][2]);
  });

  it('standard-time clock: the repeated hour comes out an hour later (second occurrence)', () => {
    vi.stubEnv('BOOK_FALLBACK_FIRST', '');
    at(STANDARD_CLOCK);
    expect(freeSlots(CASES[0][1])).toEqual(z('04:00', '04:30', '06:00', '06:30', '07:00', '07:30', '08:00', '08:30'));
  });
});
