// Reviewer probes (2026-12-01, round 5): sentences a V2 guide must refuse (B) and a control it must print (P). Each one is a claim that slipped through before.
import { describe, expect, it } from 'vitest';
import { guideV2SentenceProblems } from '../../lib/render/guideLint';

const PROBES: [string, readonly string[], 'B' | 'P'][] = [
  ['When you want the friendliest chair around, visit {shop}.', [], 'B'],
  ['Once the line out the door clears, find the way to {shop}.', [], 'B'],
  ['If you hate waiting around, plan the trip to {shop} in {place}.', [], 'B'],
  ['Before the evening rush, plan the trip to {shop}.', [], 'B'],
  ['From {areas}, the drive is short and easy.', [], 'B'],
  ['The barbers here take their time with every head.', [], 'B'],
  ['A line-up is often thrown in with the cut at no extra cost.', [], 'B'],
  ['A line-up is usually thrown in with the cut.', [], 'B'],
  ['A line-up is included with the cut.', [], 'B'],
  ['Tidy the neckline between visits with a small pair of trimmers.', [], 'B'],
  ['Even out the cheek line with a beard trimmer when it starts to blur.', ['beard'], 'B'],
  ['A fade usually holds its shape until the third week.', [], 'B'],
  ['A hot towel opens the pores and softens the stubble.', ['shave'], 'B'],
  ['A dab of balm keeps a beard soft and shiny.', ['beard'], 'B'],
  ['This style is everywhere this season.', [], 'B'],
  ['Many people ask for a fade and a beard trim in one visit.', [], 'B'],
  ['Most people have a mix of two hair types.', [], 'B'],
  ['Plenty of people try a few barbers before they settle.', [], 'B'],
  ['Stop when the length matches the look you want.', [], 'B'],
  ['A longer guard around a short patch can blend the step into the rest.', [], 'B'],
  ['Light passes with frequent checks work well.', [], 'B'],
  ['If the front keeps falling forward, shorten it.', [], 'B'],
  ['Trim when the shape starts to lose its outline.', [], 'B'],
  ['Blend the sides with a longer guard.', [], 'B'],
  ['Book a trim when the shape starts to lose its outline.', [], 'P'],
  ['If the front keeps falling forward, ask your barber to shorten it.', [], 'P'],
  ['Ask your barber to blend the step, using a longer guard around the short patch.', [], 'P'],
  ['Pick a longer guard, because longer guards are more forgiving.', [], 'B'],
  ['Begin with a longer guard than you think you need, and work at the back first.', [], 'B'],
  ['Start with a number two guard on the sides.', [], 'B'],
  ['Stop when the join looks soft and even.', [], 'B'],
  ['A light pass around the spot can blend it in.', [], 'B'],
  ['The sides are trimmed first, then the chin.', [], 'B'],
  ['The edges get trimmed after the length is even.', [], 'B'],
  ['Work down the sides in small steps.', [], 'B'],
  ['Ask for the longer guard first, then work down.', [], 'B'],
  ['Ask your barber to begin with a longer guard than you think you need.', [], 'P'],
  ['Your barber can blend it in with a light pass around the spot.', [], 'P'],
  ['Ask for a second pass if you want a closer finish.', [], 'P'],
  ['Make a light pass along the jaw and check the mirror.', [], 'B'],
  ['Make a slow pass with the razor.', [], 'B'],
  ['Leave more length on top if you like volume, and trim it back if it feels like too much.', [], 'B'],
  ['Take a little off, judge the result dry, and ask for more if you want.', [], 'B'],
  ['Then look at the cut and adjust it.', [], 'B'],
  ['Your barber sets the length, and you trim the edges.', [], 'B'],
  ['Your barber sets the length, then you shave the neckline.', [], 'B'],
  ['Neaten the edge with trimmers when it blurs.', [], 'B'],
  ['Ask your barber to take a little off first, then ask for more if you want.', [], 'P'],
  ['Your barber sets the length and trims the edges with trimmers.', [], 'P'],
  ['Once the cut is chosen, plan the trip to {shop} in {place}.', [], 'P'],
  ['Once your photo of the cut is saved, plan the trip to {shop}.', [], 'P'],
  ['A barber often finishes the neckline with a razor.', [], 'P'],
];

describe('guide lint probes (round 5)', () => {
  for (const [text, allow, want] of PROBES) {
    it(`${want === 'B' ? 'blocks' : 'prints'}: ${text}`, () => {
      const p = guideV2SentenceProblems(text, allow as never, [], 'sentence');
      expect(p.length > 0 ? 'B' : 'P', p.join('; ')).toBe(want);
    });
  }
});
