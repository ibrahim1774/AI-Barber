import React, { useEffect, useState } from 'react';
import { Loader2, ArrowRight, Check, AlertCircle, Sparkles } from 'lucide-react';
import { SiteInstance } from '../types';
import { authHeaders } from '../services/checkoutClient';
import { readRecoverAnswer, RECOVER_INTRO } from '../lib/recoverPage';

interface RecoverPageProps {
  // Called with the recovered SiteInstance + the customer's email.
  // App.tsx sets activeSite + opens the AuthModal in signup mode
  // with the email pre-filled — handleAuthSuccess then upserts the
  // recovered SiteInstance into Supabase under the new user.id.
  // toAccount (RECOVER_SITE_V2 email answers only): the signed-in account asked, so App.tsx adds the site to it.
  onRecovered: (siteInstance: SiteInstance, customerEmail: string | null, toAccount: boolean) => void;
  // RECOVER_SITE_V2: the server wants a signed-in account first (lib/recoverPage.ts). App.tsx opens sign-in.
  onSignInNeeded?: (email: string | null) => void;
  // Bumped by App.tsx after that sign-in: look the site up again, now with the session.
  retrySignal?: number;
}

const SANS = '"Manrope", "Inter", system-ui, sans-serif';
const SERIF = '"Instrument Serif", "Times New Roman", Georgia, serif';
const GOLD = '#f4a100';
const BG = '#0a0a0a';

export const RecoverPage: React.FC<RecoverPageProps> = ({ onRecovered, onSignInNeeded, retrySignal = 0 }) => {
  const [email, setEmail] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [mode, setMode] = useState<'email' | 'session'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [foundShop, setFoundShop] = useState<string | null>(null);
  const [foundUrl, setFoundUrl] = useState<string | null>(null);
  // Paid but never published: we're about to hand off to the deploy
  // path. Keeps the button busy through the redirect so nobody
  // double-submits into two deploys.
  const [finishing, setFinishing] = useState(false);
  // The found site goes straight into the signed-in account (no sign-up form).
  const [foundToAccount, setFoundToAccount] = useState(false);

  const lookUp = async () => {
    setError(null);
    setFoundShop(null);
    setFoundUrl(null);
    setFoundToAccount(false);

    const payload: Record<string, string> =
      mode === 'email'
        ? { email: email.trim() }
        : { sessionId: sessionId.trim() };

    if ((mode === 'email' && !payload.email) || (mode === 'session' && !payload.sessionId)) {
      setError('Please fill in the field above.');
      return;
    }

    setBusy(true);
    try {
      // Signed in? Send the session: with RECOVER_SITE_V2 on, the server answers an email lookup only for
      // the signed-in account whose confirmed email it is (it shows its own sign-in message otherwise).
      const resp = await fetch('/api/recover-site', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      const answer = readRecoverAnswer(resp.ok, resp.status, data, payload.email || null);
      if (answer.kind === 'sign-in' || answer.kind === 'error') {
        setError(answer.error);
        // RECOVER_SITE_V2: sign in with the checkout email, then App.tsx bumps retrySignal and we look again.
        if (answer.kind === 'sign-in') onSignInNeeded?.(payload.email || null);
        return;
      }
      // Paid, but the site was never built — the buyer's browser never
      // made it back from Stripe to run the deploy. Replay that exact
      // path: drop the pending payload where it expects to find it and
      // load the return URL. App.tsx then verifies the session, builds
      // the site and publishes it, same as a normal checkout.
      if (answer.kind === 'replay') {
        setFoundShop(answer.shop);
        setFinishing(true);
        try {
          localStorage.setItem('pendingSite', JSON.stringify(answer.pendingSite));
        } catch {
          setError(
            'Your browser is blocking local storage, so we cannot finish publishing here. ' +
            'Try again in a normal (non-private) window, or email support@davoxa.com.'
          );
          setFinishing(false);
          return;
        }
        const planParam = answer.plan ? `&plan=${encodeURIComponent(answer.plan)}` : '';
        window.location.href = `/?stripe_session=${encodeURIComponent(answer.sessionId)}${planParam}`;
        return;
      }

      // Show the found-site confirmation briefly, then hand off to
      // the parent (which opens the signup modal, or adds the site to
      // the signed-in account when toAccount).
      setFoundShop(answer.shop);
      setFoundUrl(answer.url);
      setFoundToAccount(answer.toAccount);
      // 800ms of dwell so the visitor sees "we found it!" before the
      // modal pops — feels like a confirmation, not a jarring jump.
      setTimeout(() => {
        onRecovered(answer.siteInstance as SiteInstance, answer.customerEmail, answer.toAccount);
      }, 800);
    } catch (err: any) {
      setError(err?.message || 'Network error. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void lookUp();
  };

  // After the sign-in that a RECOVER_SITE_V2 refusal opened: the same lookup again, with the session.
  useEffect(() => {
    if (retrySignal > 0) void lookUp();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retrySignal]);

  return (
    <div
      className="min-h-screen flex items-center justify-center px-5 md:px-8 py-12"
      style={{ background: BG, color: 'white', fontFamily: SANS }}
    >
      <div className="w-full max-w-md">
        <div className="text-center mb-7">
          <div
            className="inline-flex items-center gap-1.5 px-2.5 py-1 mb-4"
            style={{ background: 'rgba(244,161,0,0.12)', border: `1px solid rgba(244,161,0,0.35)` }}
          >
            <Sparkles size={11} style={{ color: GOLD }} />
            <span className="text-[10px] font-bold uppercase tracking-[0.22em]" style={{ color: GOLD }}>
              Recover your paid site
            </span>
          </div>
          <h1
            className="text-3xl md:text-4xl font-black tracking-tight leading-[1.05] mb-2"
            style={{ color: 'white', letterSpacing: '-0.02em' }}
          >
            Already paid?{' '}
            <span style={{ fontFamily: SERIF, fontStyle: 'italic', fontWeight: 400, color: GOLD }}>
              Find your site.
            </span>
          </h1>
          <p className="text-[13px] md:text-[14px]" style={{ color: 'rgba(255,255,255,0.6)' }}>
            {RECOVER_INTRO}
          </p>
        </div>

        {/* Mode toggle */}
        <div
          className="grid grid-cols-2 gap-1 p-1 mb-4 rounded-md"
          style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}
        >
          {([
            { key: 'email', label: 'Use email' },
            { key: 'session', label: 'Use Stripe receipt ID' },
          ] as const).map(opt => {
            const active = mode === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => { setMode(opt.key); setError(null); }}
                className="py-2 px-2 text-center transition-all rounded"
                style={{
                  background: active ? GOLD : 'transparent',
                  color: active ? '#0a0a0a' : 'rgba(255,255,255,0.7)',
                  fontFamily: 'inherit',
                }}
              >
                <span className="text-[10px] font-black uppercase tracking-[0.18em]">{opt.label}</span>
              </button>
            );
          })}
        </div>

        <form onSubmit={submit} className="space-y-3">
          {mode === 'email' ? (
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-[0.22em] mb-2" style={{ color: 'rgba(255,255,255,0.55)' }}>
                Email used at checkout
              </label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
                disabled={busy}
                className="w-full px-4 py-3 bg-transparent text-white placeholder-white/30 text-[14px] outline-none transition-colors"
                style={{
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '4px',
                  fontFamily: 'inherit',
                }}
              />
            </div>
          ) : (
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-[0.22em] mb-2" style={{ color: 'rgba(255,255,255,0.55)' }}>
                Stripe session ID
              </label>
              <input
                type="text"
                value={sessionId}
                onChange={e => setSessionId(e.target.value)}
                placeholder="cs_live_…"
                required
                disabled={busy}
                spellCheck={false}
                className="w-full px-4 py-3 bg-transparent text-white placeholder-white/30 text-[13px] outline-none transition-colors font-mono"
                style={{
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '4px',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                }}
              />
              <p className="mt-1.5 text-[11px]" style={{ color: 'rgba(255,255,255,0.4)' }}>
                Find this in your Stripe receipt email — starts with <code>cs_</code>.
              </p>
            </div>
          )}

          {error && (
            <div
              className="flex items-start gap-2 p-3 rounded text-[12px]"
              style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', color: '#fca5a5' }}
            >
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {finishing && (
            <div
              className="flex items-start gap-2 p-3 rounded text-[12px]"
              style={{ background: 'rgba(244,161,0,0.08)', border: '1px solid rgba(244,161,0,0.35)', color: '#f8d38a' }}
            >
              <Loader2 size={14} className="shrink-0 mt-0.5 animate-spin" />
              <div>
                <div className="font-bold">Found your payment — {foundShop}</div>
                <div className="mt-0.5 text-white/70">
                  Your site was never published. Publishing it now — this takes about a minute.
                </div>
              </div>
            </div>
          )}

          {foundShop && foundUrl && (
            <div
              className="flex items-start gap-2 p-3 rounded text-[12px]"
              style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.35)', color: '#86efac' }}
            >
              <Check size={14} className="shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Found it — {foundShop}</div>
                <div className="opacity-80 mt-0.5 break-all">{foundUrl}</div>
                <div className="mt-1.5 text-white/70">{foundToAccount ? 'Adding it to your account…' : 'Opening sign-up to finish linking…'}</div>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy || finishing || !!foundShop}
            className="w-full inline-flex items-center justify-center gap-2 px-7 py-3.5 font-black uppercase tracking-[0.22em] text-[11px] transition disabled:opacity-50"
            style={{
              background: GOLD,
              color: '#0a0a0a',
              border: '1px solid transparent',
              fontFamily: 'inherit',
            }}
          >
            {busy || finishing ? <Loader2 size={14} className="animate-spin" /> : <ArrowRight size={14} />}
            <span>{finishing ? 'Publishing…' : busy ? 'Searching…' : 'Find My Site'}</span>
          </button>
        </form>

        <p className="mt-6 text-center text-[11px]" style={{ color: 'rgba(255,255,255,0.4)' }}>
          Can't find it? Email{' '}
          <a href="mailto:support@davoxa.com" style={{ color: GOLD }}>
            support@davoxa.com
          </a>{' '}
          and we'll finish recovery manually.
        </p>
      </div>
    </div>
  );
};

export default RecoverPage;
