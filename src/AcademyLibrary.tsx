import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Crown, Download, Library, RefreshCw, ShieldCheck } from 'lucide-react';
import { academyApi, auth, isFlutterwaveLiveUiEnabled } from './lib/api';
import AcademyNavigation from './components/AcademyNavigation';
import './academy-library.css';

type LibraryItem = { id: string; ebook_id: string; title: string; subject: string; question_count: number; source: 'Premium claim' | 'Purchase'; date: string };

const productFrom = (row: any) => Array.isArray(row?.ebook_products) ? row.ebook_products[0] : row?.ebook_products;
const premiumPlans = [
  { months: 1 as const, label: '1 month', price: 1000 },
  { months: 3 as const, label: '3 months', price: 2500 },
  { months: 6 as const, label: '6 months', price: 4500 },
  { months: 12 as const, label: '12 months', price: 7500 },
];

export default function AcademyLibrary() {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [catalog, setCatalog] = useState<any[]>([]);
  const [membership, setMembership] = useState<any>(null);
  const [activePeriod, setActivePeriod] = useState<any>(null);
  const [canClaim, setCanClaim] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [signedIn, setSignedIn] = useState(() => auth.isSignedIn());
  const [premiumDuration, setPremiumDuration] = useState<1 | 3 | 6 | 12>(1);
  const [testCheckoutAvailable, setTestCheckoutAvailable] = useState(false);
  const [liveCheckoutAvailable, setLiveCheckoutAvailable] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [libraryResult, membershipResult, catalogResult] = await Promise.all([
        academyApi.library(), academyApi.membership(), academyApi.catalog('all'),
      ]);
      const purchases = (Array.isArray(libraryResult.purchases) ? libraryResult.purchases : []).map((row: any) => {
        const ebook = productFrom(row);
        return ebook ? { id: row.id, ebook_id: row.ebook_id, title: ebook.title, subject: ebook.subject, question_count: ebook.question_count, source: 'Purchase' as const, date: row.purchased_at } : null;
      }).filter(Boolean);
      const claims = (Array.isArray(libraryResult.premium_claims) ? libraryResult.premium_claims : []).map((row: any) => {
        const ebook = productFrom(row);
        return ebook ? { id: row.id, ebook_id: row.ebook_id, title: ebook.title, subject: ebook.subject, question_count: ebook.question_count, source: 'Premium claim' as const, date: row.claimed_at } : null;
      }).filter(Boolean);
      const unique = new Map<string, LibraryItem>();
      [...claims, ...purchases].forEach((item: any) => { if (!unique.has(item.ebook_id)) unique.set(item.ebook_id, item); });
      setItems(Array.from(unique.values()));
      setCatalog(Array.isArray(catalogResult.ebooks) ? catalogResult.ebooks : []);
      setMembership(membershipResult.membership || null);
      setActivePeriod(membershipResult.active_period || null);
      setCanClaim(membershipResult.can_claim_ebook === true);
      setSignedIn(true);
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Your library could not be loaded.';
      setError(reason);
      setSignedIn(auth.isSignedIn());
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    let active = true;
    academyApi.checkoutStatus()
      .then((result) => { if (active) { setTestCheckoutAvailable(result?.test_checkout_available === true); setLiveCheckoutAvailable(result?.live_checkout_available === true); } })
      .catch(() => { if (active) setTestCheckoutAvailable(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reference = params.get('reference');
    if (params.get('academy_payment') !== '1' || !reference) return;
    if (!auth.isSignedIn()) {
      setError('Sign in with the same EDUKEN account used at checkout, then reopen this page to verify your payment.');
      return;
    }
    let active = true;
    setBusyId('payment-verification');
    setError('');
    academyApi.verifyCheckout(reference).then(async (result: any) => {
      if (!active) return;
      if (result?.paid) {
        await refresh();
        if (!active) return;
        setMessage('Payment confirmed. Your Academy purchase or Premium membership is now active.');
        window.history.replaceState({}, document.title, '/my-library');
      } else {
        setMessage(result?.status === 'Failed'
          ? 'Flutterwave did not complete this payment. No ebook access or Premium period was added.'
          : 'Payment is not confirmed yet. Do not pay again immediately; refresh this page to check the same reference.');
      }
    }).catch((err: unknown) => {
      if (active) setError(err instanceof Error ? err.message : 'Payment verification is not available yet. Keep your reference and try again.');
    }).finally(() => { if (active) setBusyId(''); });
    return () => { active = false; };
  }, [refresh]);

  const available = useMemo(() => catalog.filter(book => !items.some(item => item.ebook_id === book.id)), [catalog, items]);
  const selectedPlan = premiumPlans.find(plan => plan.months === premiumDuration) || premiumPlans[0];
  const checkoutUiEnabled = (isFlutterwaveLiveUiEnabled && liveCheckoutAvailable) || testCheckoutAvailable;

  const claim = async (ebook: any) => {
    if (busyId) return;
    setBusyId(ebook.id); setError(''); setMessage('');
    try {
      await academyApi.claimEbook(ebook.id);
      await refresh();
      setMessage('Ebook added to your library. Your access to this claimed ebook is permanent.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'This ebook could not be claimed.');
    } finally { setBusyId(''); }
  };

  const download = async (ebookId: string) => {
    if (busyId) return;
    setBusyId(ebookId); setError('');
    try {
      const result = await academyApi.downloadEbook(ebookId);
      if (!result?.download_url) throw new Error('A secure download link could not be created.');
      window.location.assign(result.download_url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The download could not be started.');
      setBusyId('');
    }
  };

  const startTrial = async () => {
    if (!auth.isSignedIn()) {
      setError('Sign in to your EDUKEN account to claim the 3-day free trial.');
      return;
    }
    if (busyId) return;
    setBusyId('trial'); setError(''); setMessage('');
    try {
      await academyApi.claimTrial();
      await refresh();
      setMessage('Your 3-day Premium trial is active. No payment or automatic debit has been taken. The complimentary ebook claim is included with paid Premium periods only.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The free trial could not be activated.');
    } finally { setBusyId(''); }
  };

  const startPremiumCheckout = async () => {
    if (!auth.isSignedIn()) {
      setError('Sign in to your EDUKEN account before subscribing.');
      return;
    }
    if (busyId) return;
    setBusyId('premium'); setError(''); setMessage('');
    try {
      const result = await academyApi.initializeCheckout({
        type: 'premium_membership',
        duration_months: premiumDuration,
        idempotency_key: 'web-' + crypto.randomUUID(),
      });
      if (!result?.authorizationUrl) throw new Error('A secure Flutterwave checkout link was not returned.');
      window.location.assign(result.authorizationUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Premium checkout could not be started.');
      setBusyId('');
    }
  };

  const trialAlreadyClaimed = Boolean(membership?.trial_started_at);
  const paidPremiumActive = membership?.plan === 'premium' && membership?.status === 'active'
    && membership?.current_period_end && new Date(membership.current_period_end).getTime() > Date.now();
  const trialActive = membership?.status === 'trialing' && membership?.trial_ends_at
    && new Date(membership.trial_ends_at).getTime() > Date.now();
  const premiumActive = Boolean(paidPremiumActive || trialActive) && Boolean(activePeriod);

  return <div className="site academy-library-route">
    <AcademyNavigation />
    <main className="academy-library-main">
      <a className="ebook-back" href="/ebooks"><ArrowLeft size={16}/> Back to Ebook Library</a>
      <header className="academy-library-heading">
        <span className="ebook-kicker">EDUKEN ACADEMY</span>
        <h1><Library size={27}/> My Ebook Library</h1>
        <p>Download the ebooks you have purchased or claimed through Premium. Claimed ebooks remain yours even when your Premium membership ends.</p>
      </header>
      {message && <p className="academy-library-success" role="status">{message}</p>}
      {error && <div className="academy-library-error" role="alert"><p>{error}</p>{!signedIn && <a href="/my-eduken">Sign in to your EDUKEN account</a>}</div>}
      {loading ? <p role="status">Loading your library…</p> : <>
        <section className="academy-library-section">
          <div className="academy-library-section-title"><h2>Your ebooks</h2><button type="button" onClick={() => void refresh()} disabled={loading || !!busyId}><RefreshCw size={15}/> Refresh</button></div>
          {items.length === 0 ? <div className="academy-library-empty"><BookOpen size={30}/><h3>Your library is waiting</h3><p>Purchased and Premium-claimed ebooks will appear here. Browse the public catalogue to see available collections.</p><a href="/ebooks">Explore ebooks</a></div> :
            <div className="academy-library-grid">{items.map(item => <article className="academy-library-card" key={item.ebook_id}>
              <span className="academy-library-source"><ShieldCheck size={14}/>{item.source}</span>
              <h3>{item.title}</h3><p>{item.subject} · {Number(item.question_count).toLocaleString()} questions &amp; answers</p>
              <small>{item.source === 'Premium claim' ? 'Permanently yours' : 'Purchase access'}</small>
              <button type="button" onClick={() => void download(item.ebook_id)} disabled={!!busyId}>{busyId === item.ebook_id ? 'Preparing download…' : <><Download size={16}/> Download PDF</>}</button>
            </article>)}</div>}
        </section>
        {available.length > 0 && <section className="academy-library-section">
          <div className="academy-library-section-title"><h2>Available to claim</h2><span>{premiumActive ? (canClaim ? '1 claim available this period' : 'Claim already used this period') : 'Active paid Premium required'}</span></div>
          <div className="academy-library-grid">{available.map(book => <article className="academy-library-card academy-library-claim-card" key={book.id}>
            <span className="academy-library-source">PREMIUM BENEFIT</span><h3>{book.title}</h3>
            <p>{book.subject} · {Number(book.question_count).toLocaleString()} questions &amp; answers</p>
            <small>₦{Number(book.price_ngn).toLocaleString()} · One complimentary ebook per active paid subscription period</small>
            <button type="button" onClick={() => void claim(book)} disabled={!canClaim || !!busyId}>{busyId === book.id ? 'Claiming…' : canClaim ? 'Claim this ebook' : 'Paid Premium required'}</button>
          </article>)}</div>
        </section>}
      </>}

      <section id="premium-membership" className="academy-library-section academy-library-premium-upgrade">
        <div className="academy-library-free-summary">
          <strong>Free membership includes</strong>
          <ul>
            <li>100-question practice tests</li>
            <li>Two full 180-question mock exams each month</li>
            <li>Standard performance analysis and subject feedback for every student</li>
          </ul>
        </div>
        <h2><Crown size={22}/> EDUKEN Premium</h2>
        {paidPremiumActive
          ? <p>Your paid Premium membership is active until {new Date(membership.current_period_end).toLocaleDateString('en-NG')}.</p>
          : trialActive
            ? <p>Your 3-day Premium trial is active until {new Date(membership.trial_ends_at).toLocaleDateString('en-NG')}. The trial does not include the complimentary ebook claim and will not automatically convert to a paid plan.</p>
            : <p>Choose a plan that fits your study period. Renewal is manual; there is no automatic recurring debit.</p>}
        <div className="ebook-premium-options" aria-label="Choose Premium subscription duration">
          {premiumPlans.map(plan => <button key={plan.months} type="button" className={premiumDuration === plan.months ? 'selected' : ''} aria-pressed={premiumDuration === plan.months} onClick={() => setPremiumDuration(plan.months)}>
            <span>{plan.label}</span><strong>₦{plan.price.toLocaleString('en-NG')}</strong>
          </button>)}
        </div>
        <ul>
          <li>Unlimited full 180-question JAMB mocks and subject practice</li>
          <li>Detailed explanations and Premium question collections</li>
          <li>Extended CBT history and progress records</li><li>Bookmarks &amp; Saved Questions — coming soon</li>
          <li>Weak-topic recommendations, weekly challenges and revision materials</li>
          <li>Special assessment exercises</li>
          <li>One eligible complimentary ebook per active paid period</li>
          <li>Permanent access to every ebook you claim or purchase</li>
        </ul>
        {!paidPremiumActive && !trialActive && !trialAlreadyClaimed && <button type="button" className="primary" onClick={() => void startTrial()} disabled={!!busyId}>
          {busyId === 'trial' ? 'Activating trial…' : 'Claim your 3-day free trial'}
        </button>}
        {!paidPremiumActive && !trialActive && checkoutUiEnabled
          ? <button type="button" className="primary" onClick={() => void startPremiumCheckout()} disabled={!!busyId}>
              {busyId === 'premium' ? 'Opening checkout…' : 'Subscribe for ₦' + selectedPlan.price.toLocaleString('en-NG')}
            </button>
          : !paidPremiumActive && !trialActive
            ? <p className="academy-library-note">Paid Premium subscriptions are coming soon. Your selected plan is ₦{selectedPlan.price.toLocaleString('en-NG')} for {selectedPlan.label}.</p>
            : null}
        {trialAlreadyClaimed && !paidPremiumActive && !trialActive && <p className="academy-library-note">Your one-time free trial has already been used. Select a plan when secure checkout is enabled.</p>}
      </section>
      <p className="academy-library-note">Downloads use private, short-lived links. If a link expires, return here and request the download again.</p>
    </main>
  </div>;
}
