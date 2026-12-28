import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search, ShieldCheck } from 'lucide-react';

type Item = Record<string, any> & { id: string };

function deadlineTime(value: unknown) {
  if (!value) return NaN;
  const text = String(value).trim();
  const parsed = Date.parse(text);
  return Number.isFinite(parsed) ? parsed : NaN;
}
function status(item: Item) {
  if (/^(closed|expired)$/i.test(String(item.status || ''))) return 'Closed';
  const deadline = deadlineTime(item.deadline);
  if (Number.isFinite(deadline) && deadline <= Date.now()) return 'Closed';
  if (Number.isFinite(deadline) && deadline - Date.now() <= 14 * 864e5) return 'Closing soon';
  return 'Open';
}

function isPlaceholderOpportunity(item: Item) {
  const title = String(item.title || '').trim().toLowerCase();
  const description = String(item.description || item.content || '').trim().toLowerCase();
  const genericTitle = /^(scholarship opportunities|opportunity listings coming soon|remote opportunities|jobs\s*&\s*internships)$/i.test(title);
  const genericCopy = /^(browse funding opportunities when published|opportunity listings? (?:are )?coming soon|remote opportunities (?:will be published|coming soon)|jobs? (?:and|&) internships? (?:will be published|coming soon))\.?$/i.test(description);
  return genericTitle || genericCopy;
}

type OpportunityKind = 'Scholarship' | 'Grant' | 'Job' | 'Internship' | 'Fellowship' | 'Remote' | 'Competition';

function opportunityKind(item: Item): OpportunityKind | null {
  const category = String(item.category || '').trim().toLowerCase();
  const title = String(item.title || '').trim().toLowerCase();
  // A specific non-opportunity category is authoritative: do not promote news,
  // admission notices or press releases just because their body mentions a job.
  if (category) {
    if (/\b(scholarships?|bursaries|bursary|funding)\b/.test(category)) return 'Scholarship';
    if (/\b(grants?)\b/.test(category)) return 'Grant';
    if (/\b(internships?|industrial training|siwes)\b/.test(category)) return 'Internship';
    if (/\b(fellowships?)\b/.test(category)) return 'Fellowship';
    if (/\b(competitions?|contests?)\b/.test(category)) return 'Competition';
    if (/\b(remote jobs?|remote work)\b/.test(category)) return 'Remote';
    if (/\b(jobs?|careers?|vacancies|employment|recruitment)\b/.test(category)) {
      return /\bremote\b/.test(title) ? 'Remote' : 'Job';
    }
    return null;
  }
  // When no category is stored, infer conservatively from the listing title only.
  if (/\b(scholarships?|bursaries|bursary)\b/.test(title)) return 'Scholarship';
  if (/\b(grants?)\b/.test(title)) return 'Grant';
  if (/\b(internships?|industrial training|siwes)\b/.test(title)) return 'Internship';
  if (/\b(fellowships?)\b/.test(title)) return 'Fellowship';
  if (/\b(competitions?|contests?)\b/.test(title)) return 'Competition';
  if (/\b(remote)\b/.test(title) && /\b(job|role|position|work)\b/.test(title)) return 'Remote';
  if (/\b(job|career|vacancy|vacancies|employment|recruitment|hiring)\b/.test(title)) return 'Job';
  return null;
}

function matchesCategory(kind: OpportunityKind | null, selected: string) {
  if (selected === 'All') return kind !== null;
  if (selected === 'Job') return kind === 'Job' || kind === 'Remote';
  return kind === selected;
}
export default function OpportunitiesPage({ opportunities, loading }: { opportunities: Item[]; loading: boolean }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  useEffect(() => {
    const match = window.location.hash.match(/^#opportunity\/(.+)$/);
    if (!match) return;
    let target = '';
    try { target = decodeURIComponent(match[1]); } catch { return; }
    window.requestAnimationFrame(() => {
      document.getElementById('opportunity-' + target)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }, [loading, opportunities]);

  const visible = useMemo(() => opportunities.filter(item => {
    if (isPlaceholderOpportunity(item)) return false;
    const published = item.is_published ?? item.isPublished ?? item.published;
    if (published === false || String(published).toLowerCase() === 'false' || String(published) === '0' || String(item.status || '').toUpperCase() === 'DRAFT') return false;
    const state = status(item);
    if (state === 'Closed') return false;
    const text = [item.title,item.description,item.category,item.eligibility,item.benefits].map(x=>String(x||'')).join(' ').toLowerCase();
    const term = query.trim().toLowerCase();
    const kind = opportunityKind(item);
    return (!term || text.includes(term)) && matchesCategory(kind, category);
  }), [opportunities, query, category]);
  return <main className="opportunities-page">
    <section className="services-page-hero">
      <span className="kicker">EDUKEN CONSULT · OPPORTUNITY HUB</span>
      <h1>Find opportunities that move you forward.</h1>
      <p>Explore published scholarships, grants, internships, jobs, fellowships and other opportunities. Check eligibility and deadlines before applying.</p>
      <div className="services-page-actions"><a className="primary" href="#open-opportunities">Explore opportunities <ArrowRight size={17}/></a><a className="secondary" href="/my-eduken">Save and track in My EDUKEN</a></div>
    </section>
    <section className="section" id="open-opportunities">
      <div className="section-head"><div><span className="kicker">CURRENT LISTINGS</span><h2>Open opportunities</h2></div><p>Expired listings are excluded from this list. Verify application details with the official provider.</p></div>
      <label className="search opportunities-search"><Search size={18}/><input aria-label="Search opportunities" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search title, category or eligibility…"/></label>
      <div className="filters" role="group" aria-label="Opportunity categories">
        {['All','Scholarship','Grant','Job','Internship','Fellowship','Remote','Competition'].map(item=><button type="button" key={item} className={category===item?'active':''} aria-pressed={category===item} onClick={()=>setCategory(item)}>{item}</button>)}
      </div>
      <div className="opp-grid">
        {loading ? <p>Loading published opportunities…</p> : visible.length === 0 ? <div className="hub-empty-state"><span className="hub-empty-icon" aria-hidden="true">🌱</span><h3>{query || category!=='All' ? 'No matching opportunities' : 'Fresh opportunities are coming'}</h3><p>{query || category!=='All' ? 'Try another keyword or choose a different category.' : 'We are preparing new scholarships, grants, jobs and internships. Check back soon or contact EDUKEN for guidance.'}</p><div className="hub-empty-actions"><a className="primary" href="/my-eduken">Open My EDUKEN <ArrowRight size={15} /></a><a className="secondary" href="https://wa.me/2348129811733" target="_blank" rel="noreferrer">Ask EDUKEN</a></div></div> : visible.map(item=><article className="opp-card" id={'opportunity-' + (item.slug || item.id)} key={item.id}>
      {item.image_url || item.imageUrl ? <img className="public-content-image public-content-image--opportunity" src={item.image_url || item.imageUrl} alt={item.title || item.school || "EDUKEN update"} loading="lazy" /> : null}
          <div className="opp-topline"><span className="tag">{item.category||'Opportunity'}</span><span className={'opportunity-status opportunity-status--'+status(item).toLowerCase().replace(/\s+/g,'-')}>{status(item)}</span>{item.verified?<span className="verified-pill"><ShieldCheck size={16}/><span>Verified by EDUKEN</span></span>:null}</div>
          <h3>{item.title}</h3><p>{item.description||item.content||'Open the official provider details to review this opportunity.'}</p>
          {item.eligibility?<p><b>Eligibility:</b> {item.eligibility}</p>:null}
          {item.benefits?<p><b>Benefits:</b> {item.benefits}</p>:null}
          <div className="opp-foot"><span>Deadline: {item.deadline||'See official details'}</span>{item.application_url||item.link||item.sourceUrl?<a href={item.application_url||item.link||item.sourceUrl} target="_blank" rel="noreferrer">Official details <ArrowRight size={14}/></a>:<span>Confirm application details with provider</span>}</div>
        </article>)}
      </div>
    </section>
  </main>;
}
