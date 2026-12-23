import { useMemo, useState } from 'react';
import { BookOpen, Search, ArrowLeft, LockKeyhole } from 'lucide-react';
import AcademyNavigation from './components/AcademyNavigation';
import './ebook-store.css';

const subjects = ['All Ebooks','Mathematics','Biology','Chemistry','Physics','Government','Economics','Literature in English','Use of English','CRS & Other Subjects'];

export default function EbookStore() {
  const params = new URLSearchParams(window.location.search);
  const initial = params.get('subject') || 'all';
  const [query,setQuery] = useState('');
  const [subject,setSubject] = useState(initial);
  const visible = useMemo(()=>subjects.filter((name)=>name.toLowerCase().includes(query.toLowerCase()) && (subject==='all' || name.toLowerCase().includes(subject.toLowerCase()))),[query,subject]);
  return <div className="site ebook-store-route">
    <AcademyNavigation/>
    <main className="ebook-store-main">
      <a className="ebook-back" href="/"><ArrowLeft size={16}/> Back to EDUKEN CONSULT</a>
      <span className="ebook-kicker">EDUKEN LEARNING RESOURCES</span>
      <h1>Master Your Exams with Our Ebooks</h1>
      <p>Explore exam-preparation collections with 500+ questions and answers.</p>
      <label className="ebook-search"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search subjects and ebooks" aria-label="Search ebooks"/></label>
      <div className="ebook-subjects" aria-label="Ebook subject filters">
        {subjects.map((name)=><button key={name} className={(subject==='all' && name==='All Ebooks') || subject===name.toLowerCase()?'active':''} onClick={()=>setSubject(name==='All Ebooks'?'all':name.toLowerCase())}>{name}</button>)}
      </div>
      <section className="ebook-empty">
        <span><BookOpen size={26}/></span>
        <h2>Your ebook library is being prepared</h2>
        <p>We're preparing verified collections containing at least 500 questions and answers. Ebooks will appear here when their files, answers, prices and secure delivery have been checked.</p>
        <small><LockKeyhole size={14}/> Secure purchases and downloads will be enabled after payment verification is implemented.</small>
      </section>
      <p className="ebook-note">Introductory pricing guide: standard subjects ₦1,500; Mathematics, Physics and Chemistry ₦2,000; exceptional technical collections with detailed worked solutions may be ₦2,500.</p>
    </main>
  </div>;
}
