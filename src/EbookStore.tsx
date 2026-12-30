import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Search, ArrowLeft, LockKeyhole, ShieldCheck, Star, Zap, Crown } from 'lucide-react';
import AcademyNavigation from './components/AcademyNavigation';
import { academyApi, auth, isFlutterwaveLiveUiEnabled } from './lib/api';
import './ebook-store.css';

const subjects = [
  'Mathematics', 'Biology', 'Chemistry', 'Physics', 'Government',
  'Economics', 'Literature in English', 'Use of English', 'CRS & Other Subjects',
];
const filters = ['All Ebooks', ...subjects];
const premiumPlans = [
  { months: 1 as const, label: '1 month', price: 1000 },
  { months: 3 as const, label: '3 months', price: 2500 },
  { months: 6 as const, label: '6 months', price: 4500 },
  { months: 12 as const, label: '12 months', price: 7500 },
];
const subjectAliases: Record<string, string> = {
  literature: 'literature in english',
  english: 'use of english',
  other: 'crs & other subjects',
};

export default function EbookStore() {
  const params = new URLSearchParams(window.location.search);
  const initial = (params.get('subject') || 'all').toLowerCase();
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState(subjectAliases[initial] || initial);
  const [ebooks, setEbooks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [checkoutBusy, setCheckoutBusy] = useState('');
  const [checkoutMessage, setCheckoutMessage] = useState('');
  const [premiumDuration, setPremiumDuration] = useState<1 | 3 | 6 | 12>(1);
  const [membership, setMembership] = useState<any>(null);
  const [membershipLoading, setMembershipLoading] = useState(false);
  const [testCheckoutAvailable, setTestCheckoutAvailable] = useState(false);
  const [liveCheckoutAvailable, setLiveCheckoutAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    academyApi.catalog('all')
      .then((result) => {
        if (active) setEbooks(Array.isArray(result.ebooks) ? result.ebooks : []);
      })
      .catch((error) => {
        if (active) setLoadError(error instanceof Error ? error.message : 'The ebook catalogue could not be loaded.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);


  useEffect(() => {
    let active = true;
    academyApi.checkoutStatus()
      .then((result) => { if (active) { setTestCheckoutAvailable(result?.test_checkout_available === true); setLiveCheckoutAvailable(result?.live_checkout_available === true); } })
      .catch(() => { if (active) setTestCheckoutAvailable(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!auth.isSignedIn()) {
      setMembership(null);
      return;
    }
    let active = true;
    setMembershipLoading(true);
    academyApi.membership()
      .then((result) => { if (active) setMembership(result.membership || null); })
      .catch(() => { if (active) setMembership(null); })
      .finally(() => { if (active) setMembershipLoading(false); });
    return () => { active = false; };
  }, []);

  const startCheckout = async (type: 'ebook_purchase' | 'premium_membership', ebookId?: string, durationMonths?: 1 | 3 | 6 | 12) => {
    if (!auth.isSignedIn()) {
      setCheckoutMessage('Sign in to your EDUKEN account before making an Academy purchase.');
      return;
    }
    if (checkoutBusy) return;
    setCheckoutBusy(ebookId || 'premium');
    setCheckoutMessage('');
    try {
      const result = await academyApi.initializeCheckout({
        type, ...(ebookId ? { ebook_id: ebookId } : {}),
        ...(type === 'premium_membership' ? { duration_months: durationMonths || premiumDuration } : {}),
        idempotency_key: 'web-' + crypto.randomUUID(),
      });
      if (!result?.authorizationUrl) throw new Error('A secure Flutterwave checkout link was not returned.');
      window.location.assign(result.authorizationUrl);
    } catch (error) {
      setCheckoutMessage(error instanceof Error ? error.message : 'Checkout could not be started. Please try again.');
      setCheckoutBusy('');
    }
  };

  const startTrial = async () => {
    if (!auth.isSignedIn()) {
      setCheckoutMessage('Sign in to your EDUKEN account to claim the 3-day free trial.');
      return;
    }
    if (checkoutBusy) return;
    setCheckoutBusy('trial');
    setCheckoutMessage('');
    try {
      const result = await academyApi.claimTrial();
      setMembership(result.membership || null);
      setCheckoutMessage('Your 3-day Premium trial is active. No payment or automatic debit has been taken.');
    } catch (error) {
      setCheckoutMessage(error instanceof Error ? error.message : 'The free trial could not be activated.');
    } finally {
      setCheckoutBusy('');
    }
  };

  const selectedPlan = premiumPlans.find((plan) => plan.months === premiumDuration) || premiumPlans[0];
  const checkoutUiEnabled = (isFlutterwaveLiveUiEnabled && liveCheckoutAvailable) || testCheckoutAvailable;
  const trialAlreadyClaimed = Boolean(membership?.trial_started_at);
  const activePaidPremium = membership?.plan === 'premium' && membership?.status === 'active'
    && membership?.current_period_end && new Date(membership.current_period_end).getTime() > Date.now();
  const activeTrial = membership?.status === 'trialing' && membership?.trial_ends_at
    && new Date(membership.trial_ends_at).getTime() > Date.now();

  const visible = useMemo(() => ebooks.filter((item) => {
    const title = String(item.title || '').toLowerCase();
    const category = String(item.subject || '').toLowerCase();
    return title.includes(query.toLowerCase()) &&
      (subject === 'all' || category === subject);
  }), [ebooks, query, subject]);

  return <div className="site ebook-store-route">
    <AcademyNavigation />
    <main className="ebook-store-main">
      <a className="ebook-back" href="/"><ArrowLeft size={16} /> Back to EDUKEN CONSULT</a>
      <section className="ebook-hero">
        <div className="ebook-hero-copy">
          <span className="ebook-kicker">EDUKEN ACADEMY</span>
          <h1>Our Ebook <em>Library</em></h1>
          <p>Your study companion for JAMB and beyond.</p>
          <span className="ebook-hero-sub">Question-and-answer collections designed to help you practise with purpose.</span>
          <a className="ebook-explore" href="#ebook-subjects"><BookOpen size={18} /> Explore our subjects</a>
        </div>
        <aside className="ebook-premium">
          <span className="ebook-crown"><Crown size={22} /></span>
          <b>Premium Plan</b>
          {activePaidPremium
            ? <p className="ebook-membership-status">Premium is active until {new Date(membership.current_period_end).toLocaleDateString('en-NG')}.</p>
            : activeTrial
              ? <p className="ebook-membership-status">Your 3-day Premium trial is active until {new Date(membership.trial_ends_at).toLocaleDateString('en-NG')}.</p>
              : membershipLoading
                ? <p className="ebook-membership-status">Checking your membership…</p>
                : null}
          <div className="ebook-premium-options" aria-label="Choose Premium subscription duration">
            {premiumPlans.map((plan) => <button
              key={plan.months}
              type="button"
              className={premiumDuration === plan.months ? 'selected' : ''}
              aria-pressed={premiumDuration === plan.months}
              onClick={() => setPremiumDuration(plan.months)}
            >
              <span>{plan.label}</span><strong>₦{plan.price.toLocaleString('en-NG')}</strong>
            </button>)}
          </div>
          <ul>
            <li>Unlimited full 180-question JAMB mocks</li>
            <li>One complimentary ebook per paid period</li>
            <li>Permanent access to claimed ebooks</li>
            <li>Detailed learning tools and revision resources</li>
          </ul>
          {!activePaidPremium && !activeTrial && !trialAlreadyClaimed && <button className="ebook-trial-button" type="button" onClick={() => void startTrial()} disabled={!!checkoutBusy}>
            {checkoutBusy === 'trial' ? 'Activating trial…' : 'Start your 3-day free trial'}
          </button>}
          {!activePaidPremium && !activeTrial && checkoutUiEnabled && <button className="ebook-explore" type="button" onClick={() => void startCheckout('premium_membership', undefined, premiumDuration)} disabled={!!checkoutBusy}>
            {checkoutBusy === 'premium' ? 'Opening checkout…' : 'Subscribe for ₦' + selectedPlan.price.toLocaleString('en-NG')}
          </button>}
          {!checkoutUiEnabled && !activePaidPremium && !activeTrial && <span className="ebook-coming-soon">Paid Premium subscriptions are coming soon</span>}
          {trialAlreadyClaimed && !activeTrial && !activePaidPremium && <p className="ebook-membership-status">Your free trial has already been used. Choose a Premium plan when checkout is available.</p>}
        </aside>
      </section>

      {checkoutMessage && <p className="ebook-no-results" role="alert">{checkoutMessage} {!auth.isSignedIn() && <a href="/my-eduken">Sign in</a>}</p>}

      <div className="ebook-store-heading" id="ebook-subjects">
        <div><span className="ebook-kicker">FIND YOUR SUBJECT</span><h2>Explore the Ebook Library</h2></div>
        <label className="ebook-search"><Search size={18} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search published ebooks" aria-label="Search published ebooks" /></label>
      </div>
      <div className="ebook-subjects" aria-label="Ebook subject filters">
        {filters.map((name) => <button key={name} className={(subject === 'all' && name === 'All Ebooks') || subject === name.toLowerCase() ? 'active' : ''} onClick={() => setSubject(name === 'All Ebooks' ? 'all' : name.toLowerCase())}>{name}</button>)}
      </div>

      <section className="ebook-card-grid" aria-label="Published ebooks">
        {loading && <p className="ebook-no-results" role="status">Loading published ebooks…</p>}
        {!loading && loadError && <p className="ebook-no-results" role="alert">{loadError} Please refresh to try again.</p>}
        {!loading && !loadError && visible.map((item) => <article className="ebook-subject-card" key={item.id}>
          <div className="ebook-subject-image">{item.cover_url ? <img src={item.cover_url} alt={`${item.title} ebook cover`} loading="lazy" /> : <span>{item.subject}</span>}</div>
          <div className="ebook-subject-content">
            <h3>{item.title}</h3>
            <p className="ebook-question-count">{Number(item.question_count).toLocaleString()} verified questions &amp; answers</p>
            <p className="ebook-subject-description">{item.description || 'An EDUKEN exam-preparation question-and-answer collection.'}</p>
            {item.previous_price_ngn != null && <del className="ebook-subject-price">₦{Number(item.previous_price_ngn).toLocaleString()}</del>}
            <strong className="ebook-subject-price">₦{Number(item.price_ngn).toLocaleString()}</strong>
            {checkoutUiEnabled ? <button className="ebook-explore" type="button" onClick={() => void startCheckout('ebook_purchase', item.id)} disabled={!!checkoutBusy}>{checkoutBusy === item.id ? 'Opening checkout…' : 'Buy ebook'}</button> : <span className="ebook-coming-soon">Ebook purchases are coming soon</span>}
          </div>
        </article>)}
        {!loading && !loadError && visible.length === 0 && <p className="ebook-no-results">{ebooks.length === 0 ? 'The EDUKEN Ebook Library is coming soon. We’re preparing verified, rights-cleared collections with at least 500 questions and answers. Please check back soon.' : 'No ebook matches that search. Try another subject.'}</p>}
      </section>

      <section className="ebook-trust-strip" aria-label="EDUKEN highlights">
        <div><ShieldCheck /><span><b>Growing EDUKEN Learning Community</b><small>Join students preparing with EDUKEN</small></span></div>
        <div><Star /><span><b>Exam-focused Collections</b><small>Only verified collections of 500+ questions</small></span></div>
        <div><Zap /><span><b>Secure Access</b><small>Protected ebook access after launch</small></span></div>
      </section>
      <p className="ebook-note"><LockKeyhole size={14} /> Only published collections with at least 500 verified questions and answers appear here. Purchases and Premium claims are available when secure checkout is enabled. Purchased and claimed ebooks are delivered through My Ebook Library. Introductory price guidance: standard subjects ₦1,500; Mathematics, Physics and Chemistry ₦2,000; exceptional technical collections up to ₦2,500.</p>
    </main>
  </div>;
}
