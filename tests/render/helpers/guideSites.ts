// Site builders for the guide SEO tests: web-made, unmarked / marked iOS-shaped and pre-pages-v2 sites, each optionally carrying the `seoGuides` stamp.
import type { WebsiteData } from '../../../types';

export const svc = (title: string, extra: Record<string, unknown> = {}) => ({ title, subtitle: '', description: '', price: '$30', duration: '30 min', icon: 'scissors' as const, imageUrl: '', ...extra });
export const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => ({ day, open: '09:00', close: '17:00' }));
export const SIX = ['Haircut', 'Skin Fade', 'Beard Trim', 'Kids Haircut', 'Line Up', 'Hot Towel Shave'];

export interface SiteOpts { sel?: string[]; seed?: number; area?: string; address?: string; shopName?: string; stamp?: boolean; searchPages?: boolean }
type Kind = 'web' | 'ios' | 'preV2';
export interface SiteSpec { kind: Kind; services: string[] }
export const WEB_SIX: SiteSpec = { kind: 'web', services: SIX };
export const WEB_THREE: SiteSpec = { kind: 'web', services: ['Haircut', 'Skin Fade', 'Beard Trim'] };
export const IOS_SIX: SiteSpec = { kind: 'ios', services: SIX };
export const PRE_V2_SIX: SiteSpec = { kind: 'preV2', services: SIX };

/** A site of the given spec. The stamp is NOT added unless `stamp` is true (default false); use stampedSite for the stamped one. */
export function plainSite(spec: SiteSpec, o: SiteOpts = {}): WebsiteData {
  const area = o.area ?? 'Brooklyn, NY';
  const address = o.address ?? (area ? `1 Main St, ${area} 11201` : '');
  const d = {
    shopName: o.shopName ?? 'Fresh Cuts', area, phone: '(512) 555-0100', bookingUrl: 'https://book.example.com/fresh', template: 'luxe',
    hero: { heading: 'Fresh Cuts', tagline: '', imageUrl: '' }, about: { heading: 'About', description: [], imageUrl: '' },
    services: spec.services.map((t) => svc(t)), gallery: [], hours: WEEK,
    contact: { address, email: '' }, pages: { order: [], hidden: [] },
    extraPages: { on: ['faq', 'first-visit'], serviceGuides: true, seed: o.seed ?? 7, ...(o.searchPages ? { searchPages: true } : {}), ...(o.sel ? { guidesSel: o.sel } : {}) },
    ...(spec.kind === 'web' ? { source: 'web-app' } : {}),
  } as unknown as WebsiteData;
  if (spec.kind === 'preV2') delete (d as { extraPages?: unknown }).extraPages;
  if (o.stamp) (d as { seoGuides?: unknown }).seoGuides = { v: 1, seed: o.seed ?? 7 };
  return d;
}
export const stampedSite = (spec: SiteSpec, o: SiteOpts = {}): WebsiteData => plainSite(spec, { ...o, stamp: true });
