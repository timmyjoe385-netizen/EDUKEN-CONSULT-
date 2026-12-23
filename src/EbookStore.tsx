import { useMemo, useState } from 'react';
import { BookOpen, Search, ArrowLeft, LockKeyhole, ShieldCheck, Star, Zap, Crown } from 'lucide-react';
import AcademyNavigation from './components/AcademyNavigation';
import './ebook-store.css';

const subjects = [
  { name: 'Mathematics', price: '₦2,000', image: 'https://images.unsplash.com/photo-1635070041078-e363dbe005cb?auto=format&fit=crop&w=900&q=80', description: 'Build confidence with calculations and exam-style practice.' },
  { name: 'Biology', price: '₦1,500', image: 'https://images.unsplash.com/photo-1530026405186-ed1f139313f8?auto=format&fit=crop&w=900&q=80', description: 'Explore living systems with focused questions and answers.' },
  { name: 'Chemistry', price: '₦2,000', image: 'https://images.unsplash.com/photo-1603126857599-f6e157fa2fe6?auto=format&fit=crop&w=900&q=80', description: 'Strengthen your understanding of chemical concepts.' },
  { name: 'Physics', price: '₦2,000', image: 'https://images.unsplash.com/photo-1636466497217-26a8cbeaf0aa?auto=format&fit=crop&w=900&q=80', description: 'Practise the principles behind everyday phenomena.' },
  { name: 'Government', price: '₦1,500', image: 'https://images.unsplash.com/photo-1529107386315-e1a2ed48a620?auto=format&fit=crop&w=900&q=80', description: 'Study political institutions, systems and civic ideas.' },
  { name: 'Economics', price: '₦1,500', image: 'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&w=900&q=80', description: 'Understand markets, choices and economic principles.' },
  { name: 'Literature in English', price: '₦1,500', image: 'https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=900&q=80', description: 'Prepare for literary appreciation and critical reading.' },
  { name: 'Use of English', price: '₦1,500', image: 'https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=900&q=80', description: 'Improve comprehension, grammar and language skills.' },
  { name: 'CRS & Other Subjects', price: '₦1,500', image: 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?auto=format&fit=crop&w=900&q=80', description: 'Explore additional subjects as their collections are prepared.' },
];

const filters = ['All Ebooks', ...subjects.map((item) => item.name)];

export default function EbookStore() {
  const params = new URLSearchParams(window.location.search);
  const initial = params.get('subject') || 'all';
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState(initial);
  const visible = useMemo(() => subjects.filter((item) =>
    item.name.toLowerCase().includes(query.toLowerCase()) &&
    (subject === 'all' || item.name.toLowerCase() === subject.toLowerCase())
  ), [query, subject]);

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
        </aside>
      </section>

      <div className="ebook-store-heading" id="ebook-subjects">
        <div><span className="ebook-kicker">FIND YOUR SUBJECT</span><h2>Explore the Ebook Library</h2></div>
        <label className="ebook-search"><Search size={18} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search subjects" aria-label="Search subjects" /></label>
      </div>
      <div className="ebook-subjects" aria-label="Ebook subject filters">
        {filters.map((name) => <button key={name} className={(subject === 'all' && name === 'All Ebooks') || subject === name.toLowerCase() ? 'active' : ''} onClick={() => setSubject(name === 'All Ebooks' ? 'all' : name.toLowerCase())}>{name}</button>)}
      </div>

      <section className="ebook-card-grid" aria-label="Subject ebook templates">
        {visible.map((item) => <article className="ebook-subject-card" key={item.name}>
          <div className="ebook-subject-image" style={{ backgroundImage: `url("${item.image}")` }}>
            <span>SUBJECT COLLECTION</span>
          </div>
          <div className="ebook-subject-content">
            <h3>{item.name}</h3>
            <p className="ebook-question-count">500+ Questions &amp; Answers</p>
            <p className="ebook-subject-description">{item.description}</p>
            <strong className="ebook-subject-price">From {item.price}</strong>
            <span className="ebook-coming-soon">Collection being prepared</span>
          </div>
        </article>)}
        {visible.length === 0 && <p className="ebook-no-results">No subject matches that search. Try another subject.</p>}
      </section>

      <section className="ebook-trust-strip" aria-label="EDUKEN highlights">
        <div><ShieldCheck /><span><b>Trusted by 55,000+ Students</b><small>Join the EDUKEN learning community</small></span></div>
        <div><Star /><span><b>500+ Questions per Subject</b><small>Question-and-answer collection format</small></span></div>
        <div><Zap /><span><b>Secure Access</b><small>Protected ebook access after launch</small></span></div>
      </section>
      <p className="ebook-note"><LockKeyhole size={14} /> These are subject-page design previews. Verified ebook files, final prices and secure purchase/download access will appear when each collection is ready. Standard subjects: ₦1,500; Mathematics, Physics and Chemistry: ₦2,000. Exceptional technical collections may be ₦2,500.</p>
    </main>
  </div>;
}
