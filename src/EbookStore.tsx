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


  const startCheckout = async (type: 'ebook_purchase' | 'premium_membership', ebookId?: string) => {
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
        idempotency_key: 'web-' + crypto.randomUUID(),
      });
      if (!result?.authorizationUrl) throw new Error('A secure Flutterwave checkout link was not returned.');
      window.location.assign(result.authorizationUrl);
    } catch (error) {
      setCheckoutMessage(error instanceof Error ? error.message : 'Checkout could not be started. Please try again.');
      setCheckoutBusy('');
    }
  };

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
          <strong>₦1,500</strong>
          <span className="ebook-month">/ month</span>
          <b>Premium Plan</b>
          <ul>
            <li>One complimentary ebook each subscription period</li>
            <li>Permanent access to your claimed ebook</li>
            <li>More Academy learning benefits</li>
          </ul>
          {isFlutterwaveLiveUiEnabled && <button className="ebook-explore" type="button" onClick={() => void startCheckout('premium_membership')} disabled={!!checkoutBusy}>{checkoutBusy === 'premium' ? 'Opening checkout…' : 'Subscribe to Premium'}</button>}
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
            {isFlutterwaveLiveUiEnabled ? <button className="ebook-explore" type="button" onClick={() => void startCheckout('ebook_purchase', item.id)} disabled={!!checkoutBusy}>{checkoutBusy === item.id ? 'Opening checkout…' : 'Buy ebook'}</button> : <span className="ebook-coming-soon">Secure checkout is being connected</span>}
          </div>
        </article>)}
        {!loading && !loadError && visible.length === 0 && <p className="ebook-no-results">{ebooks.length === 0 ? 'No ebooks have been published yet. Please check back soon.' : 'No ebook matches that search. Try another subject.'}</p>}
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
