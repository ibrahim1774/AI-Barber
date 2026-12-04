// The admin's one-line reading of a web site owner answer (lib/siteOwners.ts getWebOwner / setWebOwner), shared by the
// terminal (lib/admin/cli.ts printOwner) and the admin page (components/AdminAppSites.tsx). Pure, no imports at run
// time, so the browser bundle can use it.
//
// H27 review round 2: set-web-owner answers ok with a `detail` when the email is stored to be claimed because the
// account was made by the server without proof of its email (EMAIL_PROOF_FOR_CLAIM=1). "Sign in with a confirmed email"
// is wrong there (it is confirmed, and signing in never claims the row), so that answer shows its detail instead.
// Review round 3: only that answer, marked `code: 'email-unproven'` (never set with the switch off). Every other answer
// prints exactly as at b2692669, which ignored `detail` on an ok answer: an unconfirmed account's answer has carried a
// detail since before this item, and it keeps the sign-in line.
// Review round 4: the web-owner lookup (getWebOwner) marks its answer the same way, with the same detail, so a lookup
// shows the same reason as set-web-owner (switch on only).
import type { WebOwnerView } from '../siteOwners.js';

export function webOwnerText(r: Pick<WebOwnerView, 'slug' | 'owner' | 'detail' | 'code'>, opts: { since?: boolean } = {}): string {
  const o = r.owner;
  if (!o) return `${r.slug}: no owner yet (the interim rule applies).`;
  if (o.userId) return `${r.slug}: owned by ${o.email || o.userId} (${o.source}${opts.since && o.since ? `, since ${o.since}` : ''}).`;
  if (r.code === 'email-unproven' && r.detail) return `${r.slug}: waiting for ${o.claimEmail} (${o.source}); ${r.detail}.`;
  return `${r.slug}: waiting for ${o.claimEmail} to sign in with a confirmed email (${o.source}).`;
}
