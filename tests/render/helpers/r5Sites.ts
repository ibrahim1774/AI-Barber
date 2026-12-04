// The reviewer's site generator (round 5): its own random source, name and city pools, and sites with NO address, NO phone, NO area or with owner areas.
import { renderSiteBundle } from '../../../lib/render/site';
import { stampedSite, svc } from './guideSites';
// My own generator (different PRNG, different name/city pools, and sites with NO address / NO phone / NO area / owner areas).
function mulberry(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const CITIES = ['Sacramento, CA', 'El Paso, TX', 'Spokane, WA', 'Albany, NY', 'Mobile, AL', 'Fresno, CA', 'Toledo, OH', 'Boise, ID', 'Reno, NV', 'Savannah, GA', 'Wichita, KS', 'Akron, OH', 'Provo, UT', 'Yonkers, NY', 'Newark, NJ', 'Jersey City, NJ', 'Durham, NC', 'Madison, WI', 'Lubbock, TX', 'Norfolk, VA', 'Queens', 'Harlem'];
const NAMES = ['Kings Row Barbers', 'Main Street Barbershop', 'Lucky Clips', 'Dapper Den', 'The Barber Lounge', 'Classic Cuts', 'Prime Cuts', 'Faded Kings', 'Gentlemen\'s Quarters', 'Joe\'s Barber Shop', 'Clip Joint', 'Sharp Image', 'Barber & Co', 'Tony\'s', 'Elite Fades'];
const SVCS = ['Haircut', 'Skin Fade', 'Low Fade', 'Mid Fade', 'Taper', 'Beard Trim', 'Beard Lineup', 'Kids Cut', 'Kids Haircut (under 12)', 'Line Up', 'Edge Up', 'Hot Towel Shave', 'Straight Razor Shave', 'Head Shave', 'Buzz Cut', 'Scissor Cut', 'Long Hair Trim', 'Senior Cut', 'Eyebrow Trim', 'Hair Design', 'Shampoo & Style', 'Military Cut', 'Flat Top', 'Afro Shape Up', 'Fade + Beard'];
const AREAS = ['Downtown', 'North End', 'West Side', 'Southgate', 'Fairview', 'University District', 'Little Italy', 'Bay Ridge', 'Five Points'];
export function site5(i: number): any {
  const r = mulberry(i * 2654435761 + 99);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const pool = [...SVCS]; const n = 1 + Math.floor(r() * 9); const services: string[] = [];
  while (services.length < n) services.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  const city = pick(CITIES);
  const hasAddr = r() < 0.7; const hasPhone = r() < 0.75; const hasArea = r() < 0.9;
  const d: any = stampedSite({ kind: r() < 0.5 ? 'web' : 'ios', services }, { seed: Math.floor(r() * 2 ** 31), area: hasArea ? city : '', address: hasAddr ? `${1 + Math.floor(r() * 4000)} ${pick(['Broad St', 'King Ave', 'Elm Ct', '3rd St', 'Market St'])}${hasArea ? ', ' + city : ''}` : '', shopName: pick(NAMES) });
  d.services = services.map((t) => svc(t));
  d.phone = hasPhone ? `(${300 + Math.floor(r() * 600)}) 555-${1000 + Math.floor(r() * 8999)}` : '';
  if (r() < 0.2) d.hours = [];
  if (r() < 0.35) d.seoGuides = { ...d.seoGuides, areas: [pick(AREAS), pick(AREAS), pick(AREAS)].filter((a, k, arr) => arr.indexOf(a) === k) };
  return d;
}
export const bundle = (d: any) => renderSiteBundle(d, { siteBaseUrl: 'https://x.example.com' });
