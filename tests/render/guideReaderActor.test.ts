// The reader never does the cutting (round 10): a library-wide net, wider than the lint, over EVERY title, blurb, description, heading, wording, pool item and FAQ question and answer.
// A clause that starts or contains a cutting step for the reader ("go a step shorter", "start one size longer", "take weight out", "adjust it as you go", "tidy the ...",
// "leave ... alone for a few days") fails unless the clause names a barber as the one acting, or the reader only ASKS for it (Ask / Tell / Say / Request / Mention).
import { describe, expect, it } from 'vitest';
import { GUIDE_LIBRARY_V2 as L } from '../../lib/render/guideLibraryV2';

const READER_ACT = [
  /\b(?:go|going) (?:a step |one step |much |a little |a bit |slightly )?(?:shorter|tighter|lighter|further)\b(?!\s+between)/i,
  /\bstart (?:one size |one setting |a little |a bit |slightly |a touch )?(?:longer|shorter)\b/i,
  /\bbegin (?:with )?(?:a )?(?:longer|shorter) guard\b/i,
  /\btak(?:e|ing) (?:a lot of |the )?(?:weight|more|a lot|a little|a bit|some|too much)(?: \w+)? (?:out|off)\b/i,
  /\badjust (?:it|them|as you go|the (?:cut|length|shape|sides|top))\b/i,
  /(?:^|\b(?:to|and|then|can|should|will|you)\s)tidy (?:the|your|up)\b/i,
  /\bleave\b[^.?]*\balone (?:for|until|at first)\b/i,
  /\bfor (?:a|the) (?:first )?(?:few|couple of) days\b[^.?]*\b(?:leave|alone|untouched)\b|\b(?:leave|alone|untouched)\b[^.?]*\bfor (?:a|the) (?:first )?(?:few|couple of) days\b/i,
  /^(?:trim|shave|cut|clip|snip|neaten|blend) (?:the|your|it|them|a|any|more|some|off|down|back|stray)\b/i,
  /\byou (?:then |can |could |should |may |will )?(?:trim|shave|clip|blend|shorten|snip)\b/i,
  /\bwork (?:up|down)\b/i,
  /\b(?:in (?:small |a few )?(?:steps|stages)|a little at a time)\b/i,
];
const BARBER = /\b(?:barbers?|stylists?)\b/i;
const ASKS = /^(?:ask|tell|say|request|mention)\b/i;

/** The clauses of `text` that do something for the reader, with no barber named in them. */
export function readerActorHits(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/[;:,]|\b(?:then|but|while|so)\b/i)) {
    const c = raw.trim().replace(/^(?:and|then|so)\s+/i, '');
    if (!c || BARBER.test(c)) continue;
    if (ASKS.test(c) && !/\band (?:go|start|take|trim|shave|cut|adjust|tidy)\b/i.test(c)) continue;
    if (/\?$/.test(text.trim())) continue; // a question about doing it yourself is answered by its answers, which are scanned
    for (const re of READER_ACT) { const m = re.exec(c); if (m) { out.push(`${m[0]} :: ${text}`); break; } }
  }
  return out;
}

const strings: [string, string][] = [];
for (const [id, def] of Object.entries<any>(L)) {
  [...def.titles, ...def.blurbs, ...def.descriptions].forEach((s: string, i: number) => strings.push([`${id}.head[${i}]`, s]));
  for (const [b, blk] of Object.entries<any>(def.blocks)) {
    if (blk.h) strings.push([`${id}.${b}.h`, blk.h]);
    blk.variants.forEach((v: string[], i: number) => v.forEach((s, j) => strings.push([`${id}.${b}[${i}][${j}]`, s])));
    (blk.pool ?? []).forEach((s: string, i: number) => strings.push([`${id}.${b}.pool[${i}]`, s]));
  }
  (def.faq ?? []).forEach((q: any, qi: number) => { strings.push([`${id}.faq${qi}.q`, q.q]); q.variants.forEach((v: string[], i: number) => v.forEach((s, j) => strings.push([`${id}.faq${qi}[${i}][${j}]`, s]))); });
}

describe('the reader never does the cutting', () => {
  it('scans the whole library', () => { expect(strings.length).toBeGreaterThan(15000); });
  it('no wording, pool item, question or answer has the reader cutting, shortening, tidying or adjusting', () => {
    const bad = strings.flatMap(([k, s]) => readerActorHits(s).map((h) => `${k}: ${h}`));
    expect(bad.slice(0, 20)).toEqual([]);
  });
  // The sentences the reviewers found one by one: every one must be caught, so the class cannot come back.
  const MUST_CATCH = [
    'Leave the lines alone for a few days.', 'Leave the finish alone for the first few days and let it settle.',
    'Start with the length you could see yourself keeping, then go a step shorter if you want more change.',
    'A good rule is to go one step shorter than your usual cut and see how that feels.', 'You can go tighter if you want a lighter feel.',
    'Ask for the guard that matches the look you want, and start one setting longer than you think you need.', 'Start one size longer than the length you picture.',
    'Ask your barber to start longer, then take more off if you want it shorter.', 'Avoid taking a lot of weight out in one go.', 'Avoid going much shorter than you want in one visit.',
    'Ask for a little extra length first and go shorter later if you like.', 'Hair grows out, so a cut that is not quite right will soften and you can adjust it.',
    'A gradual change lets you watch the shape form and adjust as you go.', 'Say what you see, and adjust as you go.',
    'The short answer is to leave the edge alone, tidy the top and book a refresh.',
    'Ask yourself how it looks, then take a little off the top.', 'Say which guard you like, then take some off the back.', 'Ask yourself how short you want it, then trim the sides.',
    'Tidy the neckline at home.', 'Go in small steps, and say what you notice.',
  ];
  for (const s of MUST_CATCH) it(`catches: ${s}`, () => { expect(readerActorHits(s).length).toBeGreaterThan(0); });
  const FINE = ['Ask your barber to start longer and go shorter in small steps.', 'A barber can always go shorter at the next visit.', 'Your barber trims the edges with trimmers.', 'Leave the lines to your barber.', 'Ask for a small change first.'];
  for (const s of FINE) it(`allows: ${s}`, () => { expect(readerActorHits(s)).toEqual([]); });
});
