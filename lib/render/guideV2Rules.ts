// The rules a V2 GUIDE template passes (plan 2026-11-29; loosened by the owner 2026-11-30 so the prose reads like a friendly barber talking).
// They apply to the V2 guide library ONLY: guideLint.guideV2SentenceProblems at test time and guides.resolveSentence (called with a tools list) at render time. Every other
// text keeps copyRules.copyProblems and svcDeny exactly as they were (service pages, the V1 guide library, model service text, owner text).
//
// STILL BLOCKED in a guide: prices and money; awards, rankings and superlatives of the best / #1 / leading kind; health, medical, hair-growth and product-result claims
// (skin, scalp, growth, safe, clean, damage, cure ...); invented local facts (a landmark, a neighbourhood, a place that is not {place} / {areas}); claims about THIS
// shop that no token supplies (walk-ins, parking, opening hours, prices, wait times, amenities); we / our / us / I; digits; promises and guarantees; products and other trades.
// ALLOWED (everyday advice; later pass 2026-11-30: "clean" for a look (a clean neckline), thinning shears, fade / taper / line-up / hot towel as vocabulary in any topic (unless the
// sentence names {shop}), "pay attention", the singular "direction", "near the ears", scarf, "feel free" / "frizz-free", "works best with", "number two guard", a question mid-paragraph): top, most, least, better, shorter, than, every, all, leave, listen, add, follow, calm, nervous, relaxed, treat, praise; general time phrasing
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
  { id: 'R2', re: /#1|\b(?:best|finest|greatest|number one|leading|premier|ultimate|top[\s-](?:rated|notch|tier|quality|class|barbers?|shops?|choice|pick|spot)|world-?class|unmatched|unrivall?ed|second to none|awards?|award-winning|voted|renowned|famous|legendary|iconic|elite|premium|luxury|luxurious|perfect|perfectly|flawless|amazing|incredible|outstanding|superb|fantastic|wonderful|awesome|exceptional|excellence|expert|experts|expertise|professional|professionals|skilled|talented|passionate|high-?quality|quality|precision|artisan|craftsmanship|crafted|state-of-the-art|trusted|reliable|recommended?|recommendations?|friendly|welcom\w*|cozy|atmosphere|ambien\w*|vibes?|go-to|popular|everyone wants|look of the year|(?:years|year) off|worth it|quick and easy|walk(?:s|ed)? out with|right by|where every barber|impress\w*|where (?:the|our|your) barbers?)\b/i },
  { id: 'R2s', re: /\b(?:the|a|an)\s+(?:sharpest|cleanest|smoothest|freshest|neatest|nicest|coolest|slickest|tightest|smartest)\s+\w+/i },
  // R3 tenure and credentials
  { id: 'R3', re: /\b(?:established|est\.|decades?|generations?|family[\s-]owned|licen[cs]\w*|certif\w*|accredit\w*|qualif\w*|insured|bonded|veterans?|seasoned|experienc\w*|trained|reput\w*|specialist\w*|master barbers?|(?:many|several|over|for) years)\b/i },
  // R4 this shop's practices and amenities (a claim no token supplies)
  { id: 'R4', re: /\b(?:walk[\s-]?ins?|appointments? only|appointment-only|parking|wheelchair|accessible|wi-?fi|complimentary|(?<!feel |-)free|same-day|no wait|wait(?:ing)? times?|open late|open early|open every day|every day of the week|24\/7|cash|cards?|payments?|pay(?!(?:s|ing)? attention)|refreshments?|coffee|beer|drinks?|crowded|packed|quiet|booster|high ?chairs?|fit you in|squeeze you in|same[\s-]afternoon|takes? no time|in no time)\b|\b(?:most|many|all|some|plenty of)\s+(?:barbershops|barber shops|shops|barbers)\b|\b(?:is|are|stays?|remains?)\s+open\b|\bopens?\s+(?:at|on|late|early)\b|\bcloses?\s+(?:at|early|on)\b|\b(?:opening|business)\s+hours\b/i },
  // R5 promises and guarantees
  { id: 'R5', re: /\b(?:guarantee[ds]?|guaranteeing|satisfaction|satisfied|promise[sd]?|promising|ensur\w*|assur\w*|definitely|delight\w*|thrilled|refund\w*|money-?back|peace of mind|no risk|risk-?free|rest assured|you'?ll love|you will love|you'?ll enjoy|you will enjoy)\b|100\s*%/i },
  // R6 money
  { id: 'R6', re: /\b(?:affordable|cheap\w*|competitive|deals?|discounts?|inexpensive|value for money|prices?|pricing|priced|costs?|costing|fees?|charges?|charged|money|dollars?|bucks?|cents?|usd|rates?|gratuity|tipping|paid|paying|expensive|budget)\b|[$£€]/i },
  // R7 places that are not {place} / {areas}
  { id: 'R7', re: /\b(?:stations?|train station|the train|by train|from the train|subway|metro|bus stops?|around the block|down the street|up the street|across the street|walking distance|short walk|minutes away|near(?!\s+(?:the\s+)?(?:ears?|neckline|temples?|hairline|crown|sides?|back|top|edges?|eyes?|part|parting|nape|face|forehead|collar|tips?|ends?|roots?))|nearby(?!\s+(?:hair|strands?))|serving|serves|surrounding|downtown|uptown|neighbou?rhoods?|borough|county|district|suburb|in town|around the corner|street|avenue|boulevard|plaza|city|town|village|locally|local|zip|postcode|beach|mall|airport|brooklyn|manhattan|queens|bronx|harlem|london|paris|chicago|miami|houston|dallas|austin|atlanta|boston|seattle|denver|phoenix|vegas|toronto|vancouver|montreal|texas|california|florida|ohio|mexico|canada|england|scotland|wales|ireland|usa|uk)\b|\b(?:in|around|near|across)\s+(?:the|this|our|your)\s+area\b/i },
  // R9 people and reviews
  { id: 'R9', re: /["“”]|\b(?:the|a|an)\s+(?:sharpest|cleanest|smoothest|freshest|neatest|nicest|coolest|slickest|tightest|smartest)\s+\w+|\b(?:clients?|customers?|guests?|regulars?)\s+(?:say|said|love|loves|trust|choose|keep|return|come back|rave)\b|\b(?:most|many|all|every|some|plenty of)\s+(?:customers|clients|guests|regulars)\b|\b(?:testimonials?|reviews?|reviewed|rated|ratings?|stars?|thousands|hundreds|many clients|barber named)\b/i },
  // R10 health, body and hair-growth claims, product results
  { id: 'R10', re: /\b(?:health\w*|medic\w*|hair ?loss|bald\w*|thinning(?!\s+(?:shears?|scissors?))|scalps?|skin\w*|cure[sd]?|curing|heal\w*|prevent\w*|treatments?|therap\w*|dermat\w*|dandruff|itch\w*|flak\w*|headache\w*|migraine\w*|pain\w*|sore|soreness|aches?|aching|hurt\w*|sting\w*|blood|circulat\w*|sooth\w*|tea tree|sensitiv\w*|allerg\w*|infect\w*|hygien\w*|sanit\w*|steril\w*|disinfect\w*|clean(?:s|ed|ing|er|est)?(?!\s+(?:neckline|necklines|line|lines|finish|edge|edges|look|looks|cut|cuts|fade|fades|shape|taper|hairline|sides|back|part|parting|blend|blends|transition|result|results|shave))|germ\w*|bacteri\w*|virus\w*|safe|safer|safest|safely|safety|harm\w*|damag\w*|repair\w*|restor\w*|nourish\w*|hydrat\w*|moistur\w*|vitamin\w*|collagen|detox\w*|toxin\w*|wrinkle\w*|acne|eczema|psoriasis|rash\w*|inflam\w*|irritat\w*|burn\w*|scars?|scarring|scarred|swell\w*|bleed\w*|wound\w*|growth|regrow\w*|ingrown\w*|pores?|younger|youthful|bumps?|breakouts?|split ends?|oily|greasy|redness|sweat\w*|dry(?:ing)? out|dries out|cooler|warmer|healthy|thicken\w*|strengthen\w*|follic\w*|stress\w*|anxi\w*|depress\w*|insomnia|wellness|well-?being|holistic|organic|chemical\w*|ingredient\w*|hormone\w*|immun\w*|disease\w*|illness\w*|symptom\w*|diagnos\w*|prescri\w*|doctor\w*|physician\w*|clinic\w*|surgeon\w*|surgery|mental|rejuvenat\w*|anti-?ag\w*|miracle\w*|magic\w*|wonders)\b|\bgrow(?:s|ing)?\s+(?:faster|longer|thicker|fuller|stronger|quicker|more)\b|\bhelps?\s+(?:your\s+|the\s+)?(?:hair\s+)?grow\b|\b(?:leaves?|leaving)\s+(?:you|your hair)\b|\blooks?\s+(?:great|amazing|stunning|its best|your best|perfect)\b|\byou(?:'| )?(?:ll|will)\s+(?:look|feel|love|be sure)\b|\b(?:long-?lasting|forever|permanent\w*|lifetime)\b|\bleav\w+\s+(?:you\s+)?feeling\b/i },
  // R11 no tattoo anywhere (Ibrahim, 2026-11-04)
  { id: 'R16', re: /\btattoo\w*/i },
  // Other trades, products and brands: the product list of GUIDE_EXTRA_BANNED is applied by guideLint; brands here
  { id: 'R7b', re: /\b(?:gillette|wahl|andis|oster|olaplex|redken|loreal|kerastase|opi|cnd|shellac|gelish|essie|dior|chanel|nike|apple|google|amazon|instagram|facebook|tiktok|whatsapp|website|e-?mail)\b/i },
  // Encouraging the reader to cut hair at home: a tool and "at home" in one sentence
  { id: 'R3b', re: /\b(?:clippers?|trimmers?|razors?|scissors|shears)\b[^.?]*\b(?:at home|yourself|your own (?:neckline|hair|edges|sides|line|hairline|cut)|touch[\s-]?up|tidy up)\b|\b(?:at home|yourself|your own (?:neckline|hair|edges|sides|line|hairline|cut)|touch[\s-]?up|tidy up)\b[^.?]*\b(?:clippers?|trimmers?|razors?|scissors|shears)\b|(?<!the |a |your |that |this )\b(?:cut|trim|shave|clip|fix|neaten|tidy)\b(?:\s+\w+){0,3}\s+yourself\b|\b(?:cut|trim|shave|clip|fix|neaten|tidy)\b[^.?]*\byour own (?:hair|beard|neckline|edges|sides|line|hairline)\b|\byour own (?:neckline|edges|sides|hairline|line-?up)\b|\bdo it yourself\b|\bdiy\b|\bbetween visits\b[^.?]*\b(?:use|run|reach for|pick up)\b[^.?]*\b(?:clippers?|trimmers?|razors?|scissors|shears)\b/i },
  // The reader operating a tool: an instruction that starts with a cutting verb or "use the clippers" (what a barber does or what to ask for is written from the chair, never as an instruction to the reader)
  { id: 'R3d', re: /\b(?:scissors|(?<!thinning )shears)\b|\buneven pass\b|\bplan to trim\b|\breceding\b|^grab\b|^try (?:the|a|your) guard\b/i },
  { id: 'R3c', re: /^(?:trim|cut|shave|clip|run|hold|switch|attach|pick up|reach for|go over|work)\b[^.?]*\b(?:clippers?|trimmers?|razors?|scissors|shears)\b|^(?:start with|switch to|attach|put on)\s+(?:a|an|the|your)\s+(?:\w+\s+)?guard\b|^use (?:the |a |an |your |some )?(?:clippers?|trimmers?|razors?|scissors|shears|guards?)\b|^(?:trim|cut|shave|clip)\s+(?:the|your|a)\s+(?:cheek line|neckline|sides|beard|edges|length|hairline|line)\b/i },
  // Money amounts and specific durations as claims: a number word before a unit of time, and counted amounts
  { id: 'R6e', re: /\b(?:a|an|one|each|every|per)\s+(?:other\s+)?(?:minute|hour|day|week|month|year|fortnight)\b|\b(?:minute|hour|day|week|month|year)s?\s+or\s+(?:so|two|three|more|less)\b|\b(?:a|the)\s+(?:couple|pair)\s+of\s+(?:minutes|hours|days|weeks|months|years)\b|\b(?:half|quarter)\s+(?:an?|of an?)\s+(?:hour|day)\b|\b(?:next|following|same)\s+day\b|\b(?:daily|weekly|monthly|hourly|annually|overnight|fortnightly)\b/i },
  { id: 'R6d', re: /\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|ninety|hundred|a dozen|dozens?|half an?)\s+(?:minutes?|mins?|hours?|days?|weeks?|months?|years?|dollars?|percent)\b|\b(?:hundreds|thousands|millions|percent\w*)\b/i },
  // Ordinal durations ("until the third week", "the first day") are counted durations: the same claim as "three weeks"
  { id: 'R6f', re: /\b(?:until|till|through|for|by|within|after|past|beyond|over|into|in)\s+(?:the\s+)?(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|final)\s+(?:day|days|week|weeks|month|months|year|years|hour|hours|fortnight)\b|\b(?:second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+(?:day|week|month|year|hour)\b/i },
  // Popularity and trend claims: how many people do something, what is everywhere, what is in fashion
  { id: 'R9b', re: /\b(?:many|most|plenty of|lots of|a lot of|loads of|so many|countless|numerous|several)\s+(?:\w+\s+)?(?:people|men|guys|parents|folks|boys|kids|children|adults|women|clients|customers|barbers|beards)\b|\b(?:people|men|guys|parents|folks)\s+(?:often|usually|typically|generally|commonly|always|tend to)\b|\b(?:this season|this year|these days|nowadays|trending|trends?|trendy|fashionable|in fashion|in style|on trend|all the rage|hottest)\b/i },
  // This shop's people and settings, claimed without a token: "the barbers here", "our chairs", "in the shop"
  { id: 'R4h', re: /\b(?:barbers?|team|staff|stylists?|chairs?|shop|crew|owner)s?\s+here\b|\bhere\s+(?:at|in)\s+the\s+shop\b|\b(?:at|in|inside)\s+the\s+(?:shop|barbershop|barber shop)\b/i },
  // Free or included services: "thrown in", "included with the cut", "comes with the cut", "at no extra cost"
  { id: 'R4f', re: /\b(?:thrown in|thrown into|included (?:with|in|free)|includes? (?:a|an|the) (?:free|complimentary)|comes? (?:with|free with) the (?:cut|haircut|trim)|no extra|extra charge|on the house)\b/i },
  // The reader operating a tool with a task verb in any phrasing ("Tidy the neckline with a small pair of trimmers", "Even out the cheek line with a beard trimmer")
  { id: 'R3e', re: /\b(?:tidy|tidying|even|evening|neaten|fix|fixing|shape|shaping|touch up|clean up|remove|removing|shorten|define|sharpen|smooth|trim|trimming|cut|cutting|shave|shaving|clip|clipping|edge|edging|taper|tapering|fade|fading|blend|blending)\b[^.?]*\b(?:with|using|use|via)\s+(?:(?:a|an|the|your|some|any|small|short)\s+)?(?:[\w-]+\s+){0,3}?(?:pair\s+of\s+)?(?:clippers?|trimmers?|razors?|scissors|shears)\b|\b(?:with|using)\s+(?:your|a|an|the|some)\s+(?:[\w-]+\s+){0,3}(?:pair\s+of\s+)?(?:clippers?|trimmers?|razors?|scissors|shears)\s+(?:at|when|if|once|to)\b/i },
  // The reader as the one cutting: an imperative cutting verb, "shorten it", "light passes", "a longer guard can blend". Only a clause that names the barber as the one acting may use these.
  { id: 'R3f', re: /^(?:trim|shorten|blend|cut|clip)\s+(?:the|your|it|them|a|any|more|some|off|down|when|once|if|as)\b|^shave\s+(?:the|your|it)\b|^stop (?:when|once|as soon as) (?:the|your) (?:length|beard|cut|trim|guard|step)\b|,\s*(?:shorten|trim|blend|cut|clip|shave|even out|tidy up|neaten)\s+(?:it|them|the\s+\w+)\b|\b(?:longer|shorter|smaller|bigger)\s+guard\b[^.?]*\b(?:can|will|to)\s+(?:blend|even|fix|hide|soften)|^stop (?:when|once|as soon as) (?:the|it|they|you)\s+(?:\w+\s+){0,3}(?:join|length|blend|lines?|edges?|cut|trim|beard|guard|step|shape|fade|finish|outline|taper|look)\b|^(?:pick|choose|begin with|start with|use|try|take|go with|select|switch to)\s+(?:a|an|the|your)\s+(?:[\w-]+\s+){0,3}guards?\b|\bwork(?:s|ing)?\s+(?:at|up|down|across|along|around)\s+the\b|\bwork(?:s|ing)?\s+(?:up|down)\b|\b(?:is|are|gets?|been|being)\s+(?:trimmed|blended|shaved|clipped|tapered|faded)\b|\btrim\s+(?:it|them|that|this)\s+(?:back|down)\b|^take\s+(?:a little|a bit|too much|too little|more|some|less|enough)\s+off\b|\b(?:and|then|,)\s*take\s+(?:a little|a bit|too much|too little|more|some|less|enough)\s+off\b|\badjust\s+(?:the cut|the length|the shape|the sides|the top)\b|\b(?:cut|result|shape|style)\b[^.?,;]*\band adjust it\b|\bmake\s+(?:a|an)\s+(?:[\w-]+\s+){0,2}pass(?:es)?\b|^(?:work|shape|neaten|tidy|snip|smooth|sharpen|define)\s+(?:from|the|your|up|any|all|stray)\b|\b(?:start|begin)\s+(?:a (?:little|bit) |slightly |a touch |just )?(?:longer|shorter|light|lighter|small)\b|\b(?:start|begin) with (?:less|a small|a moderate|a little|a lighter|a bit)\b|\bgo (?:a (?:little|bit) |slightly )?(?:shorter|longer|further|lighter)\b(?!\s+between)|\bgo down\b(?!\s+to\b)|\bgo in (?:small |a few )?(?:steps|stages)\b|\bin (?:small |a few )?(?:steps|stages)\b|\btake (?:a little |a bit |a touch |some |more |too much )+off\b|\bgo down from there\b|\ba (?:little|bit) at a time\b|\b(?:go over|run|hold|switch to|attach)\b[^.?]*\b(?:clippers?|trimmers?|razors?)\b/i },
  // "you trim", "you can shave": the reader is never the one cutting, whoever else is named in the sentence.
  { id: 'R3h', re: /\byou\s+(?:then\s+|can\s+|could\s+|should\s+|may\s+|will\s+)?(?:trim|shave|blend|clip|shorten|snip|tidy up|cut\s+(?:the|your|it|them|a|more|some))\b|\byou\s+(?:then\s+|can\s+|could\s+|should\s+|may\s+|will\s+)?(?:run|go over|use|hold|switch|pick|choose|set|attach)\b[^.?]*\b(?:clippers?|trimmers?|razors?|guards?|scissors|shears)\b|\byour own (?:clippers?|trimmers?|razors?|guards?|scissors|shears)\b|\bif you (?:want|would like|prefer|need) (?:a|your) barber\b|\balone at first\b/i },
  // A pass of the tool with nobody named and nothing asked or watched ("A light pass around the spot can blend it in."): the barber is the one who makes it.
  { id: 'R3g', re: /\b(?:first|second|third|last|final|another|extra|slow|light|quick|small|short|gentle|careful|single|each|few|a|one|the)\s+pass(?:es)?\b(?!\s+on\b)/i },
  // Someone at home does the cutting: a friend, a partner, "yourself", "at home" with a cutting verb.
  { id: 'R3l', re: /\b(?:a|your|the) (?:friend|partner|mate|family member|relative|housemate)\b[^.?]*\b(?:trim|shave|cut\s+(?:the|your|it|them|a|some|more)|clip|tidy|neaten|snip|go shorter|run the)\b|\bsomeone at home\b/i },
  { id: 'R3m', re: /\b(?:trim|shave|clip|neaten|snip|touch up|clean up|tidy up|tidy|freshen|square off|buzz|crop|fade|taper|shape up|line up)\b[^.?]*\b(?:at home|(?<!ask )yourself)\b|\b(?:at home|(?<!ask )yourself)\b[^.?]*\b(?:trim|shave|clip|neaten|snip|touch up|clean up|tidy up)\b|\bkeep (?:the|your) \w+ tidy[^.?]*\bat home\b|\b(?:go over|run|work on)\b[^.?]*\bat home\b/i },
  // Cutting paraphrases that name no tool: bulk off, thin out, bring the length down, even up, lower the guard, a quick tidy / once-over, going over it, the touch-ups, a home trim. Only a clause that names the barber may use them.
  { id: 'R3n', re: /\b(?:take|taking) the bulk off\b|\bthin(?:ning)? out the\b|\bbring(?:ing)? the length down\b|\blower the guard\b|\beven(?:ing)? up\b|\bshortening the (?:longer|uneven|patch)\b|\bgo(?:ing)? over (?:it|them|the \w+) (?:lightly|again|once more)\b|\bhandle the (?:touch-?ups|trim|edges)\b|\btouch-?ups?\b|\b(?:home|diy) (?:trim|cut|haircut|shave)\b|\b(?:quick |light )?once-over\b|\b(?:give|do) (?:the|your) \w+ (?:a )?(?:quick |light )?(?:tidy|trim|shave|clean-?up|once-over)\b|\bquick (?:tidy|clean-?up)\b|\bfix the (?:uneven|patch|spot|line|edge)\b/i },
  // More ways to say the reader cuts: gerund subjects, tool-as-helper, the tool in the reader's hand, "a steady hand", "with practice", maintained at home. A clause that names the barber is exempt.
  { id: 'R3q', re: /\b(?:trimming|shaving|clipping|snipping|squaring off|buzzing|cropping|freshening(?: up)?|clearing|knocking|mowing) (?:the|your|any|up|it back|them back|down)\b|\bsnipping (?:it|them) back\b|\b(?:takes?|with) a steady hand\b|\b(?:easy|possible|simple|fine)\b[^.?]*\bwith (?:a little )?practice\b|\b(?:a|your|the) (?:cordless |small |good )?(?:trimmers?|razors?|clippers?) (?:makes?|keeps?|gives?|is handy|helps?)\b|\b(?:maintain(?:ed)?|keep|kept|do|done|handled?|managed?) (?:it |them |this )(?:at home|without a (?:visit|barber))\b|\bmaintain(?:ed)? (?:\w+ ){0,3}at home\b|\bcan be (?:maintained|done|handled|kept)\b[^.?]*\b(?:home|yourself|without)\b|\bwithout a visit\b|\bpick up (?:a|your) (?:trimmers?|clippers?|razor)\b/i },
  { id: 'R3r', re: /\buse (?:a|an|the|your|some)?\s?[\w ]{0,25}\b(?:trimmers?|clippers?|razors?)\b|\bguide the (?:trimmers?|clippers?|razor)\b|\bcut along (?:it|them|that)\b|\band (?:trim|snip|shave|buzz|crop|neaten|tidy|cut(?! down)|blend|square off|freshen)\s+(?:the|your|any|it|them|stray|up)\b/i },
  // The barber is never optional: "a barber is optional", "whether you visit a barber or not", "you do not always need a barber", "on your own", "the way your barber showed you", "between barber visits ... trim".
  { id: 'R4o', re: /\bbarber (?:is|are) optional\b|\bskip the barber\b|\bnot always needed\b|\bno need to (?:book|see|visit|go)\b|\bsave the barber for\b|\bhandle the rest\b|\bbarber is not (?:always )?needed\b|\bwhen to (?:ask|see|visit|book|use) a barber\b|\bif you need a barber\b|\bwhether you (?:visit|see|go to|use) a barber\b|\b(?:do not|don't|need not) (?:always )?need a barber\b|\bwith or without a barber\b|\bif you (?:go to|see|visit) a barber\b|\bbetween barber visits\b|\b(?:tidy|trim|shave|cut|neaten|edge|clean up)\b[^.?]*\bthe way your barber showed you\b|\bon your own\b(?!\s+(?:hair|face|head|beard|cut|neck|look))/i },
];

// The only sentences that may name the shop: a navigation phrase, an optional leading clause ("Once the cut is chosen, ...") and an optional plain place / route tail. Anything after it is a claim.
const NAV_TAIL = '(?:\\s+(?:in \\{place\\}|from \\{areas\\}|at \\{address\\}|on the \\{link:[a-z]+\\} page|before the visit|before you set out|when you plan the trip))*';
const NAV_PHRASE = [
  '(?:plan|planning|make) (?:the|your|a)(?: first)?(?: haircut)? (?:trip|visit) to \\{shop\\}',
  '(?:find|look up) the way (?:back )?to \\{shop\\}',
  'look for \\{shop\\} at \\{address\\}',
  'the \\{link:[a-z]+\\} page shows the way (?:back )?to \\{shop\\}',
  'keep the \\{link:[a-z]+\\} page handy for the way (?:back )?to \\{shop\\}',
  'check the \\{link:[a-z]+\\} page, then plan the trip to \\{shop\\}',
  'visit(?:ing)? \\{shop\\}',
].join('|');
const NAV_SENTENCE = new RegExp(`^(?:(?:once|when|after|before|if) [^,{}.?]{3,60}, |then |next, )?(?:${NAV_PHRASE})${NAV_TAIL}\\.?$`, 'i');

const LEAD_WORDS = new Set(('a an the and or of to for in on at is are was were be been it its this that these those you your have has had do does know knew need needs want wants ' +
  'once when after before if then next anything else set out leave house travel trip plan planning ready decided choose chosen picked pick settled saved fixed written ' +
  'cut cuts haircut style finish length shape edges edge sides neckline outline blend photo note notes list pages page time date details words look looks hair type ' +
  'start starts starting soft soften softens softened blurred fuzzy loose slipping notice slip wear off how much keep short change new try compare comparing checking few mornings ' +
  'calm breakfast child kid tidy tidy-up due next what want fresh choose have learned read ready sorted clear').split(/\s+/));

/** The clause of `text` that holds the match: from the last comma, semicolon, colon or joining word before it to the next one after it. */
function clauseAround(text: string, at: number, len: number): string {
  const sep = /[;:]|,\s*(?:and\s+)?(?:then\s+)?(?=you\b|your\b)|,\s*and\b|,\s*then\b|\b(?:but|while)\b/gi;
  let start = 0; let end = text.length; let m: RegExpExecArray | null;
  while ((m = sep.exec(text))) {
    if (m.index + m[0].length <= at) start = m.index + m[0].length;
    else if (m.index >= at + len) { end = m.index; break; }
  }
  return text.slice(start, end);
}

const CLAUSE_HAIR_OK = /\b(?:comb|brush|parting|towel|hat|cap|headwear|routine|habits?|styling|fingers|dryer|morning)\b/i;
const CUT_TOOL = /\b(?:trimmers?|clippers?|razors?|guards?|scissors|shears|blades?)\b/i;
const CUT_TARGET = /\b(?:edges?|necklines?|sides?|beard|mou?stache|fringe|bangs|stray|sideburns?|hairline|cheeks?|outline|collar|cap line)\b/i;
const CUT_VERB = /\b(?:trim|trimming|snip|snipping|shave|shaving|shorten|buzz|crop|neaten|tidy|cut(?! down)|take (?:a little |a bit |some |more )?(?:\w+ )?off|go (?:a little )?shorter|start (?:a little )?shorter|square off|freshen|sharpen|blend|fade|taper)\b/i;
const STYLE_OBJECT = /\b(?:parting|routine|habits?|styling|steps|morning)\b/i;
/** A clause that is only the reader's own styling: a styling word (comb, parting, hat ...), and no cutting tool, no cut target (edges, neckline, sides ...), and no cutting verb unless its object is the routine or the parting. */
export const stylingOnly = (c: string): boolean => CLAUSE_HAIR_OK.test(c) && !CUT_TOOL.test(c) && !CUT_TARGET.test(c) && !(CUT_VERB.test(c) && !STYLE_OBJECT.test(c));
/** Does a clause after `idx` start by asking or telling a barber? */
const later = (clauses: string[], idx: number): boolean => clauses.slice(idx + 1).some((c) => /^\s*(?:and\s+)?(?:ask|tell|say)\b/i.test(c));
const CLAUSE_CUT = /^(?:(?:buzz|crop|clear|knock|mow|freshen|square off|shape up|line up|fade|taper|get rid of|run over|even out)\s+(?:the|your|it|them|any|a|up|down|back|off|out|stray|all|each|every|over|along|around|across)\b|(?:trim|shave|cut|clip|neaten|tidy|snip|sharpen|shorten|blend|remove)\s+(?:the|your|it|them|a|any|more|some|off|down|back|stray|all|each|every|that|this|up|over|along|around|across)\b|take (?:a little|a bit|some|more|too much|the (?:sides|top|back|length|weight|hair))\s+(?:(?!time\b)\w+\s+)?off\b|go (?:a (?:little|bit|step) |one step |slightly )?(?:shorter|tighter|lighter|further)\b|start (?:a (?:little|bit) |one size |one setting |slightly )?(?:shorter|longer)\b|work (?:up|down|at|on|along)\b|run the\b|touch up\b|clean up\b|make a (?:\w+ )?(?:pass|cut)\b|fix (?:the|an|any) (?:uneven|patch|spot|line|edge)\b)/i;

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
  // The singular "direction" is a styling word here (comb, dry, trim direction), not a request for directions to the shop: R16 keeps "directions".
  if (opts.strict) {
    // "the {svc:x} page" / "the {svc:x} service" names a page, so the article before the token is fine there (R12 stays for every other use).
    const named = raw.replace(/\bdirection\b/gi, 'angle').replace(/\b(?:the|this|that)\s+(\{svc:[a-z-]+\})(?=\s+(?:page|service)\b)/gi, '$1');
    out.push(...strictProblems(named));
  }
  for (const m of raw.matchAll(TOKEN_RE)) if (!isKnownToken(m[1], m[2])) out.push(`token: unknown {${m[1]}${m[2] ? `:${m[2]}` : ''}}`);
  const bare = raw.replace(TOKEN_ANY, ' tok ')
    .replace(/\bworks best (?:with|for|on)\b/gi, 'works well with')
    .replace(/\bnumber (?:one|two|three|four|five|six|seven|eight)(?:\s+(?:or|and)\s+(?:one|two|three|four|five|six|seven|eight))*(?=\s+(?:guard|guards|clippers?|blade|on|all|up|or|and|for|with|at|then)\b)/gi, 'guard');
  if (/[{}]/.test(bare)) out.push('token: stray brace');
  if (!bare.trim()) out.push('empty');
  for (const { id, re } of RULES) {
    const m = re.exec(bare);
    if (!m) continue;
    // A match that starts at its own joiner ("and take ...", ", take ...") belongs to the clause AFTER the joiner.
    const lead = /^(?:\s*(?:and|then|,)\s*)+/.exec(m[0])?.[0].length ?? 0;
    const at = m.index + lead; const len = m[0].length - lead;
    // The barber is the actor only in the clause that does the cutting: "Ask your barber to trim the edges" is fine, "Your barber sets the length, and you trim the edges" is not.
    if ((id === 'R3e' || id === 'R3f' || id === 'R3g' || id === 'R3n' || id === 'R3q' || id === 'R3r') && /\b(?:barbers?|stylists?)\b/i.test(clauseAround(bare, at, len))) continue;
    if (id === 'R3f' && /^\s*(?:ask|tell|say|request|mention)\b/i.test(clauseAround(bare, at, len))) continue; // asking for it is not doing it
    if (id === 'R3n' && /\b(?:asks?|asking|call|phone)\b/i.test(clauseAround(bare, at, len))) continue; // asking about a quick tidy is not doing one
    if ((id === 'R3f' || id === 'R3q' || id === 'R3r') && stylingOnly(clauseAround(bare, at, len))) continue; // a comb, a parting, a hat: the reader's own styling
    if (id === 'R3f' && /^(?:start|go|take)\b/i.test(m[0].slice(lead)) && (/,\s*(?:and\s+)?(?:ask|tell|say)\b[^.?]*\bbarber\b(?![^.?]*\b(?:what you did|what you have done|afterwards|after you)\b)/i.test(bare.slice(at + len)) || (/^\s*(?:if|when)\b/i.test(bare) && /,\s*(?:and\s+)?(?:ask|tell|say)\b/i.test(bare.slice(at + len))))) continue; // "..., and tell your barber" / "..., ask about a fade" hands the choice over
    if (id === 'R3g' && /\b(?:ask|say|tell|check|watch|look|compare|speak|expect|see|agree|mention|request|walk|aftercare|mirror)\b/i.test(clauseAround(bare, at, len))) continue; // asking about or watching a pass is fine
    out.push(`${id}: ${m[0].trim()}`);
  }
  // R3k: a clause that STARTS with a cutting instruction is the reader's, wherever it sits in the sentence ("..., then trim the sides", "..., and go a little shorter"), unless the clause names the barber.
  const clauses = bare.split(/[;:,]|\b(?:then|but|while|so)\b/i);
  for (const [idx, clause] of clauses.entries()) {
    const c = clause.trim().replace(/^(?:and|then|so)\s+/i, '');
    if (!c || /\b(?:barbers?|stylists?)\b/i.test(c) || /^(?:ask|tell|say|request|mention)\b/i.test(c)) continue;
    // Styling words (comb, parting, hat, towel, routine, time ...) are the reader's own; a later clause that asks or tells the barber hands the start/go choice over ("Start a little longer if you are unsure, and tell your barber.").
    if (stylingOnly(c)) continue;
    if (/^(?:start|go)\b/i.test(c) && (later(clauses, idx) && (/\bbarber\b(?![^.?]*\b(?:what you did|what you have done|afterwards|after you)\b)/i.test(clauses.slice(idx + 1).join(',')) || /^\s*(?:if|when)\b/i.test(bare)))) continue;
    if (CLAUSE_CUT.test(c)) { out.push(`R3k: ${c.slice(0, 40)}`); break; }
  }
  // A sentence that names the shop may only be a fixed NAVIGATION sentence (plan the trip to {shop}, find the way to {shop}, visit, read about, check the hours / location page): anything else
  // would be a claim about THIS shop that no token supplies ("{shop} opens early", "At {shop} every barber ...", "Walk-ins are fine at {shop}").
  if (/\{shop\}/.test(raw) && !NAV_SENTENCE.test(raw.trim())) {
    out.push('R4s: {shop} may only appear in a plain navigation sentence ("Plan the trip to {shop} in {place}.", "Find the way to {shop}.", "Look for {shop} at {address}.", "The {link:location} page shows the way to {shop}.", "Visit {shop}."), with nothing else claimed about the shop');
  }
  // The clause before a navigation sentence ("Once the cut is chosen, ...") is plain time or condition wording: every word of it comes from this list, so a claim cannot ride in it.
  if (/\{shop\}/.test(raw)) {
    const lead = /^((?:once|when|after|before|if) [^,{}.?]{3,80}|then|next), /i.exec(raw.trim());
    if (lead) for (const wd of lead[1].toLowerCase().split(/\s+/)) if (!LEAD_WORDS.has(wd)) { out.push(`R4s: the clause before the navigation sentence may only use plain time and condition words, not "${wd}"`); break; }
  }
  const digit = /\d/.exec(bare);
  if (digit) out.push(`R6: digit "${digit[0]}"`);
  const odd = /[^\x00-\x7F’–—]/.exec(bare);
  if (odd) out.push(`R11: non-ASCII "${odd[0]}"`);
  for (const wd of properNouns(bare)) out.push(`R7: name "${wd}"`);
  const allow = new Set(opts.allow ?? []);
  // Barber vocabulary a guide may EXPLAIN in any topic: fade, taper, line-up / shape-up / edge-up, hot towel. A sentence that names {shop} still needs the group in `allow`,
  // so a guide never says that THIS shop does a fade unless the topic is about fades (the real services of the shop come from {svc:..}).
  const namesShop = /\{shop\}/.test(raw);
  let forVocab = bare.replace(RAZOR, ' tool ');
  const general = new Set<VocabGroup>(namesShop ? [] : ['fade', 'taper', 'line-up']);
  if (!namesShop) forVocab = forVocab.replace(/\bhot\s+towels?\b/gi, ' towel ');
  for (const g of VOCAB_GROUPS) {
    if (allow.has(g) || general.has(g)) continue;
    const m = VOCAB[g].exec(forVocab);
    if (m) out.push(`R8: names a service (${g}): ${m[0]}`);
  }
  return out;
}

/** The svcDeny groups a V2 guide still passes (characters, sentence structure, hidden letters, English, first person, other languages). Everything else is guideV2CopyProblems. */
const KEEP = new Set(['charset', 'structure', 'obfuscation', 'voice', 'spanish']);
export const GUIDE_V2_DENY_SKIP: readonly string[] = ['shape', 'digits', 'promise', 'health', 'credentials', 'superlative', 'time', 'outcome', 'business', 'people', 'names'];
export function guideV2DenyProblems(text: string, kind: DenyKind): string[] {
  // A question may sit in the middle of a paragraph: a sentence that ends with "?" is judged as a question (it must end with "?"), not as a statement that needs a full stop.
  const k: DenyKind = kind === 'sentence' && /\?\s*$/.test(text) ? 'question' : kind;
  return denyProblems(text, k, { skip: GUIDE_V2_DENY_SKIP as never }).filter((p) => KEEP.has(p.slice(2, p.indexOf(':', 2))) && !p.startsWith('D:obfuscation: hidden'));  // the hidden-stem list is the OLD word list (minutes, ...): the V2 words are checked directly above; spread-out letters still fail
}
