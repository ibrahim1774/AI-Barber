// The lint every guide library sentence passes, at test time AND again at render time (a bad string can never reach a page, even if it slipped
// past the tests). Three independent layers, none skipped:
//   1. copyRules.copyProblems  (R1 to R11, R16): voice, rank, tenure, practices, promises, figures, places, service words, health, people.
//   2. svcDeny.denyProblems    (default-deny: approved sentence shape, tiny charset, 17 deny groups).
//   3. GUIDE_EXTRA_BANNED       (this file): products, product categories, brands' stand-ins and other trades. The first two layers do not cover
//      "beard oil" or "a facial"; a guide page names no product and no other service, so these words never appear.
// Pure, imports only the two rule modules.
import { copyProblems, type VocabGroup } from './copyRules.js';
import { denyProblems, type DenyKind } from './svcDeny.js';
import { guideV2CopyProblems, guideV2DenyProblems } from './guideV2Rules.js';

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

// ── V2 library (plan 2026-11-29; loosened 2026-11-30) ──────────────────────────────────────────
// A V2 sentence is a TEMPLATE: it may hold the tokens guides.ts resolves ({shop}, {place}, {areas}, {svc:<guide>}, {link:<page>} ...). Layers, all in guideV2Rules.ts and here:
//   1. guideV2Rules.guideV2CopyProblems on the template, strict: the V2 rule set (money, awards, health, invented local facts, shop claims, we/our, digits, promises, R8 service
//      words, token rules R12 to R18). Everyday words (top, most, better, than, every, leave, listen, calm, treat, book ...) are allowed; see that file for the full statement.
//   2. the svcDeny groups charset, structure, obfuscation (spread-out letters only), voice and spanish on the template (no approved-shape rule: a sentence may start with any word).
//   3. GUIDE_V2_EXTRA_BANNED: products, other trades and brands. The tool names clippers, trimmers, razors, blades, comb and guard are allowed in every guide (owner decision
//      2026-11-30, replacing the tutorial-only `allowTools` of 2026-11-29, which is now accepted but unnecessary).
//   4. copyRules.outputProblems on the RESOLVED text, at render time (guides.ts resolveSentence, strict).
export const GUIDE_TOOL_WORDS = ['clippers', 'trimmers', 'razors'] as const;
export type GuideToolWord = (typeof GUIDE_TOOL_WORDS)[number];
const TOOL_RE: Record<GuideToolWord, RegExp> = { clippers: /\bclippers?\b/gi, trimmers: /\btrimmers?\b/gi, razors: /\brazors?\b/gi };
const NEUTRAL = 'item';

/** `text` with the given tool words replaced by a neutral noun (kept for the V1 path and for tests; V2 guides no longer need it). */
export function maskTools(text: string, allowTools: readonly GuideToolWord[] = []): string {
  let out = text;
  for (const t of allowTools) out = out.replace(TOOL_RE[t], NEUTRAL);
  return out;
}

/** Products, other trades and brand-like words that stay banned in a V2 guide: GUIDE_EXTRA_BANNED without the tool names. */
export const GUIDE_V2_EXTRA_BANNED: RegExp = new RegExp('\\b(?:' + [
  'oils?', 'balms?', 'wax(?:es|ing|ed)?', 'sprays?', 'clays?', 'pomades?', 'gels?', 'creams?', 'lotions?', 'serums?', 'powders?', 'tonics?', 'colognes?', 'fragrances?',
  'shampoos?', 'conditioners?', 'soaps?', 'products?', 'brands?', 'kits?', 'mousse', 'paste',
  'facials?', 'masks?', 'lash(?:es)?', 'brows?', 'eyebrows?', 'threading', 'manicures?', 'pedicures?', 'nails?', 'massages?', 'tattoos?', 'piercings?', 'spa',
  'dye[sd]?', 'dyeing', 'colou?r(?:s|ed|ing)?', 'bleach\\w*', 'perms?', 'relaxers?', 'extensions?', 'weaves?', 'wigs?', 'braids?', 'locs', 'dreadlocks?',
].join('|') + ')\\b', 'i');

const TOKEN_ANY = /\{[^{}]*\}/g;

/** Every problem a V2 guide template has; empty = it may be stored in the library and printed. `allow` = service-word groups; `_allowTools` is accepted for old callers and ignored (tools are allowed in every guide). */
export function guideV2SentenceProblems(tpl: string, allow: readonly VocabGroup[] = [], _allowTools: readonly GuideToolWord[] = [], kind: DenyKind = 'sentence'): string[] {
  const out = [...guideV2CopyProblems(tpl, { allow, strict: true }), ...guideV2DenyProblems(tpl, kind)];
  const m = GUIDE_V2_EXTRA_BANNED.exec(tpl);
  if (m) out.push(`G: product or other trade: ${m[0]}`);
  return out;
}
