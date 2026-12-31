// Reads and writes of web_app_entitlements that name its price_group column (migration 034). On a database without that column they work without
// it, so a missing migration can never break /me, the billing portal or the storing of a paid plan. Every other error is thrown as it was.
import { sbRest } from './webAppServer.js';

/** PostgREST / Postgres "no such column", about price_group only (42703 on a read, PGRST204 on a write). */
export function lacksPriceGroupColumn(e: any): boolean {
  return (e?.code === '42703' || e?.code === 'PGRST204') && /price_group/.test(String(e?.pgDetails ?? ''));
}
const warn = () => console.error('[web-app] web_app_entitlements.price_group is missing (migration 034 is not applied to this database): continuing without it');

/** GET of entitlement rows with price_group added to `select`; `rest` is what follows the select list (e.g. '&order=...'). */
export async function readRowsWithPriceGroup(query: string, select: string, rest = ''): Promise<any[]> {
  const path = (cols: string) => `web_app_entitlements?${query}&select=${cols}${rest}`;
  try { return (await sbRest(path(`${select},price_group`))) ?? []; }
  catch (e) {
    if (!lacksPriceGroupColumn(e)) throw e;
    warn();
    return (await sbRest(path(select))) ?? [];
  }
}

/** Upsert of one entitlement row built by rowFromSubscription. */
export async function upsertEntitlement(row: Record<string, unknown>): Promise<void> {
  const put = (body: Record<string, unknown>) => sbRest('web_app_entitlements?on_conflict=stripe_subscription_id', { method: 'POST', body, prefer: 'resolution=merge-duplicates,return=minimal' });
  try { await put(row); }
  catch (e) {
    if (!('price_group' in row) || !lacksPriceGroupColumn(e)) throw e;
    warn();
    const { price_group: _none, ...without } = row;
    await put(without);
  }
}
