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

/** The stored-selection / eligibility conditions of a V2 topic: the V1 ones, or `areas` (the owner typed neighbourhoods: seoGuides.areas). */
export type GuideWhenV2 = GuideWhen | 'areas';
export type V2BlockId = 'intro' | 'points' | 'steps' | 'local' | 'tip';

export interface GuideBlockV2 {
  /** Heading printed over the block (none for intro). One fixed wording, deny-checked as a heading. */
  h?: string;
  /** V2_WORDINGS wordings, each a list of 3 to 5 sentence templates. */
  variants: string[][];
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
const FACT = /\{(?:address|phone|openDays|areas|svc:[a-z-]+|link:[a-z]+)\}/;

/** Every shape rule a topic breaks, as short messages; empty = the shape is right. */
export function guideV2ShapeProblems(def: GuideDefV2): string[] {
  const out: string[] = [];
  for (const k of ['titles', 'blurbs', 'descriptions'] as const) if (def[k].length !== V2_WORDINGS) out.push(`${k}: ${def[k].length} entries instead of ${V2_WORDINGS}`);
  for (const k of ['titles', 'blurbs', 'descriptions'] as const) {
    if (!def[k].some((t) => !t.includes('{'))) out.push(`${k}: at least one entry must have no token (a shop without a place still needs one)`);
    if (new Set(def[k]).size !== def[k].length) out.push(`${k}: two entries are identical`);
  }
  const blocks = def.blocks;
  for (const need of ['intro', 'local', 'tip'] as const) if (!blocks[need]) out.push(`blocks.${need}: missing`);
  if (!blocks.points && !blocks.steps) out.push('blocks: needs `points` (a list of advice) or `steps` (a how-to), or both');
  for (const [id, b] of Object.entries(blocks)) {
    if (!b) continue;
    if (b.variants.length !== V2_WORDINGS) out.push(`${id}: ${b.variants.length} wordings instead of ${V2_WORDINGS}`);
    b.variants.forEach((v, i) => { if (v.length < 3 || v.length > 5) out.push(`${id}#${i}: ${v.length} sentences (3 to 5 needed)`); });
    if (new Set(b.variants.map((v) => v.join(' '))).size !== b.variants.length) out.push(`${id}: two wordings are identical`);
    if (id === 'local') b.variants.forEach((v, i) => { if (!v.some((t) => FACT.test(t))) out.push(`local#${i}: no sentence with a shop-fact token ({address} {phone} {openDays} {svc:..} {link:..})`); });
    if (id !== 'steps' && id !== 'points' && b.h === undefined && id !== 'intro') out.push(`${id}: needs a heading \`h\` (two or more words, no final stop)`);
  }
  const faq = def.faq ?? [];
  if (faq.length < 2) out.push('faq: at least 2 questions');
  faq.forEach((f, i) => {
    if (f.variants.length !== V2_WORDINGS) out.push(`faq[${i}]: ${f.variants.length} wordings instead of ${V2_WORDINGS}`);
    f.variants.forEach((v, j) => { if (v.length < 3 || v.length > 5) out.push(`faq[${i}]#${j}: ${v.length} sentences (3 to 5 needed)`); });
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
    'Guides for {shop} customers',
  ],
  intro: [
    [
      'These guides are short, plain reads on getting the haircut you want.',
      'They cover how to ask for a cut, what to expect in the chair and how to look after the cut once you are home.',
      'Pick the one that fits what you are planning.',
    ],
    [
      'Planning a haircut in {place}?',
      'Start with the topic that fits.',
      'Each guide takes a single question, like how to describe a fade or how long to wait between cuts, and answers it in a few minutes of reading.',
      'Read them in any order, because every guide stands on its own.',
    ],
    [
      'A good haircut starts before you sit down.',
      'These guides help with the part that happens before and after the chair: choosing a style, finding the words to ask for it and keeping it in shape as it grows out.',
      'If you are new to a barbershop, begin with the first visit guide.',
    ],
    [
      'Not sure what to ask for, or what a term means?',
      'The guides below explain barber words, lengths, hair types and styles in everyday language.',
      'Look for the topic you need, and feel free to come back to the others later.',
    ],
    [
      'Here is a collection of how-tos for {shop} customers and anyone planning a cut.',
      'You will find advice on talking to your barber, caring for a fade or a line-up, and what to do between visits.',
      'Each guide is short enough to read before you leave the house.',
    ],
    [
      'Think of this page as a quick reference for your next visit.',
      'There are guides for first visits, for different hair types and for the weather, plus plain explanations of the words barbers use.',
      'Choose a topic below to start.',
    ],
  ],
  servicesLine: [
    ['Not sure what to ask for?', 'The guides explain it in plain words.'],
    ['Read the guides for ideas on choosing a cut and asking for it.'],
    ['Planning a visit?', 'The guides cover what to say, what to bring and how to look after the cut.'],
    ['New to a barbershop, or just unsure about a term?', 'Start with the guides.'],
    ['The guides answer the common questions about haircuts, hair types and aftercare.'],
    ['If you want a hand choosing a style, the guides are a good place to start.'],
  ],
};
