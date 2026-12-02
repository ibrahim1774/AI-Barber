// The admin's one-line reading of a web site owner answer (lib/siteOwners.ts getWebOwner / setWebOwner), shared by the
// terminal (lib/admin/cli.ts printOwner) and the admin page (components/AdminAppSites.tsx). Pure, no imports at run
// time, so the browser bundle can use it.
//
// H27 review round 2: set-web-owner answers ok with a `detail` when the email is stored to be claimed although an
// account with that email exists (unconfirmed, or made by the server without proof of its email). That detail says what
// has to happen next; for the unproven case "sign in with a confirmed email" is wrong (it is confirmed, and signing in
// never claims the row), so a waiting row with a detail shows the detail instead of that line.
import type { WebOwnerView } from '../siteOwners.js';

export function webOwnerText(r: Pick<WebOwnerView, 'slug' | 'owner' | 'detail'>, opts: { since?: boolean } = {}): string {
  const o = r.owner;
  if (!o) return withDetail(`${r.slug}: no owner yet (the interim rule applies).`, r.detail);
  if (o.userId) return withDetail(`${r.slug}: owned by ${o.email || o.userId} (${o.source}${opts.since && o.since ? `, since ${o.since}` : ''}).`, r.detail);
  if (r.detail) return `${r.slug}: waiting for ${o.claimEmail} (${o.source}); ${r.detail}.`;
  return `${r.slug}: waiting for ${o.claimEmail} to sign in with a confirmed email (${o.source}).`;
}

const withDetail = (line: string, detail: string | undefined): string => (detail ? `${line} ${detail}.` : line);
