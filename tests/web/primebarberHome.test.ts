import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// www.primebarber.org: the static homepage, its crawler files and /generate (the app's start screen).
const root = path.join(__dirname, '../..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
type Rewrite = { source: string; destination: string; has?: { type: string; value: string }[] };
const rewrites = (JSON.parse(read('vercel.json')) as { rewrites: Rewrite[] }).rewrites;
const PB = [{ type: 'host', value: 'www.primebarber.org' }];

describe('primebarber.org hosting rules', () => {
  it('sends /generate to the app and the crawler files to their own copies, on primebarber only, above the catch-all', () => {
    const app = 'https://prime-barber-web.vercel.app/app/';
    const want: [string, string][] = [['/generate', app], ['/generate/', app], ['/robots.txt', '/pb-robots.txt'], ['/favicon.ico', '/pb-favicon.ico'], ['/sitemap.xml', '/pb-sitemap.xml']];
    const catchAll = rewrites.findIndex((r) => r.source === '/((?!api/|_ab/).*)');
    for (const [source, destination] of want) {
      const i = rewrites.findIndex((r) => r.source === source);
      expect(rewrites[i], source).toEqual({ source, has: PB, destination });
      expect(i).toBeLessThan(catchAll);
    }
    // A static file of the same name would win over the rewrite on every host.
    for (const f of ['public/robots.txt', 'public/sitemap.xml', 'public/favicon.ico']) expect(fs.existsSync(path.join(root, f))).toBe(false);
  });
});

describe('primebarber.org blog (its own Vercel project)', () => {
  const blog = 'https://prime-barber-blog.vercel.app';
  // `/x/` asks the blog for `/x`: Vercel adds ?host= to a proxied address, and the blog's own slash redirect would show it.
  // `:path*` does not match a trailing slash, so that form needs its own rule (the blog redirects it).
  const section = (s: string) => [[`/${s}`, `/${s}`], [`/${s}/`, `/${s}`], [`/${s}/:path*`, `/${s}/:path*`], [`/${s}/:path*/`, `/${s}/:path*/`]];
  const paths = [...section('guides'), ...section('compare'), ...section('tools'), ['/blog-assets/:path*', '/blog-assets/:path*'], ['/sitemap-guides.xml', '/sitemap-guides.xml']];

  it('sends only the blog paths to the blog, on www.primebarber.org only, above the catch-all', () => {
    const catchAll = rewrites.findIndex((r) => r.source === '/((?!api/|_ab/).*)');
    const toBlog = rewrites.filter((r) => r.destination.startsWith(blog));
    expect(toBlog).toEqual(paths.map(([source, to]) => ({ source, has: PB, destination: blog + to })));
    for (const r of toBlog) expect(rewrites.indexOf(r), r.source).toBeLessThan(catchAll);
    // A static file at one of these paths would win over the rewrite on every host.
    for (const f of ['guides', 'compare', 'tools', 'blog-assets', 'sitemap-guides.xml']) expect(fs.existsSync(path.join(root, 'public', f)), f).toBe(false);
  });

  it('lists both sitemaps in robots.txt', () => {
    expect(read('public/pb-robots.txt').match(/^Sitemap: .*$/gm)).toEqual([
      'Sitemap: https://www.primebarber.org/sitemap.xml',
      'Sitemap: https://www.primebarber.org/sitemap-guides.xml',
    ]);
  });
});

describe('public/pb-home.html', () => {
  const html = read('public/pb-home.html');

  it('links to the guides once in the header and once in the footer', () => {
    expect(html.match(/href="\/guides"/g)).toHaveLength(2);
    expect(/<header>[\s\S]*?<\/header>/.exec(html)![0]).toContain('<a href="#how-it-works">How it works</a><a href="/guides">Guides</a></nav>');
    expect(/<footer>[\s\S]*?<\/footer>/.exec(html)![0]).toContain('<a href="/guides">Guides</a>');
  });

  it('has the canonical, one h1, no noindex, and JSON-LD with no FAQ and no offers', () => {
    expect(html).toContain('<link rel="canonical" href="https://www.primebarber.org/">');
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html).not.toMatch(/noindex/i);
    const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)![1]);
    expect(ld['@graph'].map((n: any) => n['@type'])).toEqual(['Organization', 'WebSite', 'WebPage', 'SoftwareApplication']);
    expect(JSON.stringify(ld)).not.toMatch(/FAQPage|"offers"|aggregateRating/);
    expect(html).not.toMatch(/common questions|class="faq"|#questions/i);
  });

  it('takes its icon and logo from indexable files at the root, not from /app (sent with noindex)', () => {
    for (const f of ['pb-icon-192.png', 'pb-logo-512.png', 'pb-apple-touch-icon.png', 'pb-favicon.ico']) {
      expect(fs.existsSync(path.join(root, 'public', f)), f).toBe(true);
    }
    expect(html).not.toContain('/app/icons/');
    expect(html).toContain('<link rel="icon" type="image/png" sizes="192x192" href="/pb-icon-192.png">');
    expect(html).toContain('<link rel="apple-touch-icon" href="/pb-apple-touch-icon.png">');
    const logo = 'https://www.primebarber.org/pb-logo-512.png';
    expect(html).toContain(`<meta property="og:image" content="${logo}">`);
    expect(html).toContain(`<meta name="twitter:image" content="${logo}">`);
    const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)![1]);
    expect(ld['@graph'][0].logo).toBe(logo);
  });

  it('keeps the facts a buyer needs, outside any question list', () => {
    for (const fact of [
      'no app and no account', 'keep your Book button pointing at Booksy', 'share link and a QR code for your Instagram bio',
      'Booksy, theCut, Fresha, StyleSeat, Square, Vagaro, Squire and more', 'Building and previewing your site is free',
      'pick a plan when you publish', 'grooming advice guides', 'hide or reorder sections', 'mark items sold out',
      'page titles, descriptions and a sitemap',
    ]) expect(html, fact).toContain(fact);
  });

  it('shows no price of its own (dollar amounts only inside the demo shop mocks)', () => {
    const outsideMocks = html.replace(/<div class="visual" data-mock[\s\S]*?<\/article>/g, '');
    expect(outsideMocks).not.toMatch(/\$\s?\d/);
    expect(html).not.toMatch(/free forever|no fees|guarantee|deposit|reminder|[\u2013\u2014]|&[mn]dash;/i);
  });

  it('has the search title, eyebrow, answer paragraph, table and updated date', () => {
    expect(html).toContain('<title>Barber Website Builder, Booking and Store | Prime Barber</title>');
    const desc = /<meta name="description" content="([^"]*)">/.exec(html)![1];
    expect(desc.startsWith('Barber website builder')).toBe(true);
    expect(desc.length).toBeGreaterThanOrEqual(150);
    expect(desc.length).toBeLessThanOrEqual(160);
    expect(html).toContain('<p class="kicker">Barber website builder</p>');
    expect(html).toContain('<p class="answer">Prime Barber is a barber website builder.');
    expect(html.match(/<table>/g)).toHaveLength(1);
    expect(html.match(/<th scope="row">/g)).toHaveLength(8);
    for (const id of ['what-you-get', 'how-it-works']) expect(html).toContain(`<a href="#${id}">`);
    expect(html).toContain('"dateModified":"2026-12-30"');
    expect(html).toContain('Updated <time datetime="2026-12-30">December 2026</time>');
  });

  it('uses its own crawlable, sized and described images', () => {
    const imgs = html.match(/<img [^>]*>/g)!;
    expect(imgs.length).toBeGreaterThan(9);
    // The hero phone (two columns only) repeats the website mock: decorative, and it loads with the first screen.
    const hero = /<div class="heromock" aria-hidden="true">.*?<img [^>]*>/s.exec(html)![0];
    const heroImg = /<img [^>]*>/.exec(hero)![0];
    expect(heroImg).toMatch(/ width="\d+" height="\d+" decoding="async" alt=""/);
    for (const tag of imgs) {
      if (tag !== heroImg) expect(tag).toMatch(/ width="\d+" height="\d+" loading="lazy" decoding="async" alt="[^"]+"/);
      const src = /src="([^"]+)"/.exec(tag)![1];
      expect(src.startsWith('/pb-home/'), src).toBe(true);
      expect(fs.existsSync(path.join(root, 'public', src)), src).toBe(true);
    }
  });

  it('hides nothing without the script class', () => {
    const css = /<style>([\s\S]*?)<\/style>/.exec(html)![1].replace(/@keyframes [^{]+\{(?:[^{}]*\{[^}]*\})+\}/g, '');
    // .in is the reveal state: a bare .in rule would resize every block as it scrolls into view.
    expect(css).not.toMatch(/(^|[\n},])\s*\.in\b/);
    for (const rule of css.match(/[^{}]+\{[^{}]*opacity:0[;}][^{}]*\}?/g) ?? []) expect(rule.trim()).toMatch(/^(\.anim|\.opt\.primary::after)/);
  });
});
