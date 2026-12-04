// The live portal call (livePanelDeps) sends the cancel-one-subscription flow, never the general portal.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { livePanelDeps } from '../../lib/webApp/domainOneClickLive.js';

afterEach(() => vi.unstubAllGlobals());
process.env.SUPABASE_URL ||= 'https://x.supabase.test';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'k';

describe('livePanelDeps.createPortalSession', () => {
  it('posts the exact form: subscription_cancel for the domain sub, redirect back to the domain screen', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ url: 'https://billing.stripe.com/p' }) }));
    vi.stubGlobal('fetch', fetchMock);
    const deps = livePanelDeps((async () => ({ ok: false })) as any);
    const r = await deps.createPortalSession('cus_1', 'https://app.test/app/domain', 'sub_dom');
    expect(r.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as any;
    expect(url).toBe('https://api.stripe.com/v1/billing_portal/sessions');
    expect(init.headers['Stripe-Version']).toBe('2024-06-20');
    expect(Object.fromEntries(new URLSearchParams(init.body))).toEqual({
      customer: 'cus_1',
      return_url: 'https://app.test/app/domain',
      'flow_data[type]': 'subscription_cancel',
      'flow_data[subscription_cancel][subscription]': 'sub_dom',
      'flow_data[after_completion][type]': 'redirect',
      'flow_data[after_completion][redirect][return_url]': 'https://app.test/app/domain',
    });
  });
});

describe('livePanelDeps.setRenewal', () => {
  it('POSTs cancel_at_period_end to the one subscription with an Idempotency-Key', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }));
    vi.stubGlobal('fetch', fetchMock);
    const deps = livePanelDeps((async () => ({ ok: false })) as any);
    await deps.setRenewal!('sub_dom', true, 'k1');
    const [url, init] = fetchMock.mock.calls[0] as any;
    expect(url).toBe('https://api.stripe.com/v1/subscriptions/sub_dom');
    expect(init.method).toBe('POST');
    expect(init.headers['Idempotency-Key']).toBe('k1');
    expect(init.headers['Stripe-Version']).toBe('2024-06-20');
    expect(Object.fromEntries(new URLSearchParams(init.body))).toEqual({ cancel_at_period_end: 'true' });
  });
});

describe('livePanelDeps.openInvoiceUrl (H160)', () => {
  it('GETs the one open invoice of the domain subscription with the domain key and returns its hosted page', async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_domain');
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ data: [{ id: 'in_1', hosted_invoice_url: 'https://invoice.stripe.com/i/x' }] }) }));
    vi.stubGlobal('fetch', fetchMock);
    const deps = livePanelDeps((async () => ({ ok: false })) as any);
    expect(await deps.openInvoiceUrl!('sub_dom')).toBe('https://invoice.stripe.com/i/x');
    const [url, init] = fetchMock.mock.calls[0] as any;
    expect(url).toBe('https://api.stripe.com/v1/invoices?subscription=sub_dom&status=open&limit=1');
    expect(init.method).toBe('GET');
    expect(init.headers.Authorization).toBe('Bearer sk_test_domain');
    vi.unstubAllEnvs();
  });

  it('no open invoice: null; a Stripe error throws (the status then leaves the pay link out)', async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_domain');
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ data: [] }) })));
    expect(await livePanelDeps((async () => ({ ok: false })) as any).openInvoiceUrl!('sub_dom')).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })));
    await expect(livePanelDeps((async () => ({ ok: false })) as any).openInvoiceUrl!('sub_dom')).rejects.toThrow(/500/);
    vi.unstubAllEnvs();
  });
});
