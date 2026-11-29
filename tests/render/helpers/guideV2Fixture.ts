// A tiny V2 library for tests ONLY: the real GUIDE_LIBRARY_V2 is empty until the library is written (plan 2026-11-29, section H). A test installs these
// topics before it renders and removes them afterwards, so no other test ever sees them. Every sentence here passes guideV2SentenceProblems (checked by
// tests/render/guideLibraryV2.test.ts). The wordings are rotations of a small pool: they differ per wording but are NOT written to read well, never copy them.
import { GUIDE_LIBRARY_V2, type GuideDefV2 } from '../../../lib/render/guideLibraryV2';
import type { GuidePageId } from '../../../lib/render/guideIds';

/** `n` wordings of `len` sentences each, rotating through `pool` (distinct sentences inside a wording as long as pool.length >= 2 * len). */
const rot = (pool: string[], n = 6, len = 3): string[][] => Array.from({ length: n }, (_, i) => Array.from({ length: len }, (_, j) => pool[(i + j * 2) % pool.length]));

const INTRO = [
  'Plan your first visit to {shop} in {place} with a photo of the cut you want.', 'A first visit is simple when you know the cut you want.', 'This page is a short guide to a first visit in {place}.',
  'Start with the cut you want, then move on to the details.', 'Decide on the cut you want before you sit down.', 'Tell your barber what you like about your current cut.',
  'Plan the trip to {shop} in {place} before the visit.',
];
const POINTS = [
  'Say how short you want the sides and the back.', 'Bring a photo of the cut you have in mind.', 'Ask your barber to explain any term you do not know.',
  'Tell your barber which cut you want and how you style your hair.', 'Show a photo if you can, and say which part of it you like.', 'Confirm the plan with your barber before the cutting starts.',
  'Ask your barber how to care for the cut at home.',
];
// Every `local` sentence needs a shop fact (an address, a page that is a file, the booking link or a service): without any, the whole block drops and the guide is not indexable.
const LOCAL = [
  'Look for {shop} at {address} when you plan the trip.', 'Find the way to {shop} on the {link:location} page.', 'Check the {link:hours} page before you plan the trip.',
  'Look at the {link:hours} page, then plan the trip.', 'Check the {link:location} page, then plan the trip.', 'Read about {svc:haircut} on its own page before you decide.',
  'Look at the {link:hours} page before you choose a time.',
];
const TIP = [
  'Keep the plan simple and speak up during the cut.', 'Confirm the plan with your barber before the cutting starts.', 'Ask your barber how to care for the cut at home.',
  'Decide on the cut you want before you sit down.', 'Say how short you want the sides and the back.', 'Show a photo if you can, and say which part of it you like.', 'Bring a photo of the cut you have in mind.',
];

export function fixtureDef(over: Partial<GuideDefV2> = {}): GuideDefV2 {
  return {
    titles: ['What to expect on a first visit', 'Your first visit in {place}', 'A first visit guide for {place}', 'How to plan a first haircut visit', 'A short guide to a first visit', 'Planning a first visit to {shop}'],
    blurbs: ['Learn what to plan before a first visit.', 'Learn how to plan a first visit in {place}.', 'Plan a first visit to {shop} in {place}.', 'See what to plan before a first haircut.', 'Read how to prepare for a first visit.', 'Learn what to plan before a first haircut.'],
    descriptions: [
      'Plan a first visit to {shop} in {place} with a photo of the cut you want and a clear idea of the length.', 'Read a short guide to a first visit in {place}.',
      'Learn how to plan a first visit to {shop} in {place}.', 'Read what to plan before a first visit in {place}.', 'Plan a first haircut in {place} with a clear idea of the cut.', 'Read what to say and what to bring on a first visit.',
    ],
    allow: [],
    blocks: {
      intro: { variants: rot(INTRO) },
      points: { h: 'Things to say', variants: rot(POINTS) },
      local: { h: 'Plan the trip', variants: rot(LOCAL) },
      tip: { h: 'Keep in mind', variants: rot(TIP) },
    },
    ...over,
  };
}

/** A tutorial topic: tool words allowed (owner decision 2026-11-29), linked to the shop's beard-trim service. */
export function tutorialDef(): GuideDefV2 {
  const STEPS = [
    'Use the trimmers along the neckline and around the ears.', 'Use clippers with a guard to keep the length even.', 'Use the trimmers for the edges, then check the line in the mirror.',
    'Start with a guard on the clippers and work in short passes.', 'Check the shape in a mirror after each pass with the trimmers.', 'Use a razor along the neckline.', 'Say how short you want the sides and the back.',
  ];
  return fixtureDef({
    titles: ['A trimming tutorial', 'Trimming a beard step by step', 'How to trim with a guard', 'A step by step trimming guide', 'Trimming tips in {place}', 'A trimming tutorial for {place}'].map((t) => t.replace('tips', 'steps')),
    when: 'beard-service', allow: ['beard', 'beard-trim'], allowTools: ['clippers', 'trimmers', 'razors'], svcGuides: ['beard-trim', 'cut-beard'],
    blocks: { intro: { variants: rot(INTRO) }, steps: { h: 'Steps to follow', variants: rot(STEPS) }, local: { h: 'Plan the trip', variants: rot(LOCAL) }, tip: { h: 'Keep in mind', variants: rot(TIP) } },
  });
}

/** Installs fixture topics into the real GUIDE_LIBRARY_V2 (replacing a written topic of the same id for the moment) and returns the function that puts the previous state back. */
export function installV2(defs: Partial<Record<GuidePageId, GuideDefV2>>): () => void {
  const ids = Object.keys(defs) as GuidePageId[];
  const before = new Map(ids.map((id) => [id, GUIDE_LIBRARY_V2[id]]));
  for (const id of ids) GUIDE_LIBRARY_V2[id] = defs[id];
  return () => { for (const id of ids) { const b = before.get(id); if (b) GUIDE_LIBRARY_V2[id] = b; else delete GUIDE_LIBRARY_V2[id]; } };
}
