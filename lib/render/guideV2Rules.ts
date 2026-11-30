// The rules a V2 GUIDE template passes (plan 2026-11-29; loosened by the owner 2026-11-30 so the prose reads like a friendly barber talking).
// They apply to the V2 guide library ONLY: guideLint.guideV2SentenceProblems at test time and guides.resolveSentence (called with a tools list) at render time. Every other
// text keeps copyRules.copyProblems and svcDeny exactly as they were (service pages, the V1 guide library, model service text, owner text).
//
// STILL BLOCKED in a guide: prices and money; awards, rankings and superlatives of the best / #1 / leading kind; health, medical, hair-growth and product-result claims
// (skin, scalp, growth, safe, clean, damage, cure ...); invented local facts (a landmark, a neighbourhood, a place that is not {place} / {areas}); claims about THIS
// shop that no token supplies (walk-ins, parking, opening hours, prices, wait times, amenities); we / our / us / I; digits; promises and guarantees; products and other trades.
// ALLOWED (everyday advice): top, most, least, better, shorter, than, every, all, leave, listen, add, follow, calm, nervous, relaxed, treat, praise; general time phrasing
// ("how long", "every few weeks", "a few minutes", "next visit", "grows out"); book / booking / appointment as general advice; the tools clippers, trimmers, razors, comb,
// guard; guard numbers spelled out ("a number two guard"); sentences that start with any verb or a normal subject; what a barber typically does ("a barber often checks
// the neckline"), never what THIS shop does. Sentence structure, characters, other-language and capital-letter rules stay (svcDeny groups charset, structure, obfuscation,
// language, voice, spanish).
// Pure, imports only the two rule modules.
import { TOKEN_RE, VOCAB, VOCAB_GROUPS, isKnownToken, strictProblems, type VocabGroup } from './copyRules.js';
import { denyProblems, type DenyKind } from './svcDeny.js';

const w = (body: string): RegExp => new RegExp(`\\b(?:${body})\\b`, 'i');
const TOKEN_ANY = /\{[^{}]*\}/g;

/** [id, why, regex]: matched against the sentence with tokens taken out. */
const RULES: { id: string; re: RegExp }[] = [
  // R1 voice
  { id: 'R1', re: w("we|we're|we've|we'll|we'd|our|ours|ourselves|us|i|i'm|i've|i'll|i'd|my|mine|myself|me") },
  // R2 awards, rankings, superlatives of the best kind, claims of skill
  { id: 'R2', re: /#1|\b(?:best|finest|greatest|number one|leading|premier|ultimate|top[\s-](?:rated|notch|tier|quality|class|barbers?|shops?|choice|pick|spot)|world-?class|unmatched|unrivall?ed|second to none|awards?|award-winning|voted|renowned|famous|legendary|iconic|elite|premium|luxury|luxurious|perfect|perfectly|flawless|amazing|incredible|outstanding|superb|fantastic|wonderful|awesome|exceptional|excellence|expert|experts|expertise|professional|professionals|skilled|talented|passionate|high-?quality|quality|precision|artisan|craftsmanship|crafted|state-of-the-art|trusted|reliable|recommended?|recommendations?|friendly|welcom\w*|cozy|atmosphere|ambien\w*|vibes?)\b/i },
  // R3 tenure and credentials
  { id: 'R3', re: /\b(?:established|est\.|decades?|generations?|family[\s-]owned|licen[cs]\w*|certif\w*|accredit\w*|qualif\w*|insured|bonded|veterans?|seasoned|experienc\w*|trained|reput\w*|specialist\w*|master barbers?|(?:many|several|over|for) years)\b/i },
  // R4 this shop's practices and amenities (a claim no token supplies)
  { id: 'R4', re: /\b(?:walk-?ins?|appointments? only|appointment-only|parking|wheelchair|accessible|wi-?fi|complimentary|(?<!feel )free|same-day|no wait|wait(?:ing)? times?|open late|open early|open every day|every day of the week|24\/7|cash|cards?|payments?|pay|refreshments?|coffee|beer|drinks?)\b|\b(?:is|are|stays?|remains?)\s+open\b|\bopens?\s+(?:at|on|late|early)\b|\bcloses?\s+(?:at|early|on)\b|\b(?:opening|business)\s+hours\b/i },
  // R5 promises and guarantees
  { id: 'R5', re: /\b(?:guarantee[ds]?|guaranteeing|satisfaction|satisfied|promise[sd]?|promising|ensur\w*|assur\w*|definitely|delight\w*|thrilled|refund\w*|money-?back|peace of mind|no risk|risk-?free|rest assured|you'?ll love|you will love|you'?ll enjoy|you will enjoy)\b|100\s*%/i },
  // R6 money
  { id: 'R6', re: /\b(?:affordable|cheap\w*|competitive|deals?|discounts?|inexpensive|value for money|prices?|pricing|priced|costs?|costing|fees?|charges?|charged|money|dollars?|bucks?|cents?|usd|rates?|gratuity|tipping|paid|paying|expensive|budget)\b|[$£€]/i },
  // R7 places that are not {place} / {areas}
  { id: 'R7', re: /\b(?:near|nearby|serving|serves|surrounding|downtown|uptown|neighbou?rhoods?|borough|county|district|suburb|in town|around the corner|street|avenue|boulevard|plaza|city|town|village|locally|local|zip|postcode|beach|mall|airport|brooklyn|manhattan|queens|bronx|harlem|london|paris|chicago|miami|houston|dallas|austin|atlanta|boston|seattle|denver|phoenix|vegas|toronto|vancouver|montreal|texas|california|florida|ohio|mexico|canada|england|scotland|wales|ireland|usa|uk)\b|\b(?:in|around|near|across)\s+(?:the|this|our|your)\s+area\b/i },
  // R9 people and reviews
  { id: 'R9', re: /["“”]|\b(?:clients?|customers?|guests?|regulars?)\s+(?:say|said|love|loves|trust|choose|keep|return|come back|rave)\b|\b(?:testimonials?|reviews?|reviewed|rated|ratings?|stars?|thousands|hundreds|many clients|barber named)\b/i },
  // R10 health, body and hair-growth claims, product results
  { id: 'R10', re: /\b(?:health\w*|medic\w*|hair ?loss|bald\w*|thinning|scalps?|skin\w*|cure[sd]?|curing|heal\w*|prevent\w*|treatments?|therap\w*|dermat\w*|dandruff|itch\w*|flak\w*|headache\w*|migraine\w*|pain\w*|sore|soreness|aches?|aching|hurt\w*|sting\w*|blood|circulat\w*|sooth\w*|tea tree|sensitiv\w*|allerg\w*|infect\w*|hygien\w*|sanit\w*|steril\w*|disinfect\w*|clean|cleans|cleaned|cleaning|cleaner|cleanest|clean-?\w*|germ\w*|bacteri\w*|virus\w*|safe|safer|safest|safely|safety|harm\w*|damag\w*|repair\w*|restor\w*|nourish\w*|hydrat\w*|moistur\w*|vitamin\w*|collagen|detox\w*|toxin\w*|wrinkle\w*|acne|eczema|psoriasis|rash\w*|inflam\w*|irritat\w*|burn\w*|scar\w*|swell\w*|bleed\w*|wound\w*|growth|regrow\w*|thicken\w*|strengthen\w*|follic\w*|stress\w*|anxi\w*|depress\w*|insomnia|wellness|well-?being|holistic|organic|chemical\w*|ingredient\w*|hormone\w*|immun\w*|disease\w*|illness\w*|symptom\w*|diagnos\w*|prescri\w*|doctor\w*|physician\w*|clinic\w*|surgeon\w*|surgery|mental|rejuvenat\w*|anti-?ag\w*|miracle\w*|magic\w*|wonders)\b|\bgrow(?:s|ing)?\s+(?:faster|longer|thicker|fuller|stronger|quicker|more)\b|\bhelps?\s+(?:your\s+|the\s+)?(?:hair\s+)?grow\b|\b(?:leaves?|leaving)\s+(?:you|your hair)\b|\blooks?\s+(?:great|amazing|stunning|its best|your best|perfect)\b|\byou(?:'| )?(?:ll|will)\s+(?:look|feel|love|be sure)\b|\b(?:long-?lasting|forever|permanent\w*|lifetime)\b/i },
  // R11 no tattoo anywhere (Ibrahim, 2026-11-04)
  { id: 'R16', re: /\btattoo\w*/i },
  // Other trades, products and brands: the product list of GUIDE_EXTRA_BANNED is applied by guideLint; brands here
  { id: 'R7b', re: /\b(?:gillette|wahl|andis|oster|olaplex|redken|loreal|kerastase|opi|cnd|shellac|gelish|essie|dior|chanel|nike|apple|google|amazon|instagram|facebook|tiktok|whatsapp|website|e-?mail)\b/i },
  // Money amounts and specific durations as claims: a number word before a unit of time, and counted amounts
  { id: 'R6d', re: /\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|ninety|hundred|a dozen|dozens?|half an?)\s+(?:minutes?|mins?|hours?|days?|weeks?|months?|years?|dollars?|percent)\b|\b(?:hundreds|thousands|millions|percent\w*)\b/i },
];

const properNouns = (text: string): string[] => {
  const out: string[] = [];
  const words = text.split(/\s+/).filter(Boolean);
  words.forEach((wd, i) => {
    const bare = wd.replace(/^[^A-Za-z]+/, '');
    if (!/^[A-Z]/.test(bare)) return;
    if (i === 0 || bare === 'I' || /^I['’]/.test(bare)) return;
    if (/[.!?]["')\]]*$/.test(words[i - 1])) return;
    out.push(bare.replace(/[^A-Za-z'’-].*$/, ''));
  });
  return out;
};

/** The tool words a guide may use. `razors` is also the shave service word (R8): the tool is allowed, the SERVICE words (shave, hot towel) still need the `shave` group. */
const RAZOR = /\brazors?\b/gi;

/**
 * Every rule a V2 guide template breaks, as short messages (`R2: best`); empty = clean. `strict` adds the token rules R12 to R18 (strictProblems), as the renderer applies them.
 * `allow` = the service-word groups the topic may name (R8).
 */
export function guideV2CopyProblems(text: string, opts: { allow?: readonly VocabGroup[]; strict?: boolean } = {}): string[] {
  const out: string[] = [];
  const raw = String(text ?? '');
  if (opts.strict) out.push(...strictProblems(raw));
  for (const m of raw.matchAll(TOKEN_RE)) if (!isKnownToken(m[1], m[2])) out.push(`token: unknown {${m[1]}${m[2] ? `:${m[2]}` : ''}}`);
  const bare = raw.replace(TOKEN_ANY, ' tok ');
  if (/[{}]/.test(bare)) out.push('token: stray brace');
  if (!bare.trim()) out.push('empty');
  for (const { id, re } of RULES) { const m = re.exec(bare); if (m) out.push(`${id}: ${m[0].trim()}`); }
  const digit = /\d/.exec(bare);
  if (digit) out.push(`R6: digit "${digit[0]}"`);
  const odd = /[^\x00-\x7F’–—]/.exec(bare);
  if (odd) out.push(`R11: non-ASCII "${odd[0]}"`);
  for (const wd of properNouns(bare)) out.push(`R7: name "${wd}"`);
  const allow = new Set(opts.allow ?? []);
  const forVocab = bare.replace(RAZOR, ' tool ');
  for (const g of VOCAB_GROUPS) {
    if (allow.has(g)) continue;
    const m = VOCAB[g].exec(forVocab);
    if (m) out.push(`R8: names a service (${g}): ${m[0]}`);
  }
  return out;
}

/** The svcDeny groups a V2 guide still passes (characters, sentence structure, hidden letters, English, first person, other languages). Everything else is guideV2CopyProblems. */
const KEEP = new Set(['charset', 'structure', 'obfuscation', 'voice', 'spanish']);
export const GUIDE_V2_DENY_SKIP: readonly string[] = ['shape', 'digits', 'promise', 'health', 'credentials', 'superlative', 'time', 'outcome', 'business', 'people', 'names'];
export function guideV2DenyProblems(text: string, kind: DenyKind): string[] {
  return denyProblems(text, kind, { skip: GUIDE_V2_DENY_SKIP as never }).filter((p) => KEEP.has(p.slice(2, p.indexOf(':', 2))) && !p.startsWith('D:obfuscation: hidden'));  // the hidden-stem list is the OLD word list (minutes, ...): the V2 words are checked directly above; spread-out letters still fail
}
