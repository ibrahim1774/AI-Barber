// The V2 guide library (plan 2026-11-29): SEO guide pages that carry the shop's own facts. Data and types only.
//
// V1 (guideLibrary.ts) is frozen: its hashes are pinned and it has NO tokens. V2 is a separate table so V1 never changes. A topic is on a site when the
// site carries the `seoGuides` stamp (guidePages.ts guidesV2On) AND this table holds content for it; with a topic missing here the V1 text (if the topic has
// any) is used, so shipping the machinery before the prose changes nothing a visitor reads except which guides are chosen.
//
// SHAPE. Every text is a TEMPLATE, written like a V1 sentence (approved shape, no "we", no figures, no place except through {place}) but it may hold the tokens of
// guides.ts: {shop} {place} {industry} {svc:<guide>} {link:location|hours|book|services|contact} (and {phone}, {address}, {openDays}, {price} in the `local`
// block only). A sentence whose token has no value is dropped, never repaired, so no sentence can say what the owner did not tell us.
//   titles, blurbs, descriptions   6 each; some with tokens, some without. The first that resolves (starting at the picked one) is printed.
//   blocks.<id>.variants           6 wordings per block, each 3 to 5 sentences. `intro` and `tip` are paragraphs, `points` and `steps` lists, `local` the
//                                  shop-facts paragraph (what makes a page indexable: guidePages.ts guideIndexable), `faq` questions with 6 wordings of the answer.
// The wording shown comes from the stored seed (guidePages.ts guideVariant on `g2.<id>.<block>`, 0..n-1) or the owner's pick.
// Every sentence passes guideLint.guideV2SentenceProblems with 0 problems (tests/render/guideLibraryV2.test.ts); its hash is frozen once published.
//
// THE PROSE IS WRITTEN LATER (section H of the plan): this file holds the machinery and an EMPTY library.
import type { VocabGroup } from './copyRules.js';
import type { GuideToolWord } from './guideLint.js';
import type { GuideWhen } from './guideLibrary.js';
import type { GuidePageId } from './guideIds.js';
import { WRITTEN_TOPICS } from './guideLibraryV2/index.js';

/** How many wordings every V2 text has. */
export const V2_WORDINGS = 6;
/** Whole written wordings per prose block (owner decision 2026-11-30: coherence wins over sentence mixing, so variety between sites comes from MORE whole wordings): at least this many, at most V2_MAX_WORDINGS. */
export const V2_MIN_WORDINGS = 16;
export const V2_MAX_WORDINGS = 20;
/** Whole answers per FAQ question, questions per topic, and standalone items in a points pool. */
export const V2_MIN_FAQ_ANSWERS = 12;
export const V2_MIN_FAQ_QUESTIONS = 5;
export const V2_MIN_POOL = 12;

/** The stored-selection / eligibility conditions of a V2 topic: the V1 ones, or `areas` (the owner typed neighbourhoods: seoGuides.areas). */
export type GuideWhenV2 = GuideWhen | 'areas';
export type V2BlockId = 'intro' | 'points' | 'steps' | 'local' | 'tip';

export interface GuideBlockV2 {
  /** Heading printed over the block (none for intro). One fixed wording, deny-checked as a heading. */
  h?: string;
  /** Whole wordings, each a list of 3 to 5 sentence templates, printed in written order (V2_MIN_WORDINGS to V2_MAX_WORDINGS of them). One is chosen per site by the seed. */
  variants: string[][];
  /** `points` only: standalone items (each makes sense with nothing around it: no it, they, this, that, one, both, then, also, the same, the photo ...) from which a site draws 3 to 5 in a seeded order. At least V2_MIN_POOL. */
  pool?: string[];
}
export interface GuideFaqV2 { q: string; variants: string[][] }

export interface GuideDefV2 {
  titles: string[];
  blurbs: string[];
  /** Meta descriptions: up to 155 characters AFTER resolution. */
  descriptions: string[];
  when?: GuideWhenV2;
  /** Service-name vocabulary groups the sentences may use (copyRules R8). */
  allow: VocabGroup[];
  /** Tool words this TUTORIAL topic may use (owner decision 2026-11-29). Absent = none. */
  allowTools?: GuideToolWord[];
  /** structuralGuide() ids (familyKeywords.ts) of the shop's services this topic links to ("On this site", and the reverse links on service pages). */
  svcGuides?: string[];
  blocks: Partial<Record<V2BlockId, GuideBlockV2>>;
  faq?: GuideFaqV2[];
}

/**
 * The V2 content: one file per topic in lib/render/guideLibraryV2/<id>.ts, collected by guideLibraryV2/index.ts (a topic whose file exports null is not offered).
 * This object is a mutable COPY so a test can install a fixture topic and remove it again (tests/render/helpers/guideV2Fixture.ts).
 */
export const GUIDE_LIBRARY_V2: Partial<Record<GuidePageId, GuideDefV2>> = { ...WRITTEN_TOPICS };

export const hasV2 = (id: GuidePageId): boolean => Object.prototype.hasOwnProperty.call(GUIDE_LIBRARY_V2, id) && !!GUIDE_LIBRARY_V2[id];

/** Fixed small words the V2 guide pages print (not editable, no claims). Kept apart from GUIDE_UI so the frozen V1 hashes do not move. */
export const GUIDE_UI_V2 = {
  relatedGuides: 'Related guides',
  alsoOnThisSite: 'Also on this site',
} as const;

// ── Shape rules (used by the writer check and by tests/render/guideLibraryV2.test.ts) ──────────────

/** A template that carries a fact of the SHOP; the same pattern as guidePages.FACT_TOKEN (kept here so this file imports nothing at run time but the topic files). */
/** Words that point back at something said before. Kept in step with guidePages.DEPENDENT (this file imports nothing from it). */
const DEPENDENT_RE = /^(?:it|its|they|them|those|these|that|this|both|either|then|so|and|but|also|the rest|the same|one|neither|instead|otherwise|if not|if you do not|if you don't|if so|next|the reason|the difference|the gap|the change|the note|the photo|the result|the slope|the blend)\b|\b(?:that change|that line|that look|that length|that shape|this photo|the note|it better|avoid it|the one|which one|wear one|have one|pick one|choose one|about it|describe it|say it|listen to it|ask it|show it|use it|bring it|keep it|check it|give it|try it|leave it|mention it|read it|write it down|any of them|take those|using both|both|those|that part|the occasion|the rest|either way|that way|the two jobs|the other|the same|also|then|if not|if you do not|if you don't|if so|do the same)\b|\bnext\.$/i;
const FACT = /\{(?:address|phone|openDays|areas|svc:[a-z-]+|link:[a-z]+)\}/;

/** Every shape rule a topic breaks, as short messages; empty = the shape is right. */
/**
 * Every block is self-contained: a definite reference ("the photo", "your note", "the plan", "the occasion") is only used when the same wording (or the same question, for an answer) has already
 * named the thing. A page prints ONE wording per block, and a block can be printed without the others, so a reference to something another block introduced would dangle.
 */
const DEFINITE: [string, RegExp, RegExp][] = [
  ['photo', /\b(?:the|your|that|this) (?:photo|picture)s?\b/i, /\b(?:photos?|pictures?)\b/i],
  ['note', /\b(?:the|your|that|this) (?:notes?|list)\b/i, /\b(?:notes?|list|write|written)\b/i],
  ['plan', /\bthe plan\b/i, /\bplan\b/i],
  ['occasion', /\bthe (?:occasion|event|date)\b/i, /\b(?:occasion|event|date|wedding|party)\b/i],
];
export function danglingReferences(sentences: readonly string[], question = ''): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const [k, , intro] of DEFINITE) if (question && intro.test(question)) seen.add(k);
  for (const s of sentences) {
    for (const [k, ref, intro] of DEFINITE) if (ref.test(s) && !seen.has(k) && !intro.test(s.replace(new RegExp(ref.source, 'gi'), ''))) out.push(`"${s}" refers to "the ${k}" before anything named it`);
    for (const [k, , intro] of DEFINITE) if (intro.test(s)) seen.add(k);
  }
  return out;
}

export function guideV2ShapeProblems(def: GuideDefV2): string[] {
  const out: string[] = [];
  for (const k of ['titles', 'blurbs', 'descriptions'] as const) if (def[k].length !== V2_WORDINGS) out.push(`${k}: ${def[k].length} entries instead of ${V2_WORDINGS}`);
  for (const k of ['titles', 'blurbs', 'descriptions'] as const) {
    if (!def[k].some((t) => !t.includes('{'))) out.push(`${k}: at least one entry must have no token (a shop without a place still needs one)`);
    if (new Set(def[k]).size !== def[k].length) out.push(`${k}: two entries are identical`);
    def[k].forEach((t, i) => { if (t.includes('{shop}')) out.push(`${k}[${i}]: a title, blurb or description is never a navigation line ({shop} only in the local block)`); });
  }
  const blocks = def.blocks;
  for (const need of ['intro', 'local', 'tip'] as const) if (!blocks[need]) out.push(`blocks.${need}: missing`);
  if (!blocks.points && !blocks.steps) out.push('blocks: needs `points` (a list of advice) or `steps` (a how-to), or both');
  for (const [id, b] of Object.entries(blocks)) {
    if (!b) continue;
    const prose = id === 'intro' || id === 'steps' || id === 'local' || id === 'tip';
    const min = prose ? V2_MIN_WORDINGS : V2_WORDINGS;
    if (b.variants.length < min || b.variants.length > V2_MAX_WORDINGS) out.push(`${id}: ${b.variants.length} wordings (${min} to ${V2_MAX_WORDINGS} needed)`);
    b.variants.forEach((v, i) => { if (v.length < 3 || v.length > 5) out.push(`${id}#${i}: ${v.length} sentences (3 to 5 needed)`); });
    if (new Set(b.variants.map((v) => v.join(' '))).size !== b.variants.length) out.push(`${id}: two wordings are identical`);
    b.variants.forEach((v, i) => danglingReferences(v).forEach((m) => out.push(`${id}#${i}: ${m}`)));
    // The place name belongs to a navigation sentence ("Plan the trip to {shop} in {place}.") and to titles / blurbs / descriptions, never stuffed into advice ("Tell your barber in {place} ...").
    for (const v of [...b.variants, ...(b.pool ? [b.pool] : [])]) for (const t of v) if (/\{place\}/.test(t) && !/\{shop\}/.test(t)) out.push(`${id}: {place} only inside a navigation sentence with {shop}: ${t}`);
    if (id === 'local') b.variants.forEach((v, i) => { if (!v.some((t) => FACT.test(t))) out.push(`local#${i}: no sentence with a shop-fact token ({address} {phone} {openDays} {svc:..} {link:..})`); });
    if (id !== 'steps' && id !== 'points' && b.h === undefined && id !== 'intro') out.push(`${id}: needs a heading \`h\` (two or more words, no final stop)`);
    if (id === 'points') {
      if ((b.pool?.length ?? 0) < V2_MIN_POOL) out.push(`points: a pool of at least ${V2_MIN_POOL} standalone items is needed`);
      (b.pool ?? []).forEach((t, i) => { if (DEPENDENT_RE.test(t)) out.push(`points.pool[${i}]: not standalone (refers back with it / they / this / that / one / both / then / also / the same ...): ${t}`); });
      if (new Set(b.pool ?? []).size !== (b.pool ?? []).length) out.push('points.pool: two items are identical');
      (b.pool ?? []).forEach((t, i) => danglingReferences([t]).forEach((m) => out.push(`points.pool[${i}]: ${m}`)));
    }
  }
  const faq = def.faq ?? [];
  for (const f of faq) for (const v of f.variants) for (const t of v) if (/\{place\}/.test(t)) out.push(`faq: no {place} in an answer: ${t}`);
  if (faq.length < V2_MIN_FAQ_QUESTIONS) out.push(`faq: at least ${V2_MIN_FAQ_QUESTIONS} questions`);
  // A question about doing it yourself ("Should you tidy your beard before a visit?", "Can you tidy a shave between visits?") gets a clear answer first, never a hedge.
  const HEDGE = /^(?:usually not|not usually|it depends|it is usually (?:better|wiser) not|it is (?:better|wiser) not|mostly no|probably not|often not|generally not|not always|better not|leave\b[^.]*\balone at first)/i;
  faq.forEach((f, i) => { if (/^(?:should|can|could|may) you (?:tidy|trim|shave|fix|cut|touch|neaten|edge|blend|clip)\b/i.test(f.q)) f.variants.forEach((v, j) => { if (HEDGE.test(v[0])) out.push(`faq[${i}]#${j}: a question about doing it yourself needs a clear answer first (No, because ... and your barber), not "${v[0]}"`); }); });
  faq.forEach((f, i) => {
    if (f.variants.length < V2_MIN_FAQ_ANSWERS || f.variants.length > V2_MAX_WORDINGS) out.push(`faq[${i}]: ${f.variants.length} whole answers (${V2_MIN_FAQ_ANSWERS} to ${V2_MAX_WORDINGS} needed)`);
    f.variants.forEach((v, j) => { if (v.length < 3 || v.length > 5) out.push(`faq[${i}]#${j}: ${v.length} sentences (3 to 5 needed)`); });
    if (new Set(f.variants.map((v) => v.join(' '))).size !== f.variants.length) out.push(`faq[${i}]: two answers are identical`);
    f.variants.forEach((v, j) => { if (/^(?:then|so|and|but|also|next|instead|otherwise|say so|those|these|after that|finally)\b/i.test(v[0])) out.push(`faq[${i}]#${j}: an answer starts with the sentence that answers the question, not a connector: ${v[0]}`); });
    f.variants.forEach((v, j) => danglingReferences(v, f.q).forEach((m) => out.push(`faq[${i}]#${j}: ${m}`)));
  });
  return out;
}

export type V2TemplateKind = 'sentence' | 'heading' | 'question';
/** Every template of a topic with where it sits, for linting one by one. */
export function guideV2Templates(def: GuideDefV2): { where: string; kind: V2TemplateKind; text: string }[] {
  const out: { where: string; kind: V2TemplateKind; text: string }[] = [];
  def.titles.forEach((text, i) => out.push({ where: `titles[${i}]`, kind: 'heading', text }));
  def.blurbs.forEach((text, i) => out.push({ where: `blurbs[${i}]`, kind: 'sentence', text }));
  def.descriptions.forEach((text, i) => out.push({ where: `descriptions[${i}]`, kind: 'sentence', text }));
  for (const [id, b] of Object.entries(def.blocks)) {
    if (!b) continue;
    if (b.h) out.push({ where: `${id}.h`, kind: 'heading', text: b.h });
    b.variants.forEach((v, i) => v.forEach((text, j) => out.push({ where: `${id}#${i}[${j}]`, kind: 'sentence', text })));
    (b.pool ?? []).forEach((text, i) => out.push({ where: `${id}.pool[${i}]`, kind: 'sentence', text }));
  }
  (def.faq ?? []).forEach((f, i) => {
    out.push({ where: `faq[${i}].q`, kind: 'question', text: f.q });
    f.variants.forEach((v, j) => v.forEach((text, k) => out.push({ where: `faq[${i}]#${j}[${k}]`, kind: 'sentence', text })));
  });
  return out;
}

// ── The Guides hub page (/guides/) and the one line on the Services page, V2 text for a stamped site ─────────────────────────────────
// Same standard as a topic: 6 titles, 6 wordings of the intro (3 to 5 sentences) and 6 of the Services-page line (1 or 2 sentences), tokens as in a topic, each wording a different angle.
// The owner's own words (copy["guides.hub.title|intro|line"]) still win. The hub has no `local` block: it lists the guides and links to the service pages through the page itself.
export const GUIDE_HUB_V2: { titles: string[]; intro: string[][]; servicesLine: string[][] } = {
  titles: [
    'Hair and grooming guides',
    'Haircut guides for {place}',
    'Guides to getting the cut you want',
    'Barbershop guides for {place}',
    'Haircut tips and how-tos',
    'Plain-English haircut guides',
  ],
  // The hub lists a different set of guides on every site, so no intro names a specific guide or topic: they only describe what a guide is.
  intro: [
    [
      'These guides are short, plain reads on getting the haircut you want.',
      'They cover the questions people ask when they plan a cut.',
      'Pick the one that fits what you are planning.',
    ],
    [
      'Planning a haircut in {place}?',
      'Each guide takes a single question and answers it in a short read.',
      'Read them in any order, because every guide stands on its own.',
    ],
    [
      'A good haircut starts before you sit down.',
      'These guides help with the parts around the chair: finding the words to ask for a cut, knowing what to expect and choosing a length.',
      'Start wherever your question is.',
    ],
    [
      'Not sure what to ask for, or what a term means?',
      'The guides below explain things in everyday language.',
      'Look for the topic you need, and feel free to come back to the others later.',
    ],
    [
      'Here is a collection of how-tos for anyone planning a cut.',
      'Each one is short enough to read before you set out, and none of them needs any background.',
      'Choose a guide below to start.',
    ],
    [
      'Think of this page as a quick reference for your next visit.',
      'Each guide answers one question, in plain words.',
      'Choose a topic below to start.',
    ],
  ],
  servicesLine: [
    ['Not sure what to ask for?', 'The guides explain it in plain words.'],
    ['Read the guides for ideas on choosing a cut and asking for it.'],
    ['Planning a visit?', 'The guides cover what to say and what to bring.'],
    ['New to a barbershop, or just unsure about a term?', 'Start with the guides.'],
    ['The guides answer common questions about haircuts, in short reads.'],
    ['If you want a hand choosing a cut, the guides are a good place to start.'],
  ],
};
