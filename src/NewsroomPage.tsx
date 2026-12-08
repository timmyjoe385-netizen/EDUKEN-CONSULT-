import { useEffect, useMemo, useState } from 'react';
import RichContent from './components/RichContent';
import { ArrowRight, Search, CheckCircle2 } from 'lucide-react';

type Item = Record<string, any> & { id: string };
const categories = ['All updates','JAMB & Examinations','Admissions','Scholarships','Universities & Institutions','Jobs & Internships','Educational News'];
const patterns: Record<string, RegExp> = {
  'JAMB & Examinations': /jamb|exam|utme|post[- ]?utme|waec|neco|nabteb/,
  Admissions: /admission|screening|matriculation|acceptance/,
  Scholarships: /scholarship|grant|fellowship|bursary|funding/,
  'Universities & Institutions': /universit|institution|polytechnic|college|school/,
  'Jobs & Internships': /job|internship|career|vacanc|employment|trainee/,
  'Educational News': /education|announcement|update|news|learning|student/,
};
const categoryAliases: Record<string, string[]> = {
  'JAMB & Examinations': ['jamb examinations', 'jamb news', 'examinations'],
  Admissions: ['admission', 'admissions'],
  Scholarships: ['scholarships', 'scholarship', 'grants'],
  'Universities & Institutions': ['universities institutions', 'university updates', 'institution updates'],
  'Jobs & Internships': ['jobs careers', 'jobs internships', 'jobs', 'careers'],
  'Educational News': ['educational news', 'education news'],
};
const normalizeCategory = (value: unknown) => String(value || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();

export default function NewsroomPage({ updates, loading }: { updates: Item[]; loading: boolean }) {
  const [query,setQuery]=useState('');
  const [category,setCategory]=useState('All updates');
  useEffect(() => {
    const match = window.location.hash.match(/^#update\/(.+)$/);
    if (!match) return;
    let target = '';
    try { target = decodeURIComponent(match[1]); } catch { return; }
    window.requestAnimationFrame(() => {
      document.getElementById('update-' + target)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }, [loading, updates]);

  const visible=useMemo(()=>updates.filter(item=>{
    const published = item.is_published ?? item.isPublished ?? item.published;
    if (published === false || String(published).toLowerCase() === 'false' || String(published) === '0' || String(item.status || '').toUpperCase() === 'DRAFT') return false;
    const text=[item.category,item.title,item.body,item.content].map(x=>String(x||'')).join(' ').toLowerCase();
    if (category !== 'All updates') {
      const rawCategory = normalizeCategory(item.category);
      const aliases = (categoryAliases[category] || []).map(normalizeCategory);
      if (rawCategory ? !aliases.includes(rawCategory) : !(patterns[category]?.test(text))) return false;
    }
    return !query.trim() || text.includes(query.trim().toLowerCase());
  }),[updates,category,query]);
  return <main className="newsroom-page">
    <section className="services-page-hero">
      <span className="kicker">EDUKEN CONSULT · NEWSROOM</span>
      <h1>Stay informed. Stay ahead.</h1>
      <p>Education updates, admission notices and student-focused news published by EDUKEN, with source context where available.</p>
      <div className="services-page-actions"><a className="primary" href="#latest-updates">Read latest updates <ArrowRight size={17}/></a><a className="secondary" href="/admissions">Explore admissions</a></div>
    </section>
    <section className="section" id="latest-updates">
      <div className="section-head"><div><span className="kicker">EDUKEN NEWSROOM</span><h2>Latest education updates</h2></div><p>Check publication dates and follow official sources for time-sensitive announcements.</p></div>
      <label className="search newsroom-search"><Search size={18}/><input aria-label="Search newsroom" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search updates, schools or topics…"/></label>
      <div className="filters update-filters" role="group" aria-label="Filter newsroom categories">{categories.map(item=><button type="button" key={item} className={category===item?'active':''} aria-pressed={category===item} onClick={()=>setCategory(item)}>{item}</button>)}</div>
      <div className="update-grid">
        {loading?<p>Loading published updates…</p>:visible.length===0?<div className="hub-empty-state"><span className="hub-empty-icon" aria-hidden="true">📰</span><h3>{query || category!=='All updates' ? 'No matching updates' : 'The newsroom is being updated'}</h3><p>{query || category!=='All updates' ? 'Try another search term or select a different topic.' : 'New education, examination and admission updates will appear here as they are published.'}</p><div className="hub-empty-actions"><a className="primary" href="/admissions">Explore admissions <ArrowRight size={15} /></a><a className="secondary" href="https://wa.me/2348129811733" target="_blank" rel="noreferrer">Contact EDUKEN</a></div></div>:visible.map((item,index)=><article className="update-card" id={'update-' + item.id} key={item.id}>
          <div className={'update-image u'+(index%3)}><span>{item.category||'Update'}</span></div>
          <small>EDUKEN UPDATE · {item.date||'Date not specified'}</small>
          <h3>{item.title}</h3>
          <RichContent text={item.body||item.content||'Open the official source for more information.'} title={item.title} className="rich-content update-rich-content" />
          <div className="update-card__signals">
            {item.verified?<span className="verified-pill inline-pill"><CheckCircle2 size={14}/> Verified by EDUKEN</span>:item.sourceUrl?<span className="source-pill inline-pill">Source available</span>:null}
            {item.sourceUrl && /^https?:\/\//i.test(String(item.sourceUrl).trim()) ? <a href={item.sourceUrl} target="_blank" rel="noreferrer">View source <ArrowRight size={14}/></a> : <span className="update-card__source">Source link not provided</span>}
          </div>
        </article>)}
      </div>
    </section>
  </main>;
}
