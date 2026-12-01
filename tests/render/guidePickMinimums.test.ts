// An owner pick keeps its wording even when it prints short, and ONLY a picked wording may print below the minimum sizes (intro 2 sentences, steps 3 items, FAQ answer 2 sentences):
// every block of every guide is picked to wording k (0..15, the cap), with and without an address, phone and hours, and each short block must be the picked wording itself.
import { describe, expect, it } from 'vitest';
import { site5, bundle } from './helpers/r5Sites';
import { GUIDE_LIBRARY_V2 as L } from '../../lib/render/guideLibraryV2';

const dec = (s: string) => s.replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/<[^>]+>/g, '').trim();
const esc = (s: string) => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
const tplRe = (t: string) => new RegExp('^' + esc(t).replace(/\\?\{[^}]*\\?\}/g, '.*?') + '$', 'i');
const wordingsOf = (id: string, b: string): string[][] => { const def: any = (L as any)[id]; return b.startsWith('faq') ? def.faq[+b.slice(3)].variants : def.blocks[b]?.variants ?? []; };
const fromWording = (id: string, b: string, k: number, sents: string[]): boolean => { const v = wordingsOf(id, b)[k]; return !!v && sents.every((s) => v.some((t) => tplRe(t).test(s))); };

describe('owner picks and the minimum sizes', () => {
  it('only a picked wording prints below the minimum', () => {
    const notPicked: string[] = []; let short = 0; let checked = 0;
    for (const i of [1, 7, 39, 120]) for (const bare of [false, true]) for (let k = 0; k <= 15; k++) {
      const d: any = site5(i);
      if (bare) { d.contact.address = ''; d.phone = ''; d.hours = []; }
      const pick: Record<string, number> = {};
      for (const [id, def] of Object.entries<any>(L)) { for (const b of Object.keys(def.blocks)) pick[`g2.${id}.${b}`] = k; (def.faq ?? []).forEach((_: any, qi: number) => { pick[`g2.${id}.faq${qi}`] = k; }); }
      d.extraPages = { ...(d.extraPages ?? {}), pick: { ...((d.extraPages ?? {}).pick ?? {}), ...pick } };
      for (const p of bundle(d).pages) {
        const m = /^guides\/([^/]+)\/index\.html$/.exec(p.path); if (!m || !(L as any)[m[1]]) continue;
        const id = m[1]; const def: any = (L as any)[id];
        const sec = /<section class="ab-sec">([\s\S]*?)<\/section>/.exec(p.html)?.[1] ?? '';
        const blocks: { key: string; sents: string[]; n: number; min: number }[] = [];
        const intro = /<\/h1><div class="ab-copy ab-prose">([\s\S]*?)<\/div>/.exec(sec);
        if (intro) { const s = [...intro[1].matchAll(/<p>([\s\S]*?)<\/p>/g)].flatMap((x) => dec(x[1]).split(/(?<=[.?!])\s+(?=[A-Z])/)); blocks.push({ key: 'intro', sents: s, n: s.length, min: 2 }); }
        for (const o of sec.matchAll(/<ol class="ab-copy">([\s\S]*?)<\/ol>/g)) { const s = [...o[1].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((x) => dec(x[1])); blocks.push({ key: 'steps', sents: s, n: s.length, min: 3 }); }
        for (const q of sec.matchAll(/<h3 class="ab-copy-h">([^<]*\?)<\/h3><p>([\s\S]*?)<\/p>/g)) { const qi = (def.faq ?? []).findIndex((f: any) => tplRe(f.q).test(dec(q[1]))); const s = dec(q[2]).split(/(?<=[.?!])\s+(?=[A-Z])/); blocks.push({ key: `faq${qi}`, sents: s, n: s.length, min: 2 }); }
        for (const b of blocks) { checked++; if (b.n >= b.min) continue; short++; if (!fromWording(id, b.key, k, b.sents)) notPicked.push(`${i}${bare ? ' bare' : ''} k=${k} ${id}.${b.key}: ${b.sents.join(' ')}`); }
      }
    }
    expect(checked).toBeGreaterThan(1000);
    expect(notPicked.slice(0, 5)).toEqual([]);
    expect(short).toBeGreaterThanOrEqual(0);
  });
});
