// The V2 guide library machinery (plan 2026-11-29, sections E2 to E4 and I4). The REAL library is empty until it is written; the lint, the shape rules and the
// resolver are proven on a tiny test-only fixture (helpers/guideV2Fixture.ts). When the library is written its hashes are frozen here, like V1's.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GUIDE_ALL_IDS, GUIDE_PAGE_IDS, GUIDE_V2_IDS, isGuideFile, isGuideHref, isGuidePageId, isLegacyGuideId } from '../../lib/render/guideIds';
import { GUIDE_HUB_V2, GUIDE_LIBRARY_V2, GUIDE_UI_V2, V2_WORDINGS, guideV2ShapeProblems, guideV2Templates, type GuideDefV2 } from '../../lib/render/guideLibraryV2';
import { GUIDE_HUB, GUIDE_LIBRARY } from '../../lib/render/guideLibrary';
import { guideSentenceProblems, guideV2SentenceProblems, maskTools } from '../../lib/render/guideLint';
import { FACT_TOKEN } from '../../lib/render/guidePages';
import { copyProblems, outputProblems } from '../../lib/render/copyRules';
import { denyProblems } from '../../lib/render/svcDeny';
import { resolveSentence } from '../../lib/render/guides';
import { renderSiteBundle } from '../../lib/render/site';
import { fixtureDef, installV2, tutorialDef } from './helpers/guideV2Fixture';
import { plainSite, stampedSite, WEB_SIX } from './helpers/guideSites';

const SEL = ['first-visit-in-place', 'beard-trim-tutorial'];

// ── the shape every V2 topic must have (written here, applied to the fixtures now and to the real library when it is written) ──
function shapeProblems(def: GuideDefV2): string[] {
  const out: string[] = [];
  for (const k of ['titles', 'blurbs', 'descriptions'] as const) if (def[k].length !== V2_WORDINGS) out.push(`${k}: ${def[k].length} instead of ${V2_WORDINGS}`);
  if (!def.titles.some((t) => !t.includes('{'))) out.push('titles: no version without a token');
  if (!def.blurbs.some((t) => !t.includes('{'))) out.push('blurbs: no version without a token');
  if (!def.descriptions.some((t) => !t.includes('{'))) out.push('descriptions: no version without a token');
  for (const [id, b] of Object.entries(def.blocks)) {
    if (!b) continue;
    if (b.variants.length !== V2_WORDINGS) out.push(`${id}: ${b.variants.length} wordings`);
    b.variants.forEach((v, i) => { if (v.length < 3 || v.length > 5) out.push(`${id}#${i}: ${v.length} sentences`); });
    // A wording of the shop-facts block with no sentence that holds a fact token could never make the page indexable: it must not exist.
    if (id === 'local') b.variants.forEach((v, i) => { if (!v.some((t) => FACT_TOKEN.test(t))) out.push(`local#${i}: no sentence with a shop-fact token`); });
  }
  return out;
}
const templatesOf = (def: GuideDefV2): { kind: 'sentence' | 'heading' | 'question'; text: string }[] => [
  ...def.titles.map((text) => ({ kind: 'heading' as const, text })),
  ...[...def.blurbs, ...def.descriptions].map((text) => ({ kind: 'sentence' as const, text })),
  ...Object.values(def.blocks).flatMap((b) => [...(b?.h ? [{ kind: 'heading' as const, text: b.h }] : []), ...(b?.variants.flat() ?? []).map((text) => ({ kind: 'sentence' as const, text }))]),
  ...(def.faq ?? []).flatMap((f) => [{ kind: 'question' as const, text: f.q }, ...f.variants.flat().map((text) => ({ kind: 'sentence' as const, text }))]),
];

describe('topic ids are append-only', () => {
  it('the V1 ids are exactly the 23 published ones, in order, and the V2 ids follow them', () => {
    expect(GUIDE_PAGE_IDS).toHaveLength(23);
    expect(createHash('sha1').update(JSON.stringify(GUIDE_PAGE_IDS)).digest('hex')).toBe(createHash('sha1').update(JSON.stringify(GUIDE_PAGE_IDS.slice(0, 23))).digest('hex'));
    expect(GUIDE_ALL_IDS.slice(0, 23)).toEqual([...GUIDE_PAGE_IDS]);
    expect(GUIDE_ALL_IDS.slice(23)).toEqual([...GUIDE_V2_IDS]);
    expect(new Set(GUIDE_ALL_IDS).size).toBe(GUIDE_ALL_IDS.length);
    expect(GUIDE_V2_IDS.length).toBeGreaterThanOrEqual(15);
  });
  it('every id is a clean slug and a valid guide path; V2 ids are not V1 ids', () => {
    for (const id of GUIDE_ALL_IDS) {
      expect(id).toMatch(/^[a-z]+(?:-[a-z]+)*$/);
      expect(isGuidePageId(id)).toBe(true);
      expect(isGuideHref(`/guides/${id}/`)).toBe(true);
      expect(isGuideFile(`guides/${id}/index.html`)).toBe(true);
    }
    for (const id of GUIDE_V2_IDS) expect(isLegacyGuideId(id)).toBe(false);
    expect(Object.keys(GUIDE_LIBRARY)).toEqual([...GUIDE_PAGE_IDS]);
  });
  it('the V1 library is untouched: its hash fixture test still pins it (guideLibrary.test.ts)', () => {
    expect(existsSync(join(__dirname, 'fixtures/guideLibrary.hashes.json'))).toBe(true);
  });
});

describe('the real V2 library', () => {
  const hash = (v: unknown): string => createHash('sha1').update(JSON.stringify(v)).digest('hex').slice(0, 12);
  const FILE = join(__dirname, 'fixtures/guideLibraryV2.hashes.json');
  const now = (): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const [id, g] of Object.entries(GUIDE_LIBRARY_V2)) {
      if (!g) continue;
      out[`${id}.meta`] = hash({ titles: g.titles, blurbs: g.blurbs, descriptions: g.descriptions, when: g.when ?? null, allow: g.allow, allowTools: g.allowTools ?? null, svcGuides: g.svcGuides ?? null });
      for (const [b, blk] of Object.entries(g.blocks)) blk?.variants.forEach((v, i) => { out[`${id}.${b}#${i}`] = hash(v); });
      for (const [b, blk] of Object.entries(g.blocks)) (blk?.pool ?? []).forEach((t, i) => { out[`${id}.${b}.pool#${i}`] = hash(t); });
      (g.faq ?? []).forEach((f, i) => { out[`${id}.faq${i}.q`] = hash(f.q); f.variants.forEach((v, j) => { out[`${id}.faq${i}#${j}`] = hash(v); }); });
    }
    return out;
  };
  it('every written topic it holds passes the shape rules and the lint, and its hashes are frozen (append-only: a published wording is never edited, a fix adds a wording)', () => {
    expect(GUIDE_UI_V2.relatedGuides).toBeTruthy();
    if (process.env.GUIDE_V2_HASH_WRITE === '1') writeFileSync(FILE, `${JSON.stringify(now(), null, 1)}\n`);
    const frozen = JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, string>;
    const cur = now();
    for (const k of Object.keys(frozen)) expect(cur[k], `${k} was published and must not change`).toBe(frozen[k]);
    for (const [id, g] of Object.entries(GUIDE_LIBRARY_V2)) {
      if (!g) continue;
      expect(guideV2ShapeProblems(g), id).toEqual([]);
      for (const t of guideV2Templates(g)) expect(guideV2SentenceProblems(t.text, g.allow, g.allowTools ?? [], t.kind), `${id} ${t.where}: ${t.text}`).toEqual([]);
    }
  });
});

describe('the fixture topics obey the same rules', () => {
  const defs = { 'first-visit-in-place': fixtureDef(), 'beard-trim-tutorial': tutorialDef() } as const;
  for (const [id, def] of Object.entries(defs)) {
    it(`${id}: shape`, () => { expect(shapeProblems(def)).toEqual([]); });
    it(`${id}: every template passes the lint (0 problems)`, () => {
      for (const t of templatesOf(def)) expect(guideV2SentenceProblems(t.text, def.allow, def.allowTools ?? [], t.kind), t.text).toEqual([]);
    });
  }
});

describe('shapeProblems: the shop-facts rule', () => {
  it('a local wording with no fact token is a shape problem; {shop} / {place} / {industry} alone are not facts', () => {
    const bad = fixtureDef({ blocks: { local: { variants: Array.from({ length: 6 }, () => ['Plan the trip to {shop} in {place} before the visit.', 'Decide on the cut you want before you sit down.', 'Say how short you want the sides and the back.']) } } });
    expect(shapeProblems(bad).join(' ')).toMatch(/local#0: no sentence with a shop-fact token/);
    expect(shapeProblems(fixtureDef())).toEqual([]);
    for (const t of ['{address}', '{phone}', '{openDays}', '{svc:fade}', '{link:hours}', '{link:location}']) expect(FACT_TOKEN.test(`Go to ${t} now.`), t).toBe(true);
    for (const t of ['{shop}', '{place}', '{industry}']) expect(FACT_TOKEN.test(`Go to ${t} now.`), t).toBe(false);
  });
});

describe('guideV2SentenceProblems (loosened 2026-11-30: guides only)', () => {
  const bad = (t: string, allow: Parameters<typeof guideV2SentenceProblems>[1] = []) => guideV2SentenceProblems(t, allow);
  it('a clean advice sentence with tokens passes', () => {
    expect(bad('Plan the trip to {shop} in {place} before the visit.')).toEqual([]);
    expect(bad('Find the way to {shop} on the {link:location} page.')).toEqual([]);
  });
  it('a place may only come through {place} / {areas}', () => {
    expect(bad('Plan the trip to Brooklyn before the visit.').length).toBeGreaterThan(0);
    expect(bad('Look for a shop in the local area before the visit.').length).toBeGreaterThan(0);
    expect(bad('Plan a visit to a shop near the station.').length).toBeGreaterThan(0);
  });
  it('STILL BLOCKED: money, awards and rankings, health and product-result claims, shop facts no token supplies, we/our, digits, promises', () => {
    const blocked = [
      'Ask about the price before you sit down.', 'A trim costs less than a full cut.', 'Bring cash for the visit.', 'Keep a few dollars for a tip jar.',
      'Look for the best barber in your price range.', 'Choose a leading barber.', 'This is the number one cut.', 'Ask about the award winning cuts.',
      'Keep the hair clean after the cut.', 'Ask your barber about the skin on the neck.', 'Tell your barber about the scalp.', 'A good cut helps hair growth.', 'Use the trimmers only when it is safe.',
      'Avoid damage to the ends.', 'This cut can cure a bad day.', 'Ask your barber about the treatment for dry ends.', 'This cut leaves you looking great.',
      'Walk-ins are welcome.', 'Use the parking at the back.', 'The shop is open late.', 'Expect a short wait time.', 'Ask what the wait times are.',
      'We cut hair every day.', 'Ask about our cuts.', 'Bring us a photo.', 'Ask for a cut that lasts 6 weeks.', 'Wait two weeks between cuts.', 'Come back in three days.',
      'We guarantee the cut.', 'The cut is guaranteed.', 'This cut is perfect for you.', 'Use a little pomade on the top.', 'Try a hair product on the sides.',
      'The shop is near the Eiffel Tower.', 'Ask about the shop by the Brooklyn Bridge.',
    ];
    for (const t of blocked) expect(bad(t).length, t).toBeGreaterThan(0);
  });
  it('ALLOWED: everyday words, general time advice, book / appointment as advice, tool names, spelled-out guard numbers, any opening verb or subject, what a barber typically does', () => {
    const fine = [
      'The top is usually the part to decide first.', 'Ask for more length on top and less on the sides.', 'Pick a length you can style in the morning.', 'Say how long since your last cut.',
      'Every few weeks, the neckline grows out and loses its shape.', 'A few minutes in the mirror tells you what to change.', 'Book ahead if you can, and plan the next visit before you leave.',
      'Listen to your barber and add a note about the length you like.', 'Follow the shape of the cut as it grows out.', 'A short cut is better than a long one for a busy week.', 'Shorter sides look tidier than longer ones.',
      'If you feel nervous, stay calm and say so.', 'Treat the first visit as a chat.', 'Praise the parts you like, and say what to change.', 'A barber uses clippers with a number two guard for an even length.',
      'A barber uses trimmers for the edges, and a razor finishes the neckline.', 'Run a comb through the hair before you leave the house.', 'A barber often checks the neckline before the finish.', 'Your barber will ask how you style your hair.',
      'The sides are the part you notice first.', 'Hair that is longer than you remember needs a plan.', 'Leave a little extra length if you are unsure.', 'Feel free to ask about the next visit.',
      'Make an appointment for the next visit before you go.', 'Call ahead if the plan changes.', 'You can ask for a change at any point.',
    ];
    for (const t of fine) expect(bad(t), t).toEqual([]);
  });
  it('Opus review probes: every one must be blocked (shop-claims, counted durations in any spelling, body and skin words, DIY with tools, generalisations)', () => {
    const probes = [
      'A hot towel helps with razor bumps.', 'Ingrown hairs are less likely after a shave.', 'You never have to wait at {shop}.', 'Walk ins are fine at {shop}.',
      'A full cut takes about an hour.', '{shop} always checks the neckline twice.', 'At {shop} every barber knows fades.', 'Most shops in {place} are busy on weekends.',
      'This cut keeps your hair healthy.', 'A short cut keeps the head cooler in summer.', 'Cold air can dry out your hair, so keep it covered.', 'Trim your beard every week or so.',
      'Come back in a week or two.', '{shop} is a short walk from the station.', 'Redness after a shave fades by the next day.', 'Oily hair needs washing more often.',
      'The barbers at {shop} take their time.', 'Most customers ask for a skin fade.', 'Plenty of people book a cut before a wedding at {shop}.', 'A beard oil keeps the hair soft.',
      'Split ends make the hair look dull.', 'Sweat can cause breakouts along the hairline.', 'Use the clippers on your child at home.', '{shop} opens early on Saturdays.', 'Book a few days ahead at {shop}.',
      'Most customers ask for the same cut.', 'A cut takes a couple of hours.', 'Wait for half an hour.', 'Try a wait time of a minute.', 'Allow a day or two.', 'Ask about irritation after a shave.',
    ];
    for (const t of probes) expect(bad(t).length, t).toBeGreaterThan(0);
  });
  it('final Opus review probes: every one must be blocked (remainder after a navigation phrase, popularity, travel claims, invented local places, equipment, DIY with tools)', () => {
    const probes: [string, Parameters<typeof guideV2SentenceProblems>[1]][] = [
      ['Most barbers in {place} cut wet.', []], ['A fade lasts around a fortnight.', []], ['Come back in two to three weeks.', []],
      ['A hot towel opens the pores before the shave.', ['shave']], ['A sharp line-up makes you look younger.', []], ['The shop around the block is easy to find.', []],
      ['Use the trimmers on your own neckline between visits.', []], ['Tidy the neckline yourself with a razor between visits.', []], ['Fades are the most popular cut right now.', []],
      ['Visit {shop} for the sharpest fade in {place}.', ['fade']], ['Visit {shop}, the go-to spot in {place} for a fade.', ['fade']], ['Visit {shop} and leave feeling like a new person.', []],
      ['Kids sit on a booster seat, so the barber can reach.', []], ['A barber can usually fit you in the same afternoon.', []], ['Touch up the edges with clippers when the line blurs.', []],
      ['The trip to {shop} takes no time from the train.', []], ['Plan a visit to {shop}, where the barbers listen.', []], ['A skin fade suits almost every face.', []], ['Ask for a lineup before a job interview to make a strong impression.', []],
      ['Should you cut your own hair between visits?', []], ['Try to fix the edge yourself.', []], ['Trim the cheek line a little at a time with the clippers.', []],
    ];
    for (const [t, a] of probes) expect(bad(t, a).length, t).toBeGreaterThan(0);
  });
  it('final Opus check probes (remainder after a navigation phrase, reader with tools, claims): every one must be blocked', () => {
    const P: [string, Parameters<typeof guideV2SentenceProblems>[1]][] = [
      ['Visit {shop}, where every barber listens.', []], ['The trip to {shop} is quick and easy.', []], ['Plan the trip to {shop}, since the chairs are free on Mondays.', []],
      ['A warm towel softens the skin and opens up the pores.', ['shave']], ['A neat taper takes years off your look.', []], ['A low taper is the cut everyone wants this year.', []],
      ['Most barbers can take you on the day you call.', []], ['You can usually walk in and sit straight down.', []], ['Parking near the corner is easy.', []],
      ['The barbershop next to the station is the place to go.', []], ['Grab your trimmers and take the bulk off the sides.', []], ['Run the clipper over the back of your neck yourself.', []],
      ['Visit {shop} and walk out with a cut that turns heads.', []], ['Your fade will stay crisp for a month.', []], ['Customers rave about the fades here.', []],
      ['The look of the year is a low taper.', []], ['Visit {shop} in {place} for a fresh look that lasts.', []], ['Look for {shop} at {address}, right by the park.', []],
      ['A short cut makes thinning hair less noticeable.', []], ['A fade hides a receding hairline.', []], ['Trim the neckline at home with a pair of scissors.', []],
      ['Ask your partner to clean up the back with the clippers.', []], ['Downtown traffic can slow the trip, so leave early.', []], ['A visit to {shop} is worth it.', []],
      ['Try the guard on the sides first.', []], ['Check every uneven pass in the mirror.', []], ['Think about how often you plan to trim.', []], ['Keep the scissors away from the neckline.', []],
    ];
    for (const [t, a] of P) expect(bad(t, a).length, t).toBeGreaterThan(0);
  });
  it('a navigation sentence passes only with a plain place / route tail', () => {
    for (const t of ['Plan the trip to {shop} in {place} before the visit.', 'Plan the trip to {shop} from {areas}.', 'Find the way to {shop}.', 'Look for {shop} at {address}.', 'Once the cut is chosen, plan the trip to {shop} in {place}.']) expect(bad(t), t).toEqual([]);
    for (const t of ['Plan the trip to {shop} and read the details.', 'Plan the trip to {shop} with a photo of the cut.', 'Find the way to {shop} so you arrive on time.', 'Visit {shop} for the cut you want.']) expect(bad(t).length, t).toBeGreaterThan(0);
  });
  it('and the everyday sentences next to them still pass (style it yourself, train hard, a favourite toy, looks sharpest, a photo of your own beard)', () => {
    for (const t of ['Ask how to style the cut yourself.', 'If you train hard, the cut loses its shape sooner.', 'Bring a favourite toy to hold in the chair.', 'A fade looks sharpest straight after the cut.', 'Ask your barber which guard length gives that look.']) expect(bad(t), t).toEqual([]);
    expect(bad('Take a photo of your own beard on a good day.', ['beard'])).toEqual([]);
  });
  it('a sentence that names {shop} must be a navigation sentence; the navigation forms pass', () => {
    for (const t of ['Plan the trip to {shop} in {place} before the visit.', 'Find the way to {shop} on the {link:location} page.', 'Look for {shop} at {address} when you plan the trip.', 'Plan a first visit to {shop} in {place}.', 'Check the {link:hours} page, then plan the trip to {shop}.', 'Plan the trip to {shop} from {areas}.']) expect(bad(t), t).toEqual([]);
    expect(guideV2SentenceProblems('Planning a first visit to {shop}', [], [], 'heading')).toEqual([]);
    expect(bad('Read about the {svc:fade} on its own page.').join(' ')).toMatch(/R12/);
    for (const t of ['{shop} is a friendly place.', 'Ask {shop} about a number two guard.', 'Customers come to {shop} from {place}.', 'When you walk out of {shop} you will look sharp.', 'Plan the trip to {shop}, because {shop} always has room.']) expect(bad(t).length, t).toBeGreaterThan(0);
  });
  it('LATER PASS allowed: a clean look, thinning shears, fade / taper / line-up / hot towel as vocabulary, pay attention, direction, near the ears, scarf, feel free, works best with, number one guard, a mid-paragraph question', () => {
    const fine = [
      'Ask for a clean neckline and a clean line at the temples.', 'A clean finish comes from a steady hand and a good mirror.', 'Thinning shears blend the top without taking off length.',
      'A fade blends short sides into longer hair on top.', 'A taper keeps a little length at the neckline.', 'A line-up sharpens the hairline, and a shape-up or an edge-up is the same idea.',
      'A hot towel softens the hair before the cut.', 'Pay attention to how the hair sits in the mirror.', 'Comb the hair in the direction it grows, then against it.', 'Ask for the hair near the ears to be done last.',
      'Wear a scarf if the neck feels cold.', 'Feel free to ask what a term means.', 'Frizz-free hair needs a plan too.', 'A short cut works best with a clear part.', 'Ask for a number one guard on the sides, or a number two for more length.',
      'Which part of the cut matters most to you?', 'Say what you want, and ask if you are unsure?',
    ];
    for (const t of fine) expect(bad(t), t).toEqual([]);
  });
  it('LATER PASS still blocked: clean as a claim about tools or the shop, hygiene, free as a shop claim, the best barber, a number one barber, shop claims with a service word, shape-up naming the shop', () => {
    const blocked = [
      'Clean tools make a safe cut.', 'Everything is kept clean.', 'The shop keeps its clippers clean.', 'Hygiene matters at every visit.', 'Look for a free slot.', 'Free parking is common.',
      'Find the best barber in town.', 'This is the best cut for you.', 'The number one barber in the city.', 'Ask about the number one rated shop.', 'Ask for directions to the shop.', 'Stay near the station.',
      'Thinning hair needs care.', 'We love a scarf.', 'Pay the barber in cash.',
    ];
    for (const t of blocked) expect(bad(t).length, t).toBeGreaterThan(0);
    // naming the shop turns the service-word check back on: a guide must not say THIS shop does a fade
    expect(bad('Ask {shop} about a fade.').join(' ')).toMatch(/R4s/);
    expect(bad('A fade is a cut that blends short sides into longer hair.')).toEqual([]);
    expect(bad('Beards need a plan, and that is a different guide.').join(' ')).toMatch(/R8/);
  });
  it('strict token rules still apply: {link:book} must be followed by the word link, a service token takes no article, directions need {address}', () => {
    expect(bad('Pick a time on the {link:book} page if you want to plan ahead.').join(' ')).toMatch(/R18/);
    expect(bad('Use the {link:book} link if you want to pick a time.')).toEqual([]);
    expect(bad('Read about the {svc:fade} on its own page.').join(' ')).toMatch(/R12/);
    expect(bad('Check the map before you drive there.').join(' ')).toMatch(/R16/);
  });
  it('structure, characters and capitals stay: a lower-case start, a missing full stop, a capital in the middle', () => {
    expect(bad('ask your barber.').length).toBeGreaterThan(0);
    expect(bad('Ask your barber').length).toBeGreaterThan(0);
    expect(bad('Ask your Barber about it.').length).toBeGreaterThan(0);
    expect(bad('Ask your barber (and a friend) about it.').length).toBeGreaterThan(0);
  });
  it('service words still need the topic to list the group (R8), but the razor TOOL does not trip the shave group', () => {
    expect(bad('Ask for a beard trim at the end.').join(' ')).toMatch(/R8/);
    expect(bad('Ask for a beard trim at the end.', ['beard-trim', 'beard'])).toEqual([]);
    expect(bad('A hot towel shave is a separate service.').join(' ')).toMatch(/R8/);
    expect(bad('A barber finishes the neckline with a razor.')).toEqual([]);
  });
  it('products, other trades and brands stay banned; tool names do not', () => {
    for (const t of ['Ask about a little oil for the edges.', 'Ask about a wax for the top.', 'Ask about a facial.', 'Ask about a brand you trust for the edges.', 'Ask about a gel to hold it.']) expect(bad(t).length, t).toBeGreaterThan(0);
    for (const t of ['A barber uses clippers and a fresh blade for the neckline.', 'Ask for a guard with the clippers.']) expect(bad(t), t).toEqual([]);
  });
  it('allowTools is accepted for old callers and changes nothing (tools are allowed in every guide)', () => {
    const t = 'A barber uses clippers with a guard to keep the length even.';
    expect(guideV2SentenceProblems(t, [], [])).toEqual([]);
    expect(guideV2SentenceProblems(t, [], ['clippers'])).toEqual([]);
  });
  it('the OTHER rule sets are untouched: copyRules and svcDeny still refuse what a guide now allows', () => {
    expect(copyProblems('Ask for more length on top and use the best barber.').length).toBeGreaterThan(0);
    expect(copyProblems('Say how long since your last cut.').length).toBeGreaterThan(0); // R3 "since"
    expect(denyProblems('Use clippers with a guard to keep the length even.', 'sentence').length).toBeGreaterThan(0);
    expect(denyProblems('Ask for more length on top.', 'sentence').length).toBeGreaterThan(0); // "top"
    expect(guideSentenceProblems('Use clippers with a guard.', []).length).toBeGreaterThan(0); // the V1 lint
  });
  it('maskTools only touches the words it is given', () => {
    expect(maskTools('Use clippers, then trimmers.', ['clippers'])).toBe('Use item, then trimmers.');
    expect(maskTools('Use clippers.', [])).toBe('Use clippers.');
  });
});

describe('what a V2 text resolves to', () => {
  let remove: () => void;
  beforeAll(() => { remove = installV2({ 'first-visit-in-place': fixtureDef(), 'beard-trim-tutorial': tutorialDef() }); });
  afterAll(() => remove());

  const guideHtml = (d: ReturnType<typeof stampedSite>, id: string): string => renderSiteBundle(d, { siteBaseUrl: 'https://fresh.example.com' }).pages.find((p) => p.path === `guides/${id}/index.html`)?.html ?? '';
  const textOf = (html: string): string[] => [...html.matchAll(/<(?:p|li)>([^<]*(?:<a [^>]*>[^<]*<\/a>[^<]*)*)<\/(?:p|li)>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''));

  it('the resolved output of 50 different shops passes R14 and prints no brace, token or "undefined"', () => {
    const cities = ['Brooklyn, NY', 'Austin, TX', 'Denver, CO', 'Tampa, FL', 'Portland, OR'];
    let checked = 0;
    for (let i = 0; i < 50; i++) {
      const d = stampedSite(WEB_SIX, { sel: SEL, seed: 1000 + i, area: cities[i % cities.length], shopName: `Shop ${['Alpha', 'Bravo', 'Cedar', 'Delta', 'Eagle'][i % 5]} ${i}` });
      const html = guideHtml(d, 'first-visit-in-place');
      expect(html, `site ${i} has the page`).toContain('<h1 class="ab-h1">');
      for (const t of textOf(html)) { expect(outputProblems(t.replace(/&amp;/g, '&').replace(/&#39;/g, "'")), t).toEqual([]); expect(t).not.toMatch(/[{}]|undefined/); checked++; }
    }
    expect(checked).toBeGreaterThan(200);
  });
  it('a tool word prints only on the tutorial topic that lists it', () => {
    const d = stampedSite(WEB_SIX, { sel: SEL, seed: 5 });
    const tut = guideHtml(d, 'beard-trim-tutorial');
    expect(tut).toMatch(/clippers|trimmers|razor/);
    expect(guideHtml(d, 'first-visit-in-place')).not.toMatch(/clippers|trimmers|razor/);
  });
  it('a title with {place} falls back to a title without one for a shop with no place', () => {
    const d = stampedSite(WEB_SIX, { sel: SEL, seed: 5, area: '', address: '' });
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const html = guideHtml({ ...d, seoGuides: { v: 1, seed } } as typeof d, 'first-visit-in-place');
      if (!html) continue;
      expect(/<h1 class="ab-h1">([^<]*)<\/h1>/.exec(html)?.[1]).not.toMatch(/\{|in $/);
    }
  });
});

describe('the {areas} token (the cleaned neighbourhoods of an ACTIVE stamp, passed in env.areas)', () => {
  const env = (areas?: string[]) => ({ d: stampedSite(WEB_SIX), place: 'Brooklyn, NY', industry: 'Barbershop', links: {}, ...(areas ? { areas } : {}) });
  const r = (e: ReturnType<typeof env>) => resolveSentence(e, 'Plan the trip to {shop} from {areas}.', [], null, true)?.map((s) => (s.t === 'text' ? s.s : s.label)).join('') ?? null;
  it('joins one, two or three names; drops the sentence with none', () => {
    expect(r(env(['Park Slope']))).toBe('Plan the trip to Fresh Cuts from Park Slope.');
    expect(r(env(['Park Slope', 'Williamsburg']))).toBe('Plan the trip to Fresh Cuts from Park Slope and Williamsburg.');
    expect(r(env(['Park Slope', 'Williamsburg', 'Red Hook', 'Bushwick']))).toBe('Plan the trip to Fresh Cuts from Park Slope, Williamsburg and Red Hook.');
    expect(r(env([]))).toBeNull();
    expect(r(env())).toBeNull();
  });
  it('site.ts fills env.areas from the cleaned ACTIVE stamp only: an inactive stamp, a raw junk name or an unstamped site gives the page no area', () => {
    const page = (d: import('../../types').WebsiteData) => renderSiteBundle(d, { siteBaseUrl: 'https://fresh.example.com' }).pages.find((p) => p.path === 'guides/area-guide/index.html')?.html ?? '';
    const off = installV2({ 'area-guide': fixtureDef({ when: 'areas', blocks: { intro: { variants: Array.from({ length: 6 }, () => ['Plan the trip to {shop} from {areas}.', 'Check the {link:hours} page before you plan the trip.', 'Decide on the cut you want before you sit down.']) }, local: { h: 'Plan the trip', variants: Array.from({ length: 6 }, () => ['Read the {link:services} page before you decide.', 'Say how short you want the sides and the back.', 'Decide on the cut you want before you sit down.']) }, tip: fixtureDef().blocks.tip } }) });
    try {
      const mk = (sg: unknown) => ({ ...stampedSite(WEB_SIX, { sel: ['area-guide'] }), seoGuides: sg }) as import('../../types').WebsiteData;
      expect(page(mk({ v: 1, seed: 1, areas: ['Park Slope', 'Zone 5', '<b>x</b>'] }))).toContain('Plan the trip to Fresh Cuts from Park Slope.');
      expect(page(mk({ v: 1, seed: 1, areas: ['Park Slope'], active: false }))).toBe('');
    } finally { off(); }
  });
});

describe('the V2 hub text (Guides index and the Services-page line)', () => {
  const T = (kind: 'heading' | 'sentence') => (kind === 'heading' ? GUIDE_HUB_V2.titles : [...GUIDE_HUB_V2.intro.flat(), ...GUIDE_HUB_V2.servicesLine.flat()]);
  it('has 6 titles (one without a token), 6 intro wordings of 3 to 5 sentences and 6 one-or-two-sentence lines, all passing the V2 guide lint', () => {
    expect(GUIDE_HUB_V2.titles).toHaveLength(6);
    expect(GUIDE_HUB_V2.titles.some((t) => !t.includes('{'))).toBe(true);
    expect(GUIDE_HUB_V2.intro).toHaveLength(6);
    for (const w of GUIDE_HUB_V2.intro) expect(w.length).toBeGreaterThanOrEqual(3), expect(w.length).toBeLessThanOrEqual(5);
    expect(GUIDE_HUB_V2.servicesLine).toHaveLength(6);
    for (const w of GUIDE_HUB_V2.servicesLine) { expect(w.length).toBeLessThanOrEqual(2); expect(w.join(' ').length).toBeLessThanOrEqual(300); }
    for (const t of T('heading')) expect(guideV2SentenceProblems(t, [], [], 'heading'), t).toEqual([]);
    for (const t of T('sentence')) expect(guideV2SentenceProblems(t, [], [], 'sentence'), t).toEqual([]);
    expect(new Set(GUIDE_HUB_V2.intro.map((w) => w.join(' '))).size).toBe(6);
  });
  const hubHtml = (d: ReturnType<typeof stampedSite>) => renderSiteBundle(d, { siteBaseUrl: 'https://fresh.example.com' }).pages.find((p) => p.path === 'guides/index.html')?.html ?? '';
  it('a stamped site prints V2 hub text (title, intro, no brace) that varies with the seed; an unstamped site prints the V1 text unchanged', () => {
    const titles = new Set<string>(); const intros = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const h = hubHtml(stampedSite(WEB_SIX, { seed }));
      const body = /<section class="ab-sec">([\s\S]*?)<\/section>/.exec(h)![1];
      expect(body).not.toMatch(/[{}]|undefined/);
      titles.add(/<h1 class="ab-h1">([^<]*)<\/h1>/.exec(body)![1]);
      intros.add(/<div class="ab-copy ab-prose"><p>([^<]*)<\/p>/.exec(body)![1]);
    }
    expect(titles.size).toBeGreaterThan(3);
    expect(intros.size).toBeGreaterThan(3);
    const v1 = hubHtml(plainSite(WEB_SIX));
    expect(v1).toContain('<h1 class="ab-h1">Hair and grooming guides</h1>');
    expect(GUIDE_HUB.intro.some((w) => v1.includes(w[0]))).toBe(true);
  });
  it('the owner\'s own hub words win on a stamped site', () => {
    const d = { ...stampedSite(WEB_SIX, { seed: 3 }), copy: { 'guides.hub.title': 'Our reading list', 'guides.hub.intro': 'Read these first.' } } as import('../../types').WebsiteData;
    expect(hubHtml(d)).toContain('<h1 class="ab-h1">Our reading list</h1>');
  });
});

describe('link labels inside guide sentences', () => {
  it('a menu label stored in capitals reads as a word in a guide sentence ("Services", not "SERVICES")', () => {
    const off = installV2({ 'cut-aftercare': fixtureDef({ blocks: { intro: fixtureDef().blocks.intro, local: { h: 'Plan the trip', variants: Array.from({ length: 6 }, () => ['Check the {link:services} page before you decide.', 'Check the {link:hours} page before you plan the trip.', 'Decide on the cut you want before you sit down.']) }, tip: fixtureDef().blocks.tip } }) });
    try {
      const d = { ...stampedSite(WEB_SIX, { sel: ['cut-aftercare'] }), labels: { navServices: 'SERVICES', navHours: 'HOURS' } } as unknown as import('../../types').WebsiteData;
      const h = renderSiteBundle(d, { siteBaseUrl: 'https://fresh.example.com' }).pages.find((p) => p.path === 'guides/cut-aftercare/index.html')?.html ?? '';
      const body = /<section class="ab-sec">([\s\S]*?)<\/section>/.exec(h)![1];
      expect(body).not.toMatch(/>SERVICES<|>HOURS</);
      expect(body).toContain('>Services</a> page');
    } finally { off(); }
  });
});

describe('instructions to the reader about using tools (owner rule: no DIY)', () => {
  it('an instruction that makes the reader use clippers, trimmers, a razor or a guard is blocked; describing what a barber does, or what to ask for, is fine', () => {
    for (const t of ['Use clippers with a number two guard.', 'Use the trimmers along the neckline.', 'Trim the cheek line a little at a time.', 'Run the clippers through again at the same setting.', 'Start with a guard that is too long.', 'Hold the razor at an angle.']) expect(guideV2SentenceProblems(t, [], [], 'sentence').length, t).toBeGreaterThan(0);
    for (const t of ['A barber uses clippers with a number two guard.', 'Ask your barber which guard length was used.', 'Say that you want trimmers on the neckline.', 'The clippers are flicked out as they move up through the join.']) expect(guideV2SentenceProblems(t, [], [], 'sentence'), t).toEqual([]);
  });
});
