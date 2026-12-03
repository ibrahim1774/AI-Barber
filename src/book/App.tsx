import React, { useEffect, useMemo, useState } from 'react';
import { ApiError, type Api } from './api';
import { DayPicker, TimePicker } from './pickers';
import {
  bookingErrorMessage, buildIcs, NO_WAY_TO_PAY, directionsUrl, rescheduleErrorMessage, sentErrorMessage, eligibleMembers, barberFromSearch, preferredFor, formatMoney, formatWhen, priceWithDeposit, cardRowDetail, paymentRows, CARD_REQUIRED_NOTE, cardOnlyFor, forcedKey, cancelNote, cancelledMoneyNote, manualAmountCents, manualLink, manualMethods,
  METHOD_LABEL, nextStep, parseRoute, payOptions, prevStep, progress, serviceLabel, telUrl,
  tokenFromManageUrl, recallHold, rememberHold, type Step, formatDay, parseCheckout, shouldKeepPolling, resolveIds, CHECKOUT_POLL_MS, type CheckoutReturn, payErrorMessage, finishPaymentTap, manageChangeNote, refundAfterCancel, hasCancelAnswer, rereadOnCancelOpen,
} from './logic';
import type { BookedAppointment, CancelAnswer, ManageResponse, ManualMethod, Member, PayChoice, Service, Shop, ShopResponse, SiteInfo, Slot } from './types';
import { applySite, homeHref, loadSiteSlug } from '../site/site';

/** H152: this tab's sessionStorage (rememberHold / recallHold), or null where the browser refuses it. */
function tabStore(): Storage | null {
  try { return typeof window !== 'undefined' ? window.sessionStorage : null; } catch { return null; }
}

export function App({ api, pathname, search = '', loadSlug = () => loadSiteSlug() }: {
  api: Api; pathname: string; search?: string;
  /** The shop slug on the barber's own site (/book), from its /ab-site.json. */
  loadSlug?: () => Promise<string | null>;
}) {
  const route = useMemo(() => parseRoute(pathname), [pathname]);
  if (route.kind === 'book') return <BookPage api={api} slug={route.slug} loadSlug={loadSlug} search={search} />;
  if (route.kind === 'manage') return <ManagePage api={api} token={route.token} checkout={parseCheckout(search)} />;
  return <Shell><Message title="Page not found" body="Check the link and try again." /></Shell>;
}

/** The shop's name, linking to its site's homepage when it has one. */
function ShopName({ name, site }: { name: string; site?: SiteInfo }) {
  const home = homeHref(site);
  return home ? <a className="home" href={home}>{name}</a> : <>{name}</>;
}

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="wrap">{children}</main>;
}
function Message({ title, body }: { title: string; body?: string }) {
  return <div className="center" role="alert"><h1>{title}</h1>{body && <p className="sub">{body}</p>}</div>;
}
const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
function Avatar({ name, url }: { name: string; url: string | null }) {
  return url ? <img className="avatar" src={url} alt="" /> : <span className="avatar" aria-hidden>{initials(name)}</span>;
}
function Spinner() { return <p className="spin" role="status">Loading…</p>; }

/* ===================== booking flow ===================== */

type Loaded = Extract<ShopResponse, { paused: false }>;

function BookPage({ api, slug, loadSlug, search }: { api: Api; slug: string | null; loadSlug: () => Promise<string | null>; search: string }) {
  const [data, setData] = useState<ShopResponse | null>(null);
  const [error, setError] = useState<'not-found' | 'failed' | null>(null);
  const load = (quiet = false) => {
    // On the barber's own site (/book) the slug comes from the site's config.
    (slug ? Promise.resolve(slug) : loadSlug()).then((s) => {
      if (!s) { setError('not-found'); return; }
      return api.shop(s).then((d) => {
        setData(d);
        applySite(d.site, d.paused ? null : (d as Loaded).shop.accent, 'book');
        if (!d.paused) document.title = `Book at ${(d as Loaded).shop.name}`;
      });
    }).catch((e) => { if (!quiet) setError(e instanceof ApiError && e.status === 404 ? 'not-found' : 'failed'); });
  };
  useEffect(() => { load(); }, [slug]);
  if (error === 'not-found') return <Shell><Message title="Shop not found" body="This booking link isn't active." /></Shell>;
  if (error) return <Shell><Message title="Something went wrong" body="Please refresh and try again." /></Shell>;
  if (!data) return <Shell><Spinner /></Shell>;
  if (data.paused) return <Shell><Message title={data.shop.name} body="Bookings are paused for now — call the shop." /></Shell>;
  return <Shell><Flow api={api} d={data as Loaded} search={search} reload={() => load(true)} /></Shell>;
}

function Flow({ api, d, search = '', reload = () => {} }: { api: Api; d: Loaded; search?: string; reload?: () => void }) {
  const { shop, services, members } = d;
  // ?barber=<uuid> from a team card: only a member of this shop counts, else 'any'.
  const preferred = useMemo(() => barberFromSearch(search, members), [search, members]);
  const tz = shop.timezone;
  const [step, setStep] = useState<Step>('service');
  const [service, setService] = useState<Service | null>(null);
  const [memberId, setMemberId] = useState(preferred);
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [cust, setCust] = useState({ name: '', phone: '', email: '', note: '' });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [alts, setAlts] = useState<Slot[]>([]);
  const [paused, setPaused] = useState(false);
  const [done, setDone] = useState<{ appt: BookedAppointment; method: ManualMethod | null } | null>(null);

  const elig = eligibleMembers(members, service?.id ?? null);
  // A card-required refusal from the server marks this service + barber card-only for the rest of the visit, so the
  // customer is never stuck on options the server will refuse. Keyed by service AND barber (another barber may differ).
  const [forcedCard, setForcedCard] = useState<string[]>([]);
  const cardOnly = !!service && cardOnlyFor(service, memberId, forcedCard.includes(forcedKey(service.id, memberId)));
  const options = payOptions(shop.pay, service ? { ...service, cardOnly } : service);
  // One payment row per manual method, so a shop with several handles always reaches the payment step.
  // Card-only services hide the manual rows (options then has no 'manual').
  const mm = options.includes('manual') ? manualMethods(shop.pay.manual) : [];
  const rowCount = options.filter((o) => o !== 'manual').length + mm.length;
  const ctx = { barberCount: elig.length, payOptionCount: rowCount };
  const go = (s: Step) => { setProblem(null); setAlts([]); setStep(s); };
  const back = () => go(prevStep(step, ctx));
  const pr = progress(step, ctx);

  async function submit(pay: PayChoice, method?: ManualMethod) {
    if (!service || !slot) return;
    setBusy(true); setProblem(null); setAlts([]);
    try {
      // H152: the manage token of the card hold this tab made at this time, if any (only a card retry can get it back).
      const holdToken = pay === 'card' ? recallHold(tabStore(), shop.slug, slot.start) : undefined;
      const r = await api.book({
        slug: shop.slug, serviceId: service.id, memberId: memberId === 'any' ? 'any' : memberId,
        start: slot.start, customer: { name: cust.name.trim(), phone: cust.phone.trim(), email: cust.email.trim() },
        note: cust.note.trim() || undefined, pay, ...(pay === 'manual' && method ? { method } : {}), ...(holdToken ? { holdToken } : {}),
      });
      if (pay === 'card' && r.checkoutUrl) {
        rememberHold(tabStore(), shop.slug, slot.start, r.appointment.manageUrl);
        window.location.assign(r.checkoutUrl); return;
      }
      setDone({ appt: r.appointment, method: pay === 'manual' ? method ?? null : null });
      setStep('confirmed');
    } catch (e) {
      if (!(e instanceof ApiError)) setProblem('Something went wrong. Please try again.');
      else if (e.status === 423) setPaused(true);
      else if (e.status === 409 && e.code === 'slot-taken') {
        setProblem('Sorry, that time was just taken.'); setAlts(e.alternatives);
        if (!e.alternatives.length) setStep('time');
      } else {
        // cardOff / payOtherWay: the server found cards off at Stripe, or opened the other ways to pay for a few minutes.
        const cardOff = e.status === 502 && (e.body?.cardOff === true || e.body?.payOtherWay === true);
        // cardOff: the server found card payments switched off at Stripe: the other ways to pay are open again.
        setProblem(bookingErrorMessage(e, { cardOnly: cardOnly && !cardOff }));
        const key = forcedKey(service.id, memberId);
        if (e.code === 'card-required') {
          setForcedCard((f) => (f.includes(key) ? f : [...f, key]));
          if (!shop.pay.card) reload(); // stale payload (card is off now): fetch the current options
          setStep('payment');
        } else if (cardOff) {
          setForcedCard((f) => f.filter((k) => k !== key)); // the reloaded payload decides again
          reload(); setStep('payment');
        } else if (e.status === 400 && e.field === 'pay') {
          // The server refused this way to pay for this barber (e.g. their own price is under the card minimum): start the
          // payment step over with everything the payload allows.
          setForcedCard((f) => f.filter((k) => k !== key));
          setStep('payment');
        } else if (e.status === 400) setStep(e.field === 'method' ? 'payment' : 'details');
      }
    } finally { setBusy(false); }
  }

  if (paused) return <Message title={shop.name} body="Bookings are paused for now — call the shop." />;
  if (step === 'confirmed' && done) return <Confirmation api={api} shop={shop} appt={done.appt} method={done.method} />;

  const header = (
    <>
      <h1><ShopName name={shop.name} site={d.site} /></h1>
      {shop.address && <p className="sub">{shop.address}</p>}
    </>
  );
  const topbar = step !== 'service' && (
    <div className="top">
      <button className="back" onClick={back} aria-label="Back">‹ Back</button>
      <div className="bar" role="progressbar" aria-valuemin={1} aria-valuemax={pr.total} aria-valuenow={pr.index}><i style={{ width: `${(pr.index / pr.total) * 100}%` }} /></div>
    </div>
  );
  // A card-only shop can't take this service online (its charge is under the card minimum).
  const shown = problem ?? (step === 'details' && options.length === 0 ? NO_WAY_TO_PAY : null);
  const altsBlock = shown && (
    <div className="note warn" role="alert">
      <p style={{ margin: 0 }}>{shown}</p>
      {alts.length > 0 && <>
        <p className="sub">Next free times:</p>
        <div className="times">
          {alts.map((a) => <button key={a.start + a.memberId} className="time" onClick={() => { setSlot(a); setMemberId(memberId === 'any' ? 'any' : a.memberId); go('details'); }}>{formatDay(a.start, tz)}<br />{formatWhen(a.start, tz).split(' at ')[1]}</button>)}
        </div>
        <button className="btn ghost" onClick={() => go('day')}>Pick another day</button>
      </>}
    </div>
  );

  return (
    <div>
      {header}{topbar}
      {step === 'service' && <>
        <h2>Choose a service</h2>
        {services.map((s) => (
          <button key={s.id} className="row" onClick={() => {
            setService(s); setSlot(null); setDate(null);
            const e = eligibleMembers(members, s.id);
            const who = preferredFor(preferred, members, s.id);
            setMemberId(who);
            setStep(who !== 'any' || e.length <= 1 ? 'day' : 'barber');
          }}>
            <span className="grow"><div className="t">{s.name}</div><div className="m">{serviceLabel(s, shop.pay.card)}</div>{s.description && <div className="m">{s.description}</div>}</span>
            <span aria-hidden>›</span>
          </button>
        ))}
      </>}
      {step === 'barber' && <>
        <h2>Choose a barber</h2>
        <button className="row" onClick={() => { setMemberId('any'); go('day'); }}><span className="avatar" aria-hidden>★</span><span className="grow"><div className="t">Any available</div><div className="m">First free barber</div></span></button>
        {elig.map((m: Member) => (
          <button key={m.id} className="row" onClick={() => { setMemberId(m.id); go('day'); }}>
            <Avatar name={m.name} url={m.photoUrl} /><span className="grow"><div className="t">{m.name}</div>{m.bio && <div className="m">{m.bio}</div>}</span>
          </button>
        ))}
      </>}
      {step === 'day' && service && <>
        <h2>Pick a day</h2>
        <DayPicker api={api} slug={shop.slug} serviceId={service.id} memberId={memberId} tz={tz} selected={date} onPick={(dt) => { setDate(dt); go('time'); }} />
      </>}
      {step === 'time' && service && date && <>
        <h2>Pick a time</h2>
        <TimePicker api={api} slug={shop.slug} serviceId={service.id} memberId={memberId} tz={tz} date={date} onPick={(s) => { setSlot(s); go('details'); }} />
      </>}
      {step === 'details' && service && slot && <>
        <h2>Your details</h2>
        <Summary service={service} slot={slot} tz={tz} members={members} memberId={memberId} cardOn={shop.pay.card} />
        {cardOnly && options.includes('card') && <p className="note" role="status">{CARD_REQUIRED_NOTE}</p>}
        {options.length > 0 && <DetailsForm cust={cust} setCust={setCust} busy={busy}
          submitLabel={ctx.payOptionCount > 1 ? 'Continue' : options[0] === 'card' ? 'Continue to payment' : 'Book'}
          onSubmit={() => { ctx.payOptionCount > 1 ? go('payment') : submit(options[0], options[0] === 'manual' ? mm[0] : undefined); }} />}
        {altsBlock}
      </>}
      {step === 'payment' && service && slot && <>
        <h2>How would you like to pay?</h2>
        <Summary service={service} slot={slot} tz={tz} members={members} memberId={memberId} cardOn={shop.pay.card} />
        {options.includes('shop') && <button className="row" disabled={busy} onClick={() => submit('shop')}><span className="grow"><div className="t">Pay in shop</div><div className="m">Settle up at your appointment</div></span></button>}
        {options.includes('card') && <button className="row" disabled={busy} onClick={() => submit('card')}><span className="grow"><div className="t">Pay online by card</div><div className="m">{cardRowDetail(service, shop.pay.card)}</div></span></button>}
        {options.includes('manual') && manualMethods(shop.pay.manual).map((m) => <button key={m} className="row" disabled={busy} onClick={() => submit('manual', m)}><span className="grow"><div className="t">{METHOD_LABEL[m]}</div><div className="m">Book now, then send payment</div></span></button>)}
        {busy && <Spinner />}
        {altsBlock}
      </>}
      {problem && !['details', 'payment'].includes(step) && <p className="err" role="alert">{problem}</p>}
    </div>
  );
}

function Summary({ service, slot, tz, members, memberId, cardOn }: { service: Service; slot: Slot; tz: string; members: Member[]; memberId: string; cardOn: boolean }) {
  const m = members.find((x) => x.id === (memberId === 'any' ? slot.memberId : memberId));
  return (
    <div className="summary">
      <div><span>Service</span><span>{service.name} · {priceWithDeposit(service, cardOn)}</span></div>
      <div><span>When</span><span>{formatWhen(slot.start, tz)}</span></div>
      {m && <div><span>Barber</span><span>{m.name}</span></div>}
    </div>
  );
}

function DetailsForm({ cust, setCust, onSubmit, submitLabel, busy }: {
  cust: { name: string; phone: string; email: string; note: string };
  setCust: (c: any) => void; onSubmit: () => void; submitLabel: string; busy: boolean;
}) {
  const [tried, setTried] = useState(false);
  const bad = {
    name: cust.name.trim().length < 2,
    phone: cust.phone.replace(/\D/g, '').length < 7,
    email: !/^\S+@\S+\.\S+$/.test(cust.email.trim()),
  };
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setCust({ ...cust, [k]: e.target.value });
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (!bad.name && !bad.phone && !bad.email) onSubmit(); }}>
      <label htmlFor="n">Name</label>
      <input id="n" autoComplete="name" value={cust.name} onChange={set('name')} aria-invalid={tried && bad.name} required />
      <label htmlFor="p">Phone</label>
      <input id="p" type="tel" autoComplete="tel" inputMode="tel" value={cust.phone} onChange={set('phone')} aria-invalid={tried && bad.phone} required />
      <label htmlFor="e">Email</label>
      <input id="e" type="email" autoComplete="email" value={cust.email} onChange={set('email')} aria-invalid={tried && bad.email} required />
      <label htmlFor="o">Note (optional)</label>
      <textarea id="o" rows={2} value={cust.note} onChange={set('note')} />
      {tried && (bad.name || bad.phone || bad.email) && <p className="err" role="alert">Please fill in your name, phone and a valid email.</p>}
      <button className="btn" type="submit" disabled={busy}>{busy ? 'Booking…' : submitLabel}</button>
    </form>
  );
}

/* ===================== confirmation ===================== */

function downloadIcs(a: { id: string; start: string; end: string; summary: string; location?: string | null }) {
  const blob = new Blob([buildIcs(a)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const el = document.createElement('a');
  el.href = url; el.download = 'appointment.ics';
  document.body.appendChild(el); el.click(); el.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Confirmation({ api, shop, appt, method }: { api: Api; shop: Shop; appt: BookedAppointment; method: ManualMethod | null }) {
  const tz = shop.timezone;
  const token = tokenFromManageUrl(appt.manageUrl);
  const amount = manualAmountCents(appt.priceCents, appt.depositCents);
  return (
    <div className="center">
      <div className="check" aria-hidden>✓</div>
      <h1>You're booked</h1>
      <div className="summary" style={{ textAlign: 'left' }}>
        <div><span>Service</span><span>{appt.serviceName}</span></div>
        <div><span>When</span><span>{formatWhen(appt.start, tz)}</span></div>
        <div><span>Barber</span><span>{appt.memberName}</span></div>
        {shop.address && <div><span>Where</span><span>{shop.address}</span></div>}
      </div>
      {method && shop.pay.manual[method] && <ManualPay api={api} shop={shop} method={method} token={token} cents={amount} note={`${appt.serviceName} ${formatDay(appt.start, tz)}`} />}
      <button className="btn" onClick={() => downloadIcs({ id: appt.id, start: appt.start, end: appt.end, summary: `${appt.serviceName} at ${shop.name}`, location: shop.address })}>Add to calendar</button>
      {shop.address && <a className="btn ghost" href={directionsUrl(shop.address)} target="_blank" rel="noopener">Get directions</a>}
      <a className="btn ghost" href={appt.manageUrl}>Manage booking</a>
      <p className="sub">We emailed you a confirmation with this link.</p>
    </div>
  );
}

function ManualPay({ api, shop, method, token, cents, note }: { api: Api; shop: Shop; method: ManualMethod; token: string; cents: number | null; note: string }) {
  const [sent, setSent] = useState(false);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function mark() {
    setErr(null);
    try { await api.sent(token, method); setSent(true); }
    catch (e) { setErr(sentErrorMessage(e instanceof ApiError ? e : null)); }
  }
  if (sent) return <div className="note" role="status">Thanks! {shop.name} will confirm your {METHOD_LABEL[method]} payment.</div>;
  const handle = shop.pay.manual[method]!;
  const link = manualLink(method, handle, cents, note);
  return (
    <div className="note" style={{ textAlign: 'left' }}>
      <strong>Send payment{cents ? ` of ${formatMoney(cents)}` : ''}</strong>
      {link
        ? <a className="btn ghost" href={link} target="_blank" rel="noopener">Pay with {METHOD_LABEL[method]}</a>
        : <button className="btn ghost" onClick={() => { navigator.clipboard?.writeText(handle).catch(() => {}); setCopied(true); }}>
            {copied ? `Copied ${handle}` : `${METHOD_LABEL[method]}: ${handle} (tap to copy)`}
          </button>}
      <button className="btn" onClick={mark}>I've sent it</button>
      {err && <p className="err" role="alert">{err}</p>}
    </div>
  );
}

/* ===================== manage ===================== */

function ManagePage({ api, token, checkout }: { api: Api; token: string; checkout: CheckoutReturn }) {
  const [data, setData] = useState<ManageResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'view' | 'cancel' | 'reschedule' | 'cancelled'>('view');
  const [refund, setRefund] = useState(0);
  const load = () => api.manage(token).then((d) => { setData(d); applySite(d.site, null, null); }).catch((e) => setError(e instanceof ApiError && e.status === 404 ? 'not-found' : 'failed'));
  useEffect(() => { load(); }, [token]);
  // After Stripe success the webhook may lag: re-fetch every 3 s, up to 30 s.
  const [gaveUp, setGaveUp] = useState(false);
  const status = data?.appointment.paymentStatus;
  useEffect(() => {
    if (checkout !== 'success' || !data) return;
    if (!shouldKeepPolling(status!, 0)) return;
    const t0 = Date.now();
    const id = setInterval(() => {
      if (Date.now() - t0 >= 30000) { clearInterval(id); setGaveUp(true); return; }
      api.manage(token).then(setData).catch(() => {});
    }, CHECKOUT_POLL_MS);
    return () => clearInterval(id);
  }, [checkout, !!data, status]);

  if (error === 'not-found') return <Shell><Message title="Booking not found" body="This manage link isn't valid." /></Shell>;
  if (error) return <Shell><Message title="Something went wrong" body="Please refresh and try again." /></Shell>;
  if (!data) return <Shell><Spinner /></Shell>;
  const a = data.appointment, tz = a.shop.timezone;
  const live = a.status === 'booked';
  // Cancelled after the cutoff: the deposit was kept (or, if a refund went out, how much). Nothing paid, nothing said.
  const movedNote = cancelledMoneyNote({ amountRefundedCents: a.amountRefundedCents ?? 0, keptNote: a.keptNote, refundPendingCents: a.refundPendingCents });

  return (
    <Shell>
      <h1><ShopName name={a.shop.name} site={data.site} /></h1>
      {checkout === 'success' && mode === 'view' && (status === 'awaiting' && !gaveUp
        ? <div className="note" role="status"><strong>Confirming your payment…</strong></div>
        : status === 'awaiting'
          ? <div className="note" role="status"><strong>Payment received.</strong> It may take a moment to show up here.</div>
          : <div className="note" role="status"><strong>Payment received.</strong> Thank you!</div>)}
      {checkout === 'cancelled' && mode === 'view' && status === 'awaiting' && live &&
        <div className="note warn" role="status">Payment wasn't completed. This time is held for 30 minutes, then released.</div>}
      {mode === 'cancelled' && <div className="note" role="status"><strong>Booking cancelled.</strong>{refund > 0 ? <> {formatMoney(refund)} will be refunded to your card.</> : movedNote && <> {movedNote}</>}</div>}
      {mode !== 'cancelled' && !live && a.status === 'cancelled' && movedNote && <div className="note" role="status">{movedNote}</div>}
      {mode === 'view' || mode === 'cancelled' ? <>
        <div className="summary">
          <div><span>Status</span><span>{mode === 'cancelled' ? 'cancelled' : a.status}</span></div>
          <div><span>Service</span><span>{a.serviceName}</span></div>
          <div><span>When</span><span>{formatWhen(a.start, tz)}</span></div>
          <div><span>Barber</span><span>{a.memberName}</span></div>
          {a.priceCents != null && <div><span>Price</span><span>{formatMoney(a.priceCents)}</span></div>}
          {paymentRows({ status: mode === 'cancelled' ? 'cancelled' : a.status, paymentStatus: a.paymentStatus, priceCents: a.priceCents, amountPaidCents: a.amountPaidCents, amountRefundedCents: a.amountRefundedCents })
            .map(([k, v]) => <div key={k}><span>{k}</span><span>{v}</span></div>)}
          {a.shop.address && <div><span>Where</span><span>{a.shop.address}</span></div>}
        </div>
        {mode === 'view' && live && <>
          {data.canPay && checkout !== 'success' && <FinishPayment api={api} token={token} onChanged={load} />}
          <button className="btn" onClick={() => downloadIcs({ id: a.id, start: a.start, end: a.end, summary: `${a.serviceName} at ${a.shop.name}`, location: a.shop.address })}>Add to calendar</button>
          {a.shop.address && <a className="btn ghost" href={directionsUrl(a.shop.address)} target="_blank" rel="noopener">Get directions</a>}
          {data.canReschedule && <button className="btn ghost" onClick={() => setMode('reschedule')}>Reschedule</button>}
          {/* H53 (server switch BOOK_CANCEL_ANSWER): read again as the cancel step opens, so its refund line is not from a read made before the cutoff. */}
          {data.canCancel && <button className="btn danger" onClick={() => { setMode('cancel'); if (rereadOnCancelOpen(data)) api.manage(token).then(setData).catch(() => {}); }}>Cancel booking</button>}
          {manageChangeNote(data) === 'too-close' && <p className="note">It's too close to your appointment to change it online.{a.shop.phone && <> Please <a href={telUrl(a.shop.phone)} style={{ color: 'var(--accent)' }}>call the shop</a>.</>}</p>}
          {manageChangeNote(data) === 'reschedule-unavailable' && <p className="note">Rescheduling isn't available online. {a.shop.phone && <>Please <a href={telUrl(a.shop.phone)} style={{ color: 'var(--accent)' }}>call the shop</a>.</>}</p>}
        </>}
      </> : null}
      {mode === 'cancel' && <CancelConfirm api={api} token={token} refundCents={data.refundCentsIfCancelled} paidCents={data.appointment.amountPaidCents}
        onBack={() => setMode('view')} onDone={(answer) => {
          // H53 (server switch BOOK_CANCEL_ANSWER): what the cancel answered (refundedCents, and the appointment with its kept
          // sentence), never the earlier read. An answer without refundedCents (switch off, older server): as before.
          setRefund(refundAfterCancel(answer, data.refundCentsIfCancelled));
          if (hasCancelAnswer(answer) && answer.appointment) setData({ ...data, appointment: answer.appointment });
          setMode('cancelled'); api.manage(token).then(setData).catch(() => {});
        }}
        onTooLate={() => { setMode('view'); load(); }} />}
      {mode === 'reschedule' && <Reschedule api={api} token={token} data={data} onBack={() => setMode('view')} onDone={() => { setMode('view'); load(); }} />}
    </Shell>
  );
}

/** H155: back to the open payment page of an unpaid card booking. */
function FinishPayment({ api, token, onChanged }: { api: Api; token: string; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <button className="btn" disabled={busy} onClick={() => {
        setErr(null);
        void finishPaymentTap({
          pay: () => api.pay(token),
          go: (url) => window.location.assign(url),
          setBusy,
          failed: (e) => {
            const ae = e instanceof ApiError ? e : null;
            setErr(payErrorMessage(ae));
            if (ae?.status === 409 && ae.code !== 'checkout-expired') onChanged();
          },
        });
      }}>{busy ? 'Opening payment…' : 'Finish payment'}</button>
      {err && <p className="err" role="alert">{err}</p>}
    </>
  );
}

function CancelConfirm({ api, token, refundCents, paidCents, onBack, onDone, onTooLate }: {
  api: Api; token: string; refundCents: number; paidCents: number; onBack: () => void; onDone: (answer: CancelAnswer | undefined) => void; onTooLate: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div>
      <h2>Cancel this booking?</h2>
      {cancelNote(refundCents, paidCents) && <p className="note">{cancelNote(refundCents, paidCents)}</p>}
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn danger" disabled={busy} onClick={async () => {
        setBusy(true); setErr(null);
        try { onDone(await api.cancel(token)); }
        catch (e) { if (e instanceof ApiError && e.status === 403) onTooLate(); else setErr('Could not cancel. Please try again.'); }
        finally { setBusy(false); }
      }}>{busy ? 'Cancelling…' : 'Yes, cancel booking'}</button>
      <button className="btn ghost" onClick={onBack}>Keep booking</button>
    </div>
  );
}

function Reschedule({ api, token, data, onBack, onDone }: { api: Api; token: string; data: ManageResponse; onBack: () => void; onDone: () => void }) {
  const a = data.appointment, tz = a.shop.timezone;
  const [info, setInfo] = useState<{ serviceId: string; memberId: string } | null | 'unavailable'>(null);
  const [date, setDate] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [alts, setAlts] = useState<Slot[]>([]);
  const [busy, setBusy] = useState(false);
  const [shopData, setShopData] = useState<Loaded | null>(null);

  // Ids come from the manage API; name matching against the shop listing is only a fallback.
  useEffect(() => {
    api.shop(a.shop.slug).then((resp) => {
      if (resp.paused) return setInfo('unavailable');
      const s = resp as Loaded;
      const ids = resolveIds(a, s);
      if (!ids) return setInfo('unavailable');
      setShopData(s);
      setInfo(ids);
    }).catch(() => setInfo('unavailable'));
  }, []);

  async function pick(s: Slot) {
    setBusy(true); setProblem(null); setAlts([]);
    try { await api.reschedule(token, s.start, s.memberId); onDone(); }
    catch (e) {
      if (!(e instanceof ApiError)) setProblem('Something went wrong. Please try again.');
      else {
        setProblem(rescheduleErrorMessage(e));
        if (e.status === 409 && e.code === 'slot-taken') setAlts(e.alternatives);
      }
    } finally { setBusy(false); }
  }

  return (
    <div>
      <div className="top"><button className="back" onClick={date ? () => setDate(null) : onBack}>‹ Back</button></div>
      <h2>Reschedule</h2>
      {info === null && <Spinner />}
      {info === 'unavailable' && <p className="note warn">Rescheduling isn't available online. {a.shop.phone && <>Please <a href={telUrl(a.shop.phone)} style={{ color: 'var(--accent)' }}>call the shop</a>.</>}</p>}
      {info && info !== 'unavailable' && shopData && (!date
        ? <DayPicker api={api} slug={a.shop.slug} serviceId={info.serviceId} memberId={info.memberId} tz={tz} selected={null} onPick={setDate} token={token} />
        : <TimePicker api={api} slug={a.shop.slug} serviceId={info.serviceId} memberId={info.memberId} tz={tz} date={date} onPick={pick} token={token} />)}
      {busy && <Spinner />}
      {problem && <div className="note warn" role="alert"><p style={{ margin: 0 }}>{problem}</p>
        {alts.length > 0 && <div className="times" style={{ marginTop: 10 }}>{alts.map((s) => <button key={s.start} className="time" onClick={() => pick(s)}>{formatWhen(s.start, tz).replace(' at ', ' ')}</button>)}</div>}
      </div>}
    </div>
  );
}
