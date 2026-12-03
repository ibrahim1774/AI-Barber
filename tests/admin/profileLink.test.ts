// H178 (2026-12-01 review): any signed-in user could write a Stripe customer id into their own users_profile row, and
// the admin Customers list took that link before the email match, so another payer's legacy plan showed under the
// wrong account. ADMIN_DROP_PROFILE_LINK=1 ignores the link (no server code ever writes it); off = as before.
import { afterEach, describe, expect, it } from 'vitest';
import { vi } from 'vitest';
import { buildCustomerRows, type CustomerSources, type MainData } from '../../lib/admin/customers.js';

const NOW = Date.parse('2026-12-01T00:00:00Z');
const empty = (): MainData => ({ users: [], webEntitlements: [], webCustomers: [], webSites: [], siteOwners: [], iosPurchases: [], iosDomains: [], legacySites: [], usersProfile: [], contacts: [] });
const user = (id: string, email: string) => ({ id, email, created_at: '2026-01-01T00:00:00Z', last_sign_in_at: '2026-11-01T00:00:00Z', identities: [{ provider: 'email', identity_data: { email } }] });
const legacySub = (id: string, cus: string) => ({ id, status: 'active', created: 1_760_000_000, customer: cus, plan: { interval: 'month', product: { name: 'AI Barber Website' } } });

const sources = (main: Partial<MainData>, stripe: any): CustomerSources => ({
  now: NOW, main: { ...empty(), ...main }, stripe, siteUrlOf: async () => null, status: { auth: 'ok' },
} as CustomerSources);

// The stranger set the payer's Stripe customer id on their own profile row.
const forged = () => sources(
  { users: [user('u_att', 'stranger@x.com'), user('u_vic', 'payer@x.com')], usersProfile: [{ id: 'u_att', phone: null, stripe_customer_id: 'cus_vic' }] },
  { customers: [{ id: 'cus_vic', email: 'payer@x.com' }], subs: [legacySub('sub_vic', 'cus_vic')] },
);
// A payer whose Stripe email matches no account at all.
const unmatched = () => sources(
  { users: [user('u_att', 'stranger@x.com')], usersProfile: [{ id: 'u_att', phone: null, stripe_customer_id: 'cus_lone' }] },
  { customers: [{ id: 'cus_lone', email: 'lone@x.com' }], subs: [legacySub('sub_lone', 'cus_lone')] },
);
const row = (rows: any[], key: string) => rows.find((r) => r.key === key);

afterEach(() => vi.unstubAllEnvs());

describe('ADMIN_DROP_PROFILE_LINK off (unset): as before', () => {
  it('the forged profile link wins over the email match (the reported bug, pinned so the switch-off answer is unchanged)', async () => {
    const rows = await buildCustomerRows(forged());
    expect(row(rows, 'main:u_att')).toMatchObject({ stripeCustomerId: 'cus_vic', stripeSubscriptionId: 'sub_vic' });
    expect(row(rows, 'main:u_vic').stripeCustomerId).toBeNull();
  });
});

describe('ADMIN_DROP_PROFILE_LINK=1', () => {
  it('the payer\'s plan shows under the payer (email match); the stranger shows no Stripe customer', async () => {
    vi.stubEnv('ADMIN_DROP_PROFILE_LINK', '1');
    const rows = await buildCustomerRows(forged());
    expect(row(rows, 'main:u_vic')).toMatchObject({ stripeCustomerId: 'cus_vic', stripeSubscriptionId: 'sub_vic' });
    expect(row(rows, 'main:u_att').stripeCustomerId).toBeNull();
  });
  it('a payer with no account match becomes a Stripe-only row instead of joining the stranger', async () => {
    vi.stubEnv('ADMIN_DROP_PROFILE_LINK', '1');
    const rows = await buildCustomerRows(unmatched());
    expect(row(rows, 'main:u_att').stripeCustomerId).toBeNull();
    expect(row(rows, 'main:stripe:cus_lone')).toMatchObject({ userId: null, stripeCustomerId: 'cus_lone' });
  });
  it('the profile row still gives the phone', async () => {
    vi.stubEnv('ADMIN_DROP_PROFILE_LINK', '1');
    const rows = await buildCustomerRows(sources({ users: [user('u1', 'a@x.com')], usersProfile: [{ id: 'u1', phone: '+15125550100', stripe_customer_id: 'cus_z' }] }, { customers: [], subs: [] }));
    expect(row(rows, 'main:u1')).toMatchObject({ phone: '+15125550100', phoneSource: 'profile' });
  });
});
