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
| `{phone}` | the phone number | FACT token ("Use {phone} if you have a question") |
| `{openDays}` | a single digit 1 to 7 | FACT token (a digit 1 to 7; "open {openDays} days a week" would be a claim about the shop, so avoid it) |
| `{link:location}` `{link:hours}` `{link:contact}` `{link:services}` | a link whose text is the owner's menu label ("Hours", "Location"...) | FACT tokens. Write them as "the {link:hours} page" (always followed by the word "page"). `{link:book}` is allowed only as "the `{link:book}` link" (rule R18); the page also adds its own booking, location and hours links, so you rarely need it |
| `{svc:fade}` etc. | the owner's own title of their first service of that kind ("Skin Fade"), linked to its page when it has one | FACT token. ids: `cut-beard fade taper line-up beard-trim shave kids-cut design color haircut`. No article before it ("Read about {svc:fade}", not "the {svc:fade}"), never the subject of a verb, never in a sentence with it/they/them/one. If the shop has no such service the sentence drops |
| `{areas}` | the neighbourhoods the owner typed: "A", "A and B" or "A, B and C" | **only for `area-guide`**. FACT token. Empty (sentence drops) unless the owner typed areas |

Do NOT use `{service}`, `{price}`, `{duration}`, `{policy}`: they have no value in a guide, so those sentences would never print. Token rules (R12, R13, R15, R17): a token never touches a letter or digit (`{shop}'s` is wrong), two tokens never sit side by side, a `{svc:..}` sentence never contains "it, they, them, these, those, one, ones".

Every `local` wording needs a sentence with a fact token (an address, a phone, a page link, a service), and `local` sentences should use different tokens in different wordings (`{address}`, `{link:hours}`, `{link:location}`, `{link:contact}`, `{link:services}`, `{svc:..}`, `{phone}`). Put 1 or 2 sentences with fact tokens and 1 or 2 plain ones in each `local` wording, so the block still reads sensibly on a shop that lacks some data.

## 3. What a sentence may look like (loosened 2026-11-30)

Write the way a friendly barber talks to a customer. A sentence may open with **any word**: a verb, "A", "The", "Most people", "If you", "Your barber", "It", a token. There is no approved-shape rule any more. The only structure rules left: 3 to 40 words, under 300 characters, starts with a capital, ends with a full stop (questions end with `?`), no `!`, no ALL CAPS words, no doubled punctuation, only letters, digits, space and `. , ; : ! ? ' - { }`. No quotes or brackets.

Good, natural sentences that pass today:

* `Most people notice the sides first, so say how short you want them.`
* `Say how long it has been since your last cut, and what you liked or did not like.`
* `A number two guard on the sides leaves a little length, and you can always go shorter.`
* `If you feel nervous, that is normal, and a calm chat before the first cut helps.`
* `Your barber will usually check the neckline and the sides in the mirror before finishing.`
* `Hair grows out unevenly, so the shape you liked on day one softens as it grows.`
* `Book ahead if you can, and plan the next visit before you go.`
* `Use clippers with a guard for an even length, then switch to trimmers for the edges.`
* `Run a comb through the top first, so you can see where the length sits.`

Say what a barber **typically** does ("a barber often checks...") but never what THIS shop does ("our barbers always..."), unless a token supplies the fact.

## 4. What is still blocked (and what is now fine)

The lint for guides is `lib/render/guideV2Rules.ts` plus the structure checks above. The old word lists no longer apply to guides. **Still blocked** (the checker prints the rule id with the exact word):

| Rule | Blocked | Examples that fail |
|---|---|---|
| R1 | first person | we, our, us, I, my, me |
| R2 | awards, rankings, claims of skill or rank | best, finest, greatest, leading, premier, #1, number one, ultimate, world-class, top-rated, award(s), famous, luxury, perfect, flawless, amazing, expert, professional, skilled, friendly, quality, precision, trusted, reliable, recommended, welcoming, cozy, atmosphere, vibe |
| R3 | tenure and credentials | established, decades, generations, family-owned, licensed, certified, trained, accredited, experienced, experience, veteran, seasoned, "many years", "for years" |
| R4 | claims about THIS shop that no token supplies | walk-ins, parking, wheelchair, wi-fi, free (but "feel free" is fine), same-day, no wait, wait times, open late, "is open", "opens at", "closes at", opening hours, cash, cards, payments, drinks, coffee |
| R5 | promises and guarantees | guarantee, promise, ensure, assure, definitely, satisfaction, refund, money-back, peace of mind, "you'll love", "you will enjoy" |
| R6 | money and figures | price, cost, fee, charge, money, dollars, cheap, deal, discount, rate, tipping, any digit 0-9, a number word before a unit of time or money ("two weeks", "five dollars"), hundreds, thousands, percent |
| R7 | places that are not `{place}` / `{areas}` | near, nearby, local, locally, neighbourhood, downtown, street, avenue, city, town, county, "in the area", any city, state or landmark name, "the station" |
| R8 | a service word the topic did not list in `allow` | fade, taper, line-up, beard, beard trim, shave, hot towel, kids, children, boys, design, colour, dye (see `allow`) |
| R9 | people, reviews, quotes | quotation marks, review, rated, stars, testimonial, "clients say" |
| R10 | health, body, growth and product-result claims | skin, scalp, health, medical, hair loss, bald, thinning, cure, heal, prevent, treatment(s), therapy, dandruff, itch, pain, sore, sensitive, safe, safety, clean, hygiene, sanitise, germ, damage, harm, repair, nourish, moisture, vitamin, growth, regrow, "grows faster/thicker", thicken, strengthen, follicle, stress, anxiety, organic, chemical, ingredient, miracle, magic, wonders, "looks great", "leaves you", "you'll look", long-lasting, permanent, forever |
| R16 | tattoo; directions words (directions, map, drive, parking, reach, route) without `{address}` in the same sentence | |
| G | products, other trades, brands | oil, balm, wax, spray, clay, pomade, gel, cream, lotion, serum, powder, tonic, cologne, shampoo, conditioner, soap, product, brand, kit, mousse, paste, facial, mask, lash, brow, threading, manicure, nails, massage, piercing, dye, colour, bleach, perm, relaxer, extensions, weave, wig, braid, locs, plus brand names (Wahl, Andis, Oster...) and instagram, facebook, website, email |
| tokens | R12 no article before `{svc:..}`; R13 tokens never touch a letter or each other; R15/R17 no `it/they/them/one` in a sentence with a service token; R18 `{link:book}` must be followed by the word `link` ("Use the `{link:book}` link ...") |

**Tightened 2026-11-30 after an independent review (these now fail):**

* `{shop}` only in a navigation phrase: "the trip to {shop}", "a visit to {shop}", "the way (back) to {shop}", "Look for {shop} at {address}", "Visit/Visiting {shop}". Never "at {shop}", "from {shop}", "for {shop} customers", "what {shop} offers", "your barber at {shop}", "walk out of {shop}". Titles, blurbs and descriptions too.
* Counted durations in any spelling: "a day", "a week", "every day", "each day", "daily", "weekly", "overnight", "an hour", "a week or two", "next day". Use "every few weeks", "between visits", "as it grows out".
* Cutting at home: a clipper, trimmer, razor or scissors sentence may not contain "at home", "yourself" or "DIY". Tool topics explain what a barber does and what to ask for; they never suggest skipping the barber.
* More body and shop-claim words: sweat, cooler, warmer, healthy, oily, greasy, redness, bumps, breakouts, split ends, ingrown, "dry out", "most shops", "most customers", crowded, quiet, "walk ins".
* A service link is written "the {svc:fade} page" (the article is allowed only before "page" or "service"); never "Read about {svc:haircut} on its own page". Menu labels print in normal case ("the Services page").
* No claims stated as fact about barbers or shops that nobody can check ("a barber reads your hair type in a few seconds"); hedged advice ("a barber will usually ask") is fine.

**Now allowed** in guides (they were banned before): top, most, least, better, worse, shorter, longer, than, every, all, always, never, leave, listen, add, follow, calm, nervous, relaxed, comfortable, treat (the verb: "treat it as a chat"; "treatment" is still blocked), praise, great, good, nice, sharp, neat, fresh, call, phone, text, book, booking, appointment ("book ahead if you can"), since ("how long since your last cut"), last, next, usually, often, regularly, "every few weeks", "a few minutes", "how long", "grows out", "as it grows" (but not growth claims), "one" and the spelled-out numbers when they are not a duration or money ("a number two guard", "two things to say"), sentences that open with any verb or a normal subject, and a barber as the subject of a verb ("a barber often checks the neckline", "your barber will ask..."). Season words are allowed too (summer, winter), but keep the advice general.

**Also allowed (later pass).** "clean" for a look ("a clean neckline", "a clean line", "a clean finish"; "clean" as a claim about tools or the shop, and hygiene, stay blocked); "thinning shears"; **fade, taper, line-up, shape-up, edge-up and hot towel as everyday barber vocabulary in ANY topic** (a guide may explain what they are; the topic's `allow` is only needed when the sentence names `{shop}`, so never say that `{shop}` does a fade; the shop's real services come only from `{svc:..}`); "pay attention"; the singular "direction" (comb, dry or trim direction; "directions" still needs `{address}`); "near" and "nearby" in a body sense ("near the ears"); "scarf"; "free" only in "feel free" and "frizz-free"; "works best with/for" (but "best barber" and "the best" stay blocked); "number one guard", "number two guard", "a number one or two guard"; and a question in the middle of a paragraph (a sentence ending in `?`).

**Tools.** The tool names clippers, trimmers, razors, comb and guard are allowed in **every** guide (the per-topic `allowTools` list is no longer needed; leave it out). Blade is allowed as a tool name. Products stay banned.

## 5. Honesty rules (the reason for the blocked list)

The text is published on a real shop's site without anyone reading it, so it must be true for every shop that can reach it:

* Say nothing about THIS shop that a token does not supply: no walk-in policy, parking, hours, prices, wait times, tools it owns, skills, awards, "family owned", "best". No we / our / I.
* No landmarks, neighbourhoods or cities except through `{place}` / `{areas}`. No prices, no digits, no counted durations ("two weeks").
* No health, medical or hair-growth claims, no body words (skin, scalp), no "clean". Aftercare is advice about the CUT (shape, styling, when to ask for a change), never about the body.
* No product advice, no promise of a result ("you'll look...", "this leaves you...").
* A barber may be described in general terms ("a barber often checks the neckline"), never promised ("your barber will make it perfect").

## 6. Tone


Write for a customer who is about to sit in a chair or pick a cut. Be **useful and concrete**: tutorials give steps in order, aftercare tells what to do and what to ask for next time, style pages describe what a style is and what to say, first-visit pages tell the reader what to bring, say and check. Short, plain sentences in a natural spoken voice: conversational, with everyday words ("on top", "the sides", "how long since your last cut", "as it grows out"). Do not invent clumsy workarounds for a word that used to be banned ("upper hair", "the parts of a clear request"): write the normal sentence. Before you finish, read each wording aloud: if a barber would not say it across the chair, rewrite it. Second person ("you"), imperative verbs. No hype, no filler ("It is important to note..."), no jokes, no sales. A reader should finish with something to do or say.

## 7. Making the six wordings genuinely different

The six wordings of a block are alternatives of ONE job. Two sites with the same topic should read as different pages, so a wording is **not a synonym swap**. For each wording change at least three of these:

1. **The lead idea.** Open with a different angle (the cut, the photo, the nerves, the plan, the question to ask, the thing to avoid).
2. **The order** of the ideas.
3. **The sentence shapes.** Mix imperatives, `If/When/Before/After` clauses, `A ... is ...` definitions and `You can ...` forms differently in each wording.
4. **The detail.** Use different concrete details in each wording (sides vs neckline vs upper hair; photo vs words vs mirror), not the same detail reworded.
5. **The length** (3, 4 or 5 sentences).
6. **The tokens.** Use `{shop}`, `{place}`, `{link:..}` and `{svc:..}` in different positions, and in some wordings not at all.

Bad: "Ask your barber to explain a term." / "Request that your barber explain a term." Good: wording A is a checklist of things to say; wording B is a mini-story of the visit in order; wording C starts with a definition, then two conditions ("If ... , ask ..."). The six `titles`, `blurbs` and `descriptions` must also differ in focus, not just wording. Never repeat a sentence across wordings of the same block, and avoid repeating a sentence across blocks.

**Whole wordings, no sentence swapping (owner decision 2026-11-30, final).** For intro, steps, local, tip and every FAQ answer a site prints ONE whole written wording, chosen by its seed, in its written order. So each wording must be a coherent paragraph (or ordered list) on its own, and variety between sites comes from having MANY whole wordings: 16 to 20 for intro, steps, local and tip, 12 to 20 answers for each of at least 5 FAQ questions (a page shows 3 of them). `points` keeps its 6 wordings (for owner picks) and adds a `pool` of at least 12 STANDALONE items, of which a site draws 3 to 5 in a random order: an item must make sense with nothing around it (no it, they, this, that, one, both, then, also, the same, "the photo", "the note"). Steps are in strict time order. A sentence with a token that has no value (or that repeats an idea the page already spent: location, hours, contact, services page) is dropped, and a sentence that leans on a dropped one is dropped too. Page tokens and the shop name belong only in `local`, with at most one location idea per wording. Section headings and the FAQ questions shown also vary per site. Whether a guide is indexable is decided per site, not by its text: the owner's edited guides plus at most 3 seeded guides whose topic matches one of the shop's real services (`svcGuides` / `when`); an address, phone, shop name, place or link never makes a guide indexable.

How the renderer uses your text, so you can aim well: a site is given one of the six wordings per block by a hash of its seed (the owner can pick another); the blocks print in the order intro, then `points` and `steps` (in one of two orders), then `local`, then the "On this site" links the page adds itself, then `tip`, then `faq`. Titles and descriptions: the first of the six that resolves is used, starting from the site's pick.

## 8. The topics, in 8 batches

Each topic is a file `lib/render/guideLibraryV2/<id>.ts`. For topics that already exist in V1 the stub shows the old title, `when` and `allow`: keep the same job, but write new words (V1 text is frozen and is not reused). `when`/`svcGuides` hints below are what the topic needs; copy `when` and `allow` from the stub where one is shown. Every topic needs all of: 6 titles, 6 blurbs, 6 descriptions, `intro`, `local`, `tip`, at least one of `points`/`steps`, and 2 to 3 faq questions. A tutorial topic should make `steps` the strongest block.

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
* `line-up-tutorial`: What a line-up involves and what to ask your barber: the hairline, temples and neckline, in order. Never instructions for doing it yourself. (tutorial: allow=[line-up], svcGuides=[line-up])
* `cut-aftercare`: General aftercare for any haircut: washing day, styling, sleeping, small habits. Mind the HEALTH list (no skin, scalp, clean, grow).

### Batch 4: Beard and shave

* `beard-care-basics`: The basics of keeping a beard tidy: shape, length, brushing, trimming rhythm. (when=beard-service, allow=[beard, beard-trim], svcGuides=[beard-trim, cut-beard]; skipped when a real Beard care page exists)
* `beard-trim-prep`: Getting ready for a beard trim: grow-out advice is banned (no "grow"), so frame it as what to decide and what to say. (when=beard-service, allow=[beard, beard-trim])
* `beard-trim-tutorial`: What a beard trim involves and what to ask your barber: the guide length, the direction, the edges, how to check the result. Never instructions for trimming yourself. (tutorial: when=beard-service, allow=[beard, beard-trim], svcGuides=[beard-trim, cut-beard])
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
* `clipper-cut-tutorial`: What a clipper cut involves and what to ask your barber: guard numbers, direction, blending, how to check the result. Never instructions for cutting yourself. (tutorial)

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



**Owner rule (2026-11-30):** guides never give DIY cutting or trimming instructions and never suggest skipping the barber. A tool (clippers, trimmers, razor, guard) is described only as what a barber does or what to ask for. Styling and care advice (comb, dry, brush, products excluded) is fine. Indexing: only guides the owner edited, plus at most 3 seeded guides whose topic matches one of the shop's real services, are indexable; address, phone, shop name, place and links never make a guide unique.

## Round 5 rules (2026-12-01)

- Every wording, pool item and FAQ answer is self-contained: "the photo", "your note", "the list", "the plan", "the occasion" are only used after the same wording (or the question) has named the thing ("a photo of a cut you like", then "the photo"). The check prints `refers to "the photo" before anything named it`.
- The first sentence of an FAQ answer answers the question itself (yes / no / usually / the timing / the actual advice), never a connector ("Then", "So", "Say so").
- `{shop}` only in a plain navigation sentence inside `local`, never in a title, blurb or description. The renderer drops that sentence on a site with no address and no Location page. `{place}` only inside such a sentence (and in titles, blurbs and descriptions), never in advice ("Tell your barber in {place} ...").
- Banned in any phrasing: "the barbers here", "thrown in / included with the cut", ordinal durations ("until the third week", "in the first days"), trend claims ("this season", "everywhere", "trending"), "many / most / plenty of people", and the reader using clippers or trimmers ("Tidy the neckline with a small pair of trimmers"). The clause before a navigation sentence uses plain time and condition words only.
- A drawn list of points always gets a generic heading. The area guide intro names `{areas}` in every wording.
- Indexing: a topic is indexable only with a service of its own kind (beard topics: a beard service, never just a shave; long hair: a long-hair or scissor service; kids: a kids service; shave topics: a shave service).
