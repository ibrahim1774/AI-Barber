// The lint every guide library sentence passes, at test time AND again at render time (a bad string can never reach a page, even if it slipped
// past the tests). Three independent layers, none skipped:
//   1. copyRules.copyProblems  (R1 to R11, R16): voice, rank, tenure, practices, promises, figures, places, service words, health, people.
//   2. svcDeny.denyProblems    (default-deny: approved sentence shape, tiny charset, 17 deny groups).
//   3. GUIDE_EXTRA_BANNED       (this file): products, product categories, brands' stand-ins and other trades. The first two layers do not cover
//      "beard oil" or "a facial"; a guide page names no product and no other service, so these words never appear.
// Pure, imports only the two rule modules.
import { copyProblems, type VocabGroup } from './copyRules.js';
import { denyProblems, type DenyKind } from './svcDeny.js';

/** Products, product categories and other trades: never in a guide sentence. Whole words, case-insensitive. */
export const GUIDE_EXTRA_BANNED: RegExp = new RegExp('\\b(?:' + [
  'oils?', 'balms?', 'wax(?:es|ing|ed)?', 'sprays?', 'clays?', 'pomades?', 'gels?', 'creams?', 'lotions?', 'serums?', 'powders?', 'tonics?', 'colognes?', 'fragrances?',
  'shampoos?', 'conditioners?', 'soaps?', 'products?', 'brands?', 'kits?', 'sprays?', 'mousse', 'paste',
  'facials?', 'masks?', 'lash(?:es)?', 'brows?', 'eyebrows?', 'threading', 'manicures?', 'pedicures?', 'nails?', 'massages?', 'tattoos?', 'piercings?', 'spa',
  'dye[sd]?', 'dyeing', 'colou?r(?:s|ed|ing)?', 'bleach\\w*', 'perms?', 'relaxers?', 'extensions?', 'weaves?', 'wigs?', 'braids?', 'locs', 'dreadlocks?',
  'clippers?', 'trimmers?', 'razors?', 'blades?',
].join('|') + ')\\b', 'i');

/** Every problem a guide sentence (or a heading) has; empty = it may be printed. `allow` = the service-word groups its guide may use. */
export function guideSentenceProblems(text: string, allow: readonly VocabGroup[], kind: DenyKind = 'sentence'): string[] {
  const out = [...copyProblems(text, { allow }), ...denyProblems(text, kind)];
  const m = GUIDE_EXTRA_BANNED.exec(text);
  if (m) out.push(`G: product or other trade: ${m[0]}`);
  return out;
}

// ── V2 library (plan 2026-11-29) ────────────────────────────────────────────────────────────────
// A V2 sentence is a TEMPLATE: it may hold the tokens guides.ts resolves ({shop}, {place}, {industry}, {svc:<guide>}, {link:<page>} ...). Layers:
//   1. copyRules.copyProblems on the template, strict (R1 to R18; R7 already lets a place in only through {place}).
//   2. svcDeny.denyProblems on the template with every token replaced by a neutral noun, NO group skipped: the `business` group (area, local, near) and the
//      HEALTH group (skin, scalp, clean, grow ...) stay on, so writers phrase around them ("in {place}", never "in the local area").
//   3. GUIDE_EXTRA_BANNED (products, other trades), minus the tool words the topic allows.
//   4. copyRules.outputProblems on the RESOLVED text, at render time (guides.ts resolveSentence, strict).
// Owner decision 2026-11-29: the tool words clippers, trimmers and razors are allowed in tutorial topics ONLY, listed per topic in `allowTools`. Nothing else
// is relaxed: blades, products and the health words stay banned.
export const GUIDE_TOOL_WORDS = ['clippers', 'trimmers', 'razors'] as const;
export type GuideToolWord = (typeof GUIDE_TOOL_WORDS)[number];
const TOOL_RE: Record<GuideToolWord, RegExp> = { clippers: /\bclippers?\b/gi, trimmers: /\btrimmers?\b/gi, razors: /\brazors?\b/gi };
const NEUTRAL = 'item';

/** `text` with the allowed tool words replaced by a neutral noun, so no layer reads them as a tool, a brand stand-in or the shave vocabulary. */
export function maskTools(text: string, allowTools: readonly GuideToolWord[] = []): string {
  let out = text;
  for (const t of allowTools) out = out.replace(TOOL_RE[t], NEUTRAL);
  return out;
}

const TOKEN_ANY = /\{[^{}]*\}/g;

/** Every problem a V2 template sentence has; empty = it may be stored in the library. `allow` = service-word groups, `allowTools` = tool words (tutorial topics only). */
export function guideV2SentenceProblems(tpl: string, allow: readonly VocabGroup[] = [], allowTools: readonly GuideToolWord[] = [], kind: DenyKind = 'sentence'): string[] {
  const masked = maskTools(tpl, allowTools);
  // strict: the resolver (guides.ts resolveSentence, strict) applies R12 to R18 at render time, so the library is held to them too (a sentence they would drop must not be stored).
  const out = [...copyProblems(masked, { allow, strict: true }), ...denyProblems(masked.replace(TOKEN_ANY, NEUTRAL), kind)];
  const m = GUIDE_EXTRA_BANNED.exec(masked);
  if (m) out.push(`G: product or other trade: ${m[0]}`);
  return out;
}
