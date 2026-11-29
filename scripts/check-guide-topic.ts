// Checks ONE V2 guide topic file. Run:   npx tsx scripts/check-guide-topic.ts <topic-id>      (e.g. first-visit-in-place)
// 1. shape (6 titles / blurbs / descriptions, blocks, 6 wordings of 3 to 5 sentences, faq, a fact token in every `local` wording);
// 2. every template through guideV2SentenceProblems, printed one by one with the exact offending word and the rule;
// 3. descriptions worst-case length (long shop name + long place) <= 155;
// 4. the topic is rendered on 50 different shops (cities, names, services, with and without an address / hours / phone / place): the page must exist, no brace or
//    "undefined", R14 clean on every paragraph and list item, description <= 155, title with no token left; and a summary of how often each block resolved.
// Exit code 0 = clean, 1 = problems. Nothing is written; no network.
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { GUIDE_ALL_IDS } from '../lib/render/guideIds';
import { GUIDE_LIBRARY_V2, guideV2ShapeProblems, guideV2Templates, type GuideDefV2 } from '../lib/render/guideLibraryV2';
import { guideV2SentenceProblems } from '../lib/render/guideLint';
import { outputProblems } from '../lib/render/copyRules';
import { renderSiteBundle } from '../lib/render/site';
import { stampedSite, svc, SIX, type SiteSpec } from '../tests/render/helpers/guideSites';
import type { GuidePageId } from '../lib/render/guideIds';
import type { WebsiteData } from '../types';

const RULES: Record<string, string> = {
  R1: 'first person (we, our, us)', R2: 'rank, superlative or filler (best, friendly, quality, professional...)', R3: 'tenure or credentials (years, since, licensed, experienced...)',
  R4: 'practices and amenities (walk-in, parking, drinks, free, pay, cash...)', R5: 'promises (guarantee, perfect, satisfaction...)', R6: 'figures: no digits, no price words',
  R7: 'a place or place word (use {place}; never street, city, local, nearby, near...)', R8: 'names a service (fade, shave, beard, kids...) the topic did not list in `allow`', R9: 'people and reviews (clients say, review, rated, quotes)',
  R10: 'health claim (treat, heal, growth, healthy, prevent...)', R11: 'non-ASCII character', R12: 'article before {svc:..}/{service}', R13: 'token glued to a word or two tokens side by side',
  R15: '{service} as the subject of a verb', R16: 'directions or map words without {address}; tattoo', R17: 'pronoun in a sentence with a service token', R18: '{link:book} must be followed by "link" (and "link" is banned: do not use {link:book})',
  'D:structure': 'sentence shape (3+ words, ends with a full stop, starts with a capital, no !, no ALL CAPS, no doubled punctuation); headings 2+ words, no final stop; questions end with ?',
  'D:shape': 'not an approved shape: open with an advice verb (Ask, Say, Bring, Check...), an if/when/before/after clause, or "A/An/The/This/These <noun> is/are ..."',
  'D:time': 'time claim (minutes, hours, days, week, soon, quick, fast...)', 'D:business': 'claim about the business (shop, open, book, address, call, local, area, near, link, menu...)',
  'D:health': 'health or body (skin, scalp, clean, grow, hair loss, sweat...)', 'D:outcome': 'outcome or promise word (leave, anyone, guaranteed, results...)', 'D:superlative': 'comparison or superlative (easier, best, better, most, ...er)',
  'D:names': 'place, brand or capitalised word (clippers/trimmers/razors need allowTools)', 'D:people': 'a person or the shop as subject ("the shop is", "your barber has", "the barber will")',
  'D:language': 'does not read as English (too many unusual words)', 'D:charset': 'character outside letters, digits and . , ; : ! ? \' - { }', 'D:voice': 'first person (I, my, we, our)', 'D:obfuscation': 'spread-out letters or a hidden banned stem',
  G: 'product, other trade or tool word (oil, wax, gel, brand, kit, blade, facial, dye, braid... and clippers/trimmers/razors unless allowTools)',
};
const why = (p: string): string => { const k = Object.keys(RULES).sort((a, b) => b.length - a.length).find((x) => p.startsWith(x)); return k ? RULES[k] : ''; };

const id = process.argv[2] as GuidePageId | undefined;
if (!id || !(GUIDE_ALL_IDS as readonly string[]).includes(id)) { console.error(`usage: npx tsx scripts/check-guide-topic.ts <topic-id>\nids: ${GUIDE_ALL_IDS.join(', ')}`); process.exit(2); }
const here = fileURLToPath(new URL('.', import.meta.url));
const file = join(here, `../lib/render/guideLibraryV2/${id}.ts`);
if (!existsSync(file)) { console.error(`no file ${file}`); process.exit(2); }

let problems = 0;
const fail = (head: string, ...lines: string[]): void => { problems++; console.log(`\nFAIL ${head}`); for (const l of lines) console.log(`     ${l}`); };

async function main(): Promise<void> {
  const def = (await import(pathToFileURL(file).href)).default as GuideDefV2 | null;
  if (!def) { console.log(`${id}: the file exports null (not written yet).`); process.exit(1); }

  // 1. shape
  for (const p of guideV2ShapeProblems(def)) fail('shape', p);

  // 2. every template
  const templates = guideV2Templates(def);
  let linted = 0;
  for (const t of templates) {
    linted++;
    const ps = guideV2SentenceProblems(t.text, def.allow, def.allowTools ?? [], t.kind);
    if (ps.length) fail(`${t.where}  (${t.kind})`, `text: ${t.text}`, ...ps.map((p) => `rule: ${p}   <- ${why(p)}`));
  }

  // 3. worst-case description length
  def.descriptions.forEach((d, i) => {
    const worst = d.replace(/\{shop\}/g, 'Wilhelmina and Sons Barber Parlour').replace(/\{place\}/g, 'Albuquerque, New Mexico').replace(/\{[^{}]+\}/g, 'x');
    if (worst.length > 155) fail(`descriptions[${i}] too long when resolved with a long shop name and place (${worst.length} > 155)`, `text: ${d}`);
  });

  // 4. render on 50 shops
  GUIDE_LIBRARY_V2[id!] = def;
  const CITIES = ['Brooklyn, NY', 'Austin, TX', 'Denver, CO', 'Tampa, FL', 'Portland, OR', 'Atlanta, GA', 'Phoenix, AZ', 'Chicago, IL', 'Houston, TX', 'Boston, MA'];
  const NAMES = ['Sharp Edge', 'Crown Cuts', "Tony's Barbers", 'The Fade Room', 'Corner Chair', 'Blue Pole', 'Iron Comb', 'Fresh Lines', 'Gentry Cuts', 'North Star Barbers'];
  const extra: Record<string, string[]> = { 'beard-service': ['Beard Trim'], 'fade-or-taper': ['Skin Fade'], 'kids-cut': ['Kids Haircut'], shave: ['Hot Towel Shave'] };
  const stats = { sites: 0, page: 0, indexable: 0, noPlace: 0, descLong: 0, blockEmpty: {} as Record<string, number>, blocks: {} as Record<string, number> };
  for (let i = 0; i < 50; i++) {
    const spec: SiteSpec = { kind: (['web', 'ios'] as const)[i % 2], services: [...SIX.slice(0, 2 + (i % 5)), ...(def.when && extra[def.when] ? extra[def.when] : [])] };
    const hasPlace = i % 7 !== 3;
    const d: WebsiteData = stampedSite(spec, { seed: 500 + i * 37, area: hasPlace ? CITIES[i % CITIES.length] : '', address: hasPlace ? undefined : '', shopName: `${NAMES[i % NAMES.length]} ${i}`, sel: [id!] });
    (d as any).extraPages = { ...(d as any).extraPages, on: [] }; // no real First visit / Hair care / Beard care page: those topics are skipped when a real page covers them
    if (i % 5 === 4) { (d as any).hours = []; }
    if (i % 11 === 10) { (d as any).phone = ''; (d as any).bookingUrl = ''; }
    if (def.when === 'areas' || id === 'area-guide') (d as any).seoGuides = { ...(d as any).seoGuides, areas: ['Park Slope', 'Williamsburg'] };
    stats.sites++;
    const b = renderSiteBundle(d, { siteBaseUrl: 'https://fresh.example.com' });
    const page = b.pages.find((p) => p.path === `guides/${id}/index.html`);
    if (!page) { fail(`site ${i}: the guide page was not produced (is the topic eligible? when=${def.when ?? 'none'})`); continue; }
    stats.page++;
    const html = page.html;
    const robots = /<meta name="robots" content="([^"]*)">/.exec(html)?.[1];
    if (!robots) stats.indexable++;
    if (!hasPlace) stats.noPlace++;
    const body = /<section class="ab-sec">([\s\S]*?)<\/section>/.exec(html)![1];
    const title = /<h1 class="ab-h1">([^<]*)<\/h1>/.exec(body)?.[1] ?? '';
    const desc = /<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? '';
    if (!title || /[{}]|undefined/.test(title)) fail(`site ${i} (${d.shopName}, "${d.area}"): bad title "${title}"`);
    if (desc.length > 155) { stats.descLong++; fail(`site ${i}: description is ${desc.length} characters`, desc); }
    if (/[{}]|undefined/.test(desc)) fail(`site ${i}: token left in the description`, desc);
    const items = [...body.matchAll(/<(?:p|li)>([\s\S]*?)<\/(?:p|li)>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"'));
    for (const t of items) {
      const ps = outputProblems(t);
      if (ps.length || /[{}]|undefined/.test(t)) fail(`site ${i} (${d.shopName}, "${d.area}"): resolved text`, `text: ${t}`, ...ps.map((p) => `rule: ${p}`));
    }
    const heads = [...body.matchAll(/<h3 class="ab-copy-h">([^<]*)<\/h3>/g)].map((m) => m[1]);
    for (const [key, blk] of Object.entries(def.blocks)) { if (!blk) continue; stats.blocks[key] = (stats.blocks[key] ?? 0) + 1; if (blk.h && !heads.includes(blk.h)) stats.blockEmpty[key] = (stats.blockEmpty[key] ?? 0) + 1; }
    if ((def.faq?.length ?? 0) && !heads.some((h) => h.endsWith('?'))) stats.blockEmpty.faq = (stats.blockEmpty.faq ?? 0) + 1;
  }
  console.log(`\n${id}: ${linted} templates linted, ${stats.page}/${stats.sites} pages rendered, ${stats.indexable} indexable (sites with no place: ${stats.noPlace}, which are noindex by design)`);
  const empties = Object.entries(stats.blockEmpty).map(([k, n]) => `${k} missing on ${n}/50 sites`);
  console.log(`blocks that did not print: ${empties.length ? empties.join('; ') : 'none'}  (a block missing on a few sites with no hours / phone / place is expected; on many sites it means too many of its sentences need a token)`);
  console.log(problems ? `\n${problems} PROBLEM(S). Fix them and run again.` : '\nOK: no problems.');
  process.exit(problems ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(2); });
