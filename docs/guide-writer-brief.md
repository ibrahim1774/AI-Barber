# Guide writer brief (V2 library)

You write the text of Prime Barber's V2 guide pages. Each guide is a TypeScript file of **templates**: sentences with a few tokens that the renderer fills in from one barbershop's own data. Hundreds of shops will use your text, so every sentence must be **true for every shop that can reach it** and must pass an automatic lint with zero problems. This brief is everything you need. Do not read the rest of the repo.

* Your job: replace the stub `lib/render/guideLibraryV2/<id>.ts` for each topic in your batch (5 topics per batch, 39 topics in 8 batches below). Touch no other file.
* The finished model topic is `lib/render/guideLibraryV2/first-visit-in-place.ts`. Read it first and copy its structure, not its sentences.
* Check ONE topic with this command (repeat until it prints `OK: no problems.`):

```
npx tsx scripts/check-guide-topic.ts <topic-id>
```

  It prints every failing template with its place (`intro#2[1]` = block `intro`, wording 2, sentence 1), the exact offending word and the rule that banned it. It also renders your topic on 50 different shops and checks the output. Exit code 0 = clean. When all your topics are clean, run `npx vitest run tests/render/guideLibraryV2.test.ts` once and report the result.
* If a sentence will not pass after 3 honest tries, **rewrite the idea** with a different verb or noun. Do not try to trick the lint (spacing letters, odd spellings): the lint detects it and the page would be refused.

## 1. The exact TypeScript shape

```ts
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [/* exactly 6 headings, 2+ words, no final stop, at least one WITHOUT a token */],
  blurbs: [/* exactly 6 one-sentence hub lines, at least one without a token */],
  descriptions: [/* exactly 6 meta descriptions, at least one without a token; each at most 155 characters after tokens are filled (the check uses a 32-letter shop name and a 22-letter place) */],
  when: 'beard-service',      // only if the topic needs a service: 'fade-or-taper' | 'kids-cut' | 'shave' | 'beard-service' | 'areas'. Copy from the stub.
  allow: [],                  // service-word groups this topic may NAME in plain text: 'cut-beard'|'fade'|'taper'|'line-up'|'beard-trim'|'beard'|'shave'|'kids-cut'|'design'|'color'. Copy from the stub. Any other service word is rule R8.
  allowTools: ['trimmers'],   // tutorial topics only (section 5). Omit otherwise.
  svcGuides: ['beard-trim'],  // structuralGuide ids of the shop's services this topic links to: 'cut-beard'|'fade'|'taper'|'line-up'|'beard-trim'|'shave'|'kids-cut'|'design'|'color'|'haircut'. Omit if none.
  blocks: {
    intro:  { variants: [/* 6 wordings, each 3 to 5 sentences; printed as ONE paragraph */] },
    points: { h: 'Things to say', variants: [/* 6 wordings of 3-5 advice sentences; printed as a bullet LIST, one sentence each */] },
    steps:  { h: 'How it goes', variants: [/* 6 wordings of 3-5 steps; printed as a NUMBERED list, in order. Optional if `points` exists */] },
    local:  { h: 'Plan the trip', variants: [/* 6 wordings; EVERY wording needs at least one sentence with a shop-fact token */] },
    tip:    { h: 'Keep in mind', variants: [/* 6 wordings, one paragraph */] },
  },
  faq: [ { q: 'What should you bring?', variants: [/* 6 wordings of 3-5 sentences */] }, /* at least 2 questions, 3 is the model */ ],
};
export default def;
```

Rules of shape (the check enforces them): `intro`, `local` and `tip` are required; at least one of `points` / `steps`; every `h` is a heading of 2 or more words with no final stop; 6 wordings everywhere; each wording has 3 to 5 sentences; no two wordings identical; faq questions start with What/How/Which/Why/When/Can/Could/Should/Do/Does/Is/Are/May/Might and end with `?`, and never use "I" (use "you").

## 2. Tokens: the only `{...}` you may write

A sentence whose token has no value for a shop is **dropped** (never printed half-filled), and the next sentences still print. If every sentence of a wording drops, the next wording is tried. So never make one sentence the only carrier of an idea that matters, and keep tokens spread across wordings.

| Token | Resolves to | Notes |
|---|---|---|
| `{shop}` | the shop's name as typed ("Sharp Edge") | never glue to a word, never right after "the" |
| `{place}` | "City, ST", or a neighbourhood the owner chose | empty when the shop has no place: the sentence drops. The ONLY way to name a place. |
| `{industry}` | "Barbershop" | rarely useful |
| `{address}` | the street address as typed | a FACT token. A sentence with a direction word (directions, map, drive, parking, reach, route) must contain `{address}` (R16) |
| `{phone}` | the phone number | FACT token. The word "phone" and "call" are banned, so write "Use {phone} if ..." |
| `{openDays}` | a single digit 1 to 7 | FACT token. "days" is banned, so it is almost unusable: skip it |
| `{link:location}` `{link:hours}` `{link:contact}` `{link:services}` | a link whose text is the owner's menu label ("Hours", "Location"...) | FACT tokens. Write them as "the {link:hours} page" (always followed by the word "page"). **Never `{link:book}`** (rule R18 plus the banned word "link"): booking links are added by the page itself |
| `{svc:fade}` etc. | the owner's own title of their first service of that kind ("Skin Fade"), linked to its page when it has one | FACT token. ids: `cut-beard fade taper line-up beard-trim shave kids-cut design color haircut`. No article before it ("Read about {svc:fade}", not "the {svc:fade}"), never the subject of a verb, never in a sentence with it/they/them/one. If the shop has no such service the sentence drops |
| `{areas}` | the neighbourhoods the owner typed: "A", "A and B" or "A, B and C" | **only for `area-guide`**. FACT token. Empty (sentence drops) unless the owner typed areas |

Do NOT use `{service}`, `{price}`, `{duration}`, `{policy}`: they have no value in a guide, so those sentences would never print. Token rules (R12, R13, R15, R17): a token never touches a letter or digit (`{shop}'s` is wrong), two tokens never sit side by side, a `{svc:..}` sentence never contains "it, they, them, these, those, one, ones".

A guide is **indexable** (can appear in Google) only if the shop has a place AND at least one sentence of the `local` block with a FACT token printed. That is why every `local` wording needs a fact-token sentence, and why `local` sentences should use different tokens in different wordings (`{address}`, `{link:hours}`, `{link:location}`, `{link:contact}`, `{link:services}`, `{svc:..}`, `{phone}`). Put 1 or 2 sentences with fact tokens and 1 or 2 plain ones in each `local` wording, so the block still reads sensibly on a shop that lacks some data.

## 3. What every sentence must look like (the shape rule)

A sentence must open with one of these:

1. an **advice verb**: allow, arrive, ask, avoid, begin, bring, brush, check, choose, clarify, comb, compare, confirm, consider, decide, decide, describe, discover, discuss, dress, dry, explain, find, focus, get, give, go, keep, learn, let, list, look, make, mention, note, pack, photograph, pick, plan, point, prefer, prepare, read, remember, request, rinse, save, say, see, share, show, sit, speak, start, stay, take, talk, tell, think, try, understand, use, wash, wear, write
2. `if when before after during while once whether` (a clause)
3. `You can|may|might|could|should|need|want ...`
4. `A|An|The|This|These <up to 4 words> is|are|means|involves|include|includes|covers|consists of|describes ...` (a plain definition)
5. (questions only) What/How/Which/Why/When/Can/Could/Should/Do/Does/Is/Are/May/Might ... ?

Sentences are plain US English, 3 to 40 words, under 300 characters, end with a full stop (no `!`), start with a capital, and use only letters, digits, space and `. , ; : ! ? ' - { }`. No quotes, no brackets, no dashes other than a hyphen, no ALL CAPS words, no other capital letters inside a sentence except in tokens (names of places and people are refused).

Because the barber is a person, **never make "your barber", "the barber", "a stylist", "the shop" the subject of a verb** ("Your barber will ..." is refused). Tell the reader what to do instead ("Ask your barber to ...").

## 4. Banned words and groups (copied from the code; `*` = any letters)

Each rule says what happened if you hit it. Words are matched whole-word, any case. `check-guide-topic.ts` prints the rule id with the offending word.

**First person (voice):** we, we're, we've, we'll, we'd, our, ours, ourselves, us, i, i'm, i've, i'll, i'd, my, mine, myself, me.
**Digits and number words (digits):** any digit 0-9 (the only exception is none: do not write a digit), and zero, two, three, four, five, six, seven, eight, nine, ten, eleven, twelve, thirteen, fourteen, fifteen, sixteen, seventeen, eighteen, nineteen, twenty, thirty, forty, fifty, sixty, seventy, eighty, ninety, hundreds?, thousands?, millions?, dozens?, couple, percent*, half, quarter, double, triple, twice, +teen.
**Promises (promise):** will, won't, shall, going to, guarantee*, promis*, ensur*, assur*, certain*, definite*, sure, confiden*, satisf*, happy, unhappy, disappoint*, upset, complain*, policy, covered, delight*, pleased, thrilled, trust*, depend*, rely, reliab*, worr*, backed, warrant*, refund*, redo, peace of mind, no risk, money-back, "leave you", "leaves you", "walk out", "walk away", "come away", "go home", you'll, any contraction with 'll.
**Health and body (health):** health*, medic*, hair ?loss, bald*, thinning, scalps?, skin*, treat*, cure*, curing, heal*, prevent*, relie*, relief, therap*, dermat*, dandruff, itch*, flak*, headache*, migraine*, tension, stress*, anxi*, pain*, sore*, ache*, aching, hurt*, sting*, blood, pressure, cortisol, circulat*, sleep*, relax*, calm*, sooth*, eas(?:e|es|ed|ing), tea tree, sensitiv*, allerg*, infect*, hygien*, sanit*, steril*, disinfect*, clean*, spotless, germ*, bacteri*, virus*, safe*, safety, gentl*, harm*, damag*, repair*, restor*, nourish*, hydrat*, moistur*, vitamin*, collagen, detox*, toxin*, wrinkle*, acne, eczema, psoriasis, rash*, inflam*, irritat*, burn*, scar*, swell*, bleed*, wound*, grow*, regrow*, fuller, thicker, thicken*, stronger, strengthen*, follic*, muscle*, nerve*, joint*, wellness, well-being, wellbeing, holistic, natural*, organic, chemical*, ingredient*, hormone*, immune, immunity, disease*, illness*, condition*, symptom*, diagnos*, prescri*, doctor*, physician*, clinic*, surgeon*, surgery, mental, mood, depress*, insomnia, fatigue, tired, energi[sz]*, rejuvenat*.
**Credentials and experience (credentials):** licen[cs]*, certif*, insur*, bond(?:ed|ing)?, train(?:ed|ing|s|er|ers)?, experienc*, expert*, professional*, master*, award*, years?, yrs?, skill(?:s|ed|ful|fully)?, qualif*, accredit*, regist*, vetted, apprentic*, graduat*, degrees?, diploma*, board, association*, member*, specialist*, specializ*, specialis*, veteran*, seasoned, reput*, vaccinat*, pros?, craftsm*, artisan*, technician*, authentic*, official*, approved, authori[sz]*, permits?, compliant, compliance, regulat*, standards?, credential*, background, checked, decades?, generations?, established, since, longtime, knowledgeable, knowledge, know-how, expertise, talented, gifted, dedicated, passionate, committed, devoted, accredited, trained, educated, schooled, taught, mentor*, heritage, tradition*, legacy, family-owned, owned, founded.
**Superlatives and comparisons (superlative):** best, better, worse, worst, top, topmost, finest, perfect*, flawless*, ultimate*, premium, leading, unmatched, unrivall?ed, unbeat*, than, unlike, compar*, versus, vs, most, least, greatest, great, excellen*, outstanding, superb, amazing, fantastic, wonderful, awesome, incredible, luxur*, deluxe, high-?quality, quality, superior, supreme, ideal, optimal, popular*, favou?rite*, famous, renowned, unique, exceptional, stunning, beautiful*, gorgeous, elite, signature, legendary, iconic, trending, go-to, must-have, world-?class, second to none, one of a kind, number one, brilliant, magnificent, impressive, remarkable, extraordinary, marvel*, spectacular, exquisite, immaculate, pristine, polished, sleek, sharp*, crisp, precise*, precision, meticulous*, careful*, attentive, thorough*, masterful*, expertly, skilfully, nice*, lovely, bigger, biggest, smaller, smallest, longer, longest, shorter, shortest, faster, fastest, quicker, quickest, smoother, smoothest, softer, softest, closer, closest, cleaner, cleanest, easier, easiest, strongest, thickest, thinner, thinnest, higher, highest, lower, lowest, newer, newest, older, oldest, deeper, deepest, warmer, warmest, cooler, coolest, busier, busiest, simpler, simplest, safer, safest, healthier, healthiest, lighter, lightest, fresher, freshest, younger, youngest, brighter, brightest, tighter, tightest, richer, richest, cheaper, cheapest, nicer, finer, firmer, good, goodness, awful, bad, terrible, horrible, poor. Also every comparative ending in -er is likely refused (easier, shorter, longer, closer): write "short", "long", not "shorter".
**Time claims (time):** quick*, fast*, minutes?, mins?, hours?, hrs?, seconds?, secs?, days?, daily, weeks?, weekly, weekend*, months?, monthly, annual*, overnight, tonight, today, tomorrow, mornings?, evenings?, afternoons?, same-?day, instant*, immediate*, soon, rapid*, swift*, prompt*, speedy, brief*, short-?term, long-?term, lasts?, lasting, last-?minute, duration, takes, taking, took, how long, long time, schedule*, noon, midnight, a.?m, p.?m, am, pm, meanwhile, moments?, instantly, shortly, eventually, periodic*, regular*, frequent*, often, usually, typically, generally, normally, commonly, seasonal*, summer, winter, spring, autumn, holidays?, weekdays?. This bans "summer", "winter", "spring", "seasonal", "regular", "often", "usually", "takes", "today", "morning", "second", "minute", "day", "week".
**Outcomes and absolutes (outcome):** long-?lasting, results?, resulting, guarantee*, ensur*, promis*, always, never, ever, forever, permanent*, lifetime, all, every, everyone, everything, anyone, anything, nothing, nobody, everywhere, completely, totally, entirely, absolutely, fully, perfectly, truly, really, very, extremely, highly, incredibly, deeply, leaves?, leaving, feel(?:s|ing)?, felt, benefit*, improv*, enhanc*, boost*, refresh*, revitali*, glow*, radian*, shin(?:e|es|y), transform*, reduc*, eliminat*, remov(?:e|es|ed|ing|al), stop(?:s|ped|ping)?, fix*, correct*, rebuild*, lift*, tighten*, smooth*, soft*, silky, enjoy*, love*, adore*, pamper*, indulg*, reward*, worth*, value*, achiev*, attain*, deliver*, provid*, offer*, ensure, effective*, effect*, work(?:s|ed) wonders, do(?:es)? wonders, wonders, magic*, miracle*, proven, lasts?, last, noticeabl*, visible, visibly, upgrade*, younger, youthful, anti-?ag*, fresh*, restful. Also "looks great/good/better/fresh/sharp/neat...", "you'll / you will".
**The business (business):** appointment*, book*, reserv*, walk-?ins?, deposit*, cancel*, resched*, no-?shows?, parking, pric*, cost*, fees?, free, discount*, deals?, cheap*, afford*, budget*, pay*, tips?, tipping, dollars?, bucks?, cents?, usd, rates?, charg*, package*, membership*, loyalty, gift*, voucher*, coupon*, promo*, special*, here, shops?, salons?, studios?, stores?, business*, compan*, team*, staff*, owner*, location*, address*, hours, menu*, open*, clos(?:e|es|ed|ing), call*, text(?:s|ed|ing)?, phone*, email*, e-mail*, website*, online, app, apps, link*, instagram, facebook, tiktok, whatsapp, review*, rating*, rated, stars?, testimonial*, recommend*, referr*, customer*, clients?, guests?, visitors, patron*, people, folks, others, regulars?, fans?, crowd, community, neighbou?rs?, brand*, product*, pomade, cologne, laser, equipment, friendly, welcom*, cozy, comfortabl*, relaxed, atmosphere, ambience, ambiance, vibe*, environment, wifi, refreshments?, drinks?, coffee, tea, music, television, tv, service[sd]? (?:is|are) (?:offered|provided|available), lineup, queue, wait*, busy, crowded, discreet, private, privacy, confidential*, respect*, courteous, polite, caring, professional, honest, friendly.
**People or the shop as subject (people), verbatim pattern:**

```
const PEOPLE = new RegExp([
  "^(?:your|the|a|an|each|every|our|my|this|that)\\s+(?:\\w+\\s+)?(?:barbers?|stylists?|hairdressers?|technicians?|techs?|therapists?|estheticians?|aestheticians?|practitioners?|artists?|owners?|staff|team|shops?|salons?|studios?|businesses|business|professionals?)\\b",
  "\\b(?:barbers?|stylists?|hairdressers?|technicians?|nail techs?|therapists?|practitioners?)\\s+(?:is|are|has|have|had|holds|uses|follows|takes|works|knows|does|makes|keeps|stays|handles|carries|brings|ensures|checks|cleans|will|can|may|might|should|offers|provides|performs|adjusts|listens|guides|explains|asks|always|never|only|also|then|first|often|usually)\\b",
  "\\b(?:mr|mrs|ms|dr|sir|madam|miss|mister)\\b",
].join('|'), 'i');
```

**Places and brands (names):** street, st, avenue, ave, road, rd, boulevard, blvd, lane, drive, plaza, square, city, town, village, downtown, uptown, neighbou?rhood, borough, county, district, suburb, nearby, local*, area, region, corner, block, zip, postcode, state, country, north*, south*, east*, west*, central, beach, mall, airport, station, near, around the corner, brooklyn, manhattan, queens, bronx, harlem, london, paris, york, angeles, chicago, miami, houston, dallas, austin, texas, california, florida, ohio, toronto, vancouver, montreal, mexico, canada, england, scotland, wales, ireland, usa, uk, america*, british, canadian, mexican, europe*, asia*, africa*, atlanta, boston, seattle, denver, phoenix, vegas, gillette, wahl, andis, oster, olaplex, redken, loreal, kerastase, opi, cnd, shellac, gelish, essie, dior, chanel, nike, apple, google, amazon, clipper* (plus clipper*; see section 5). Any capitalised word that is not the first word of a sentence is refused.
**Other languages (spanish):** Spanish, French and German function words are refused ("para", "con", "mit"...). Write plain English only.

**Copy rules R1 to R16 (verbatim from `lib/render/copyRules.ts`)**, which apply to the template with tokens removed:

```ts
const R: { id: string; re: RegExp }[] = [
  // R1 voice
  { id: 'R1', re: /\b(?:we|our|ours|ourselves|us)\b/i },
  // R2 rank, superlatives, filler
  { id: 'R2', re: /#1|\b(?:best|number one|leading|premier|finest|awards?|award-winning|voted|renowned|famous|premium|luxury|luxurious|world-class|unmatched|unrivaled|unrivalled|expert|experts|expertise|masters?|top[\s-](?:rated|notch|tier|quality|class|barbers?|shops?)|highest|friendly|professional|professionals|skilled|talented|passionate|high-quality|quality|precision|artisan|crafted|craftsmanship|excellence|exceptional|amazing|incredible|state-of-the-art|second to none|trusted|reliable|recommended?|recommendations?|cleanest|freshest|smoothest|neatest|nicest|greatest|coolest|slickest|top\s+(?:barbers?|barbershops?|shops?|salons?|choice|pick|spot|stylists?|place|service)|the\s+top\s+(?:in|of)|love[ds]?|loving|(?:you(?:'ll| will)|you\s+can\s+expect\s+to)\s+(?:love|enjoy|leave|walk|get|see|look|feel))\b/i },
  // R3 tenure and credentials
  { id: 'R3', re: /\b(?:years?|since|established|est\.|decades?|generations?|family-owned|family owned|licensed|licenced|certified|trained|accredited|experienced|veterans?|seasoned)\b/i },
  // R4 practices and amenities
  { id: 'R4', re: /\b(?:walk-?ins?|appointments? only|appointment-only|parking|wheelchair|accessible|wi-?fi|drinks?|coffee|beer|complimentary|free|same-day|no wait|open late|sanitis(?:e|ed|ing)|sanitiz(?:e|ed|ing)|steril\w*|disinfect\w*|hygien\w*|no cost|no charge|on the house|open every day|every day of the week|24\/7|low prices?|cash|cards?|payments?|pay)\b/i },
  // R5 promises
  { id: 'R5', re: /\b(?:guarantee[ds]?|satisfaction|satisfied|perfect|perfectly|flawless|promise[sd]?)\b|100\s*%/i },
  // R6 figures (digits are checked separately)
  { id: 'R6', re: /\b(?:affordable|cheap|cheaper|competitive|deals?|discounts?|inexpensive|value for money)\b/i },
  // R7 places
  { id: 'R7', re: /\b(?:near|nearby|serving|serves|surrounding|minutes from|downtown|neighbou?rhood|in town|around the corner|local|locally|street|avenue|boulevard|county|city)\b/i },
  // R10 health claims
  { id: 'R10', re: /\b(?:cures?|cured|treat(?:s|ed|ment|ments)?|heal(?:s|ed|ing)?|dandruff|hair loss|regrow\w*|growth|thicker|prevent\w*|safe for|pores?|acne|eczema|psoriasis|health|healthy|healthier|stimulat\w*|circulation|grow(?:s|ing)?\s+(?:faster|longer|thicker|more|quicker)|help(?:s|ed|ing)?\s+(?:your\s+|the\s+)?(?:hair\s+)?grow)\b/i },
  // R16 no tattoo anywhere (Ibrahim, 2026-11-04)
  { id: 'R16', re: /\btattoo\w*/i },
  // R9 people and reviews
  { id: 'R9', re: /["“”]|\b(?:clients?|customers?|guests?|regulars?)\s+(?:say|said|love|loves|trust|choose|keep|return|come back|rave)\b|\b(?:testimonials?|reviews?|reviewed|rated|ratings?|stars?|thousands|hundreds|many clients|our clients|barber named)\b/i },
];
```

Plus: digits anywhere are refused (R6), any non-ASCII character except the typographic apostrophe is refused (R11), and a capitalised word in the middle of a sentence is refused (R7).

**Service words (R8).** A topic may only NAME a service in plain text if its group is in `allow`. The groups, verbatim:

```ts
fade: fad(e|es|ed|ing)     taper: taper(s|ed|ing)     line-up: line-up(s) | shape-up(s) | edge-up(s)
beard-trim: beard trim(s)  beard: beard(s)             shave: shav(e|es|ed|ing) | razor(s) | hot towel(s) | towel shave(s)
kids-cut: kid(s) | child(ren) | boy(s) | junior(s)     design: design(s) | pattern(s)
color: colo(u)r(s|ed|ing) | dye(s|d|ing) | highlight(s) | gray/grey | blond(e)   cut-beard: "cut and beard" | combo(s)
```

If a topic is about fades, `allow` must list `fade`; otherwise write around the word or use `{svc:fade}`.

**Products, other trades and tools (extra list).** These whole words are refused in every guide:

```
export const GUIDE_EXTRA_BANNED: RegExp = new RegExp('\\b(?:' + [
  'oils?', 'balms?', 'wax(?:es|ing|ed)?', 'sprays?', 'clays?', 'pomades?', 'gels?', 'creams?', 'lotions?', 'serums?', 'powders?', 'tonics?', 'colognes?', 'fragrances?',
  'shampoos?', 'conditioners?', 'soaps?', 'products?', 'brands?', 'kits?', 'sprays?', 'mousse', 'paste',
  'facials?', 'masks?', 'lash(?:es)?', 'brows?', 'eyebrows?', 'threading', 'manicures?', 'pedicures?', 'nails?', 'massages?', 'tattoos?', 'piercings?', 'spa',
  'dye[sd]?', 'dyeing', 'colou?r(?:s|ed|ing)?', 'bleach\\w*', 'perms?', 'relaxers?', 'extensions?', 'weaves?', 'wigs?', 'braids?', 'locs', 'dreadlocks?',
  'clippers?', 'trimmers?', 'razors?', 'blades?',
].join('|')
```

(That list is the regular expression `GUIDE_EXTRA_BANNED` in `lib/render/guideLint.ts`: oils, balms, wax, sprays, clays, pomades, gels, creams, lotions, serums, powders, tonics, colognes, fragrances, shampoos, conditioners, soaps, products, brands, kits, mousse, paste, facials, masks, lashes, brows, eyebrows, threading, manicures, pedicures, nails, massages, tattoos, piercings, spa, dye, dyeing, color, bleach, perms, relaxers, extensions, weaves, wigs, braids, locs, dreadlocks, clippers, trimmers, razors, blades.)

## 5. Which topics may use clippers, trimmers and razors

Owner decision (2026-11-29): the words **clippers, trimmers, razors** (and their singular) are allowed in **tutorial topics only**, listed per topic in `allowTools`. Everything else on the list stays banned there too ("blade", "oil", "wax", "guard" is fine).

| Topic | allowTools |
|---|---|
| `beard-trim-tutorial` | `['trimmers', 'clippers']` |
| `clipper-cut-tutorial` | `['clippers', 'trimmers']` |
| `line-up-tutorial` | `['trimmers', 'clippers', 'razors']` |
| every other topic | none (omit the field) |

A tool word in a topic that does not list it fails with rule `G` and `D:names`.

## 6. Honesty rules (the reason for all of the above)

The text is published on a real shop's site without anyone reading it. So:

* Say nothing about the shop that a token does not supply. No "our", "we", "I", no claim a shop is friendly, fast, open, cheap, expert, licensed, award-winning, family-owned, long-established, popular, or "the best".
* No landmarks, street names, neighbourhoods or cities except through `{place}` / `{areas}`. No prices, no price words, no numbers of minutes, days, weeks or years, no digits at all.
* No awards, ratings, reviews, quotes, testimonials, "clients say".
* No health, medical or hair-growth claims, and no body words (skin, scalp, clean, sweat, sensitive, irritation). Aftercare is advice about the CUT (shape, styling, when to ask for a change), never about the body.
* No product or brand advice and no product words. No promise of a result ("you will look...", "this leaves you...").
* Do not state what the shop does or has (its tools, its prices, its policies, its booking rules, its walk-in rule). Tell the reader what to ask, say, bring, check or decide.
* Stay generic about the barber: "your barber" is fine as an object ("Ask your barber ..."), never as the actor.

## 7. Tone

Write for a customer who is about to sit in a chair or pick a cut. Be **useful and concrete**: tutorials give steps in order, aftercare tells what to do and what to ask for next time, style pages describe what a style is and what to say, first-visit pages tell the reader what to bring, say and check. Short, plain, friendly-neutral sentences. Second person ("you"), imperative verbs. No hype, no filler ("It is important to note..."), no jokes, no sales. A reader should finish with something to do or say.

## 8. Making the six wordings genuinely different

The six wordings of a block are alternatives of ONE job. Two sites with the same topic should read as different pages, so a wording is **not a synonym swap**. For each wording change at least three of these:

1. **The lead idea.** Open with a different angle (the cut, the photo, the nerves, the plan, the question to ask, the thing to avoid).
2. **The order** of the ideas.
3. **The sentence shapes.** Mix imperatives, `If/When/Before/After` clauses, `A ... is ...` definitions and `You can ...` forms differently in each wording.
4. **The detail.** Use different concrete details in each wording (sides vs neckline vs upper hair; photo vs words vs mirror), not the same detail reworded.
5. **The length** (3, 4 or 5 sentences).
6. **The tokens.** Use `{shop}`, `{place}`, `{link:..}` and `{svc:..}` in different positions, and in some wordings not at all.

Bad: "Ask your barber to explain a term." / "Request that your barber explain a term." Good: wording A is a checklist of things to say; wording B is a mini-story of the visit in order; wording C starts with a definition, then two conditions ("If ... , ask ..."). The six `titles`, `blurbs` and `descriptions` must also differ in focus, not just wording. Never repeat a sentence across wordings of the same block, and avoid repeating a sentence across blocks.

How the renderer uses your text, so you can aim well: a site is given one of the six wordings per block by a hash of its seed (the owner can pick another); the blocks print in the order intro, then `points` and `steps` (in one of two orders), then `local`, then the "On this site" links the page adds itself, then `tip`, then `faq`. Titles and descriptions: the first of the six that resolves is used, starting from the site's pick.

## 9. The topics, in 8 batches

Each topic is a file `lib/render/guideLibraryV2/<id>.ts`. For topics that already exist in V1 the stub shows the old title, `when` and `allow`: keep the same job, but write new words (V1 text is frozen and is not reused). `when`/`svcGuides`/`allowTools` hints below are what the topic needs; copy `when` and `allow` from the stub where one is shown. Every topic needs all of: 6 titles, 6 blurbs, 6 descriptions, `intro`, `local`, `tip`, at least one of `points`/`steps`, and 2 to 3 faq questions. A tutorial topic should make `steps` the strongest block.

### Batch 1: Asking and first visits

* `ask-for-the-cut`: How to ask for the cut you want: describing sides, back, length, finish; photos.
* `haircut-tutorial-asking`: A step-by-step TUTORIAL for asking for a haircut: prepare, describe, confirm, check, adjust. Numbered `steps` are the heart of this one. (tutorial (no tool words))
* `prepare-your-visit`: What to do before a visit so it goes smoothly (the cut, the photo, the plan for the trip). (V1 id; skipped when the site has a real First visit page)
* `new-barber`: Trying a new barber: what to say, what to ask, how to judge the first cut fairly.
* `kids-first-visit-in-place`: A child's first haircut visit: preparing the child, what to say, how to keep it calm. (when=kids-cut, allow=[kids-cut], svcGuides=[kids-cut])

### Batch 2: Words, length and timing

* `barber-words`: A plain-English glossary of barber terms (taper, line-up, blend, guard...), each defined in one sentence. (allow the groups the glossary names (copy from the stub))
* `choosing-a-length`: How to choose a length: sides, back, upper hair, and how length changes the shape.
* `gap-between-haircuts`: How to decide when it is time for the next cut, by style and hair type. No numbers of weeks or days: describe what to look for in the mirror.
* `between-visits`: How to keep a cut looking tidy between visits (at-home habits, what not to attempt).
* `after-a-long-break`: Coming back after a long break: what to say, what to expect, how to start fresh.

### Batch 3: Fades, lines and aftercare

* `fade-and-taper`: The difference between a fade and a taper, and how to ask for each. (when=fade-or-taper, allow=[fade, taper], svcGuides=[fade, taper])
* `fade-aftercare`: What to do after a fade to keep its shape between visits. (when=fade-or-taper, allow=[fade, taper], svcGuides=[fade, taper])
* `line-up-upkeep`: Keeping a line-up (edge-up, shape-up) tidy between visits. (allow=[line-up], svcGuides=[line-up])
* `line-up-tutorial`: A step-by-step TUTORIAL for a line-up: the hairline, temples and neckline, in order. (tutorial: allowTools=[trimmers, clippers, razors], allow=[line-up], svcGuides=[line-up])
* `cut-aftercare`: General aftercare for any haircut: washing day, styling, sleeping, small habits. Mind the HEALTH list (no skin, scalp, clean, grow).

### Batch 4: Beard and shave

* `beard-care-basics`: The basics of keeping a beard tidy: shape, length, brushing, trimming rhythm. (when=beard-service, allow=[beard, beard-trim], svcGuides=[beard-trim, cut-beard]; skipped when a real Beard care page exists)
* `beard-trim-prep`: Getting ready for a beard trim: grow-out advice is banned (no "grow"), so frame it as what to decide and what to say. (when=beard-service, allow=[beard, beard-trim])
* `beard-trim-tutorial`: A step-by-step TUTORIAL for trimming a beard at home: guide, direction, edges, check. (tutorial: allowTools=[trimmers, clippers], when=beard-service, allow=[beard, beard-trim], svcGuides=[beard-trim, cut-beard])
* `shave-guide`: What a shave involves and how to prepare for one. (when=shave, allow=[shave], svcGuides=[shave])
* `shave-aftercare`: What to do after a shave. Mind the HEALTH list: no skin, soothe, relief, irritation, sensitive. (when=shave, allow=[shave], svcGuides=[shave])

### Batch 5: Hair types and shapes

* `hair-types`: Straight, wavy, curly and coily hair: what each means for a cut.
* `face-shape`: Face shapes (oval, round, square, heart...) and what that means when choosing a cut. Advice only, never a promise of how it will look.
* `wavy-and-curly`: Cutting and caring for wavy and curly hair: what to ask for, what to avoid.
* `long-hair-shape`: Keeping longer hair in shape: trims, layers, what to say.
* `styles-for-thick-hair`: Cuts and requests that suit thick hair (weight, shape, length).

### Batch 6: Styles and styling

* `hairstyle-ideas`: A tour of classic styles (crew cut, buzz cut, side part, pompadour, quiff, slick back, undercut, textured crop, mohawk, mullet, comb over, caesar), each defined in one sentence. Keep the style names exactly as the V1 stub lists. (V1 has special style-linking logic; keep one sentence per style in `points`)
* `styles-by-hair-type`: Which kinds of cut suit straight, wavy, curly and coily hair.
* `styling-basics`: Styling at home: drying, combing, how much to do. No product names (the product words are banned).
* `hair-care-basics`: Basic hair care habits between visits. Mind the HEALTH list. (skipped when a real Hair care page exists)
* `clipper-cut-tutorial`: A step-by-step TUTORIAL for a simple clipper cut: guard, direction, blending, check. (tutorial: allowTools=[clippers, trimmers])

### Batch 7: Occasions, weather and routine

* `event-haircut`: Planning a haircut for a big event: when to book is banned (no "book"), so frame it as what to decide and what to say.
* `styles-for-events`: Cuts and finishes that suit formal events and photos.
* `warm-weather-cuts`: Cuts that suit hot weather. "summer", "winter", "spring", "seasonal" are BANNED words: say "warm weather".
* `cold-weather-cuts`: Cuts that suit cold weather. Same note: say "cold weather", not "winter".
* `active-routine`: A cut that suits an active routine (sport, work, helmets, caps).

### Batch 8: Kids, shop and place

* `child-first-haircut`: A first haircut for a child: preparing, what to say, what to expect. (when=kids-cut, allow=[kids-cut], svcGuides=[kids-cut])
* `kids-haircut-aftercare`: Looking after a child's haircut afterwards. (when=kids-cut, allow=[kids-cut], svcGuides=[kids-cut])
* `barber-matters`: Why the choice of barber matters and how to pick one: what to look for on a shop page. No claims about any real shop.
* `area-guide`: ONE page for the neighbourhoods the owner typed. The only guide that may use {areas} (the typed names, "A, B and C"). It exists only when the owner typed areas. (when=areas; uses {areas})

`first-visit-in-place` is done and is the model. When your batch is clean, report for each topic: the check command output last line, and anything you could not say because of the lint (so the owner can decide).
