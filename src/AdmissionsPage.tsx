import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search, ShieldCheck } from 'lucide-react';
import { formatPublicDate, isDeadlinePassed, safeExternalUrl } from './lib/public-content';

type Admission = Record<string, any> & { id: string };

export default function AdmissionsPage({ admissions, loading }: { admissions: Admission[]; loading: boolean }) {
  const [query, setQuery] = useState('');
  useEffect(() => {
    const match = window.location.hash.match(/^#admission\/(.+)$/);
    if (!match) return;
    let target = '';
    try { target = decodeURIComponent(match[1]); } catch { return; }
    window.requestAnimationFrame(() => {
      document.getElementById('admission-' + target)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }, [loading, admissions]);

  const publishedAdmissions = useMemo(() => admissions.filter(item => {
    const published = item.is_published ?? item.isPublished ?? item.published;
    return published !== false && String(published).toLowerCase() !== 'false' && String(published) !== '0' && String(item.status || '').toUpperCase() !== 'DRAFT';
  }), [admissions]);
  const activeAdmissions = useMemo(() => publishedAdmissions.filter(item => !isDeadlinePassed(item.deadline)), [publishedAdmissions]);
  const archivedAdmissions = useMemo(() => publishedAdmissions.filter(item => isDeadlinePassed(item.deadline)), [publishedAdmissions]);
  const filterAdmissions = (items: Admission[]) => {
    const term = query.trim().toLowerCase();
    return items.filter(item => !term || [item.school, item.course, item.type, item.status, item.details, item.description].some(value => String(value || '').toLowerCase().includes(term)));
  };
  const visibleAdmissions = filterAdmissions(activeAdmissions);
  const visibleArchivedAdmissions = filterAdmissions(archivedAdmissions);
  const renderAdmissionCard = (item: Admission, archived = false) => {
    const destination = safeExternalUrl(item.link || item.application_url || item.sourceUrl || item.official_source);
    return <article className={archived ? 'admission-card admission-card--archived' : 'admission-card'} id={'admission-' + item.id} key={item.id}>
      {item.image_url || item.imageUrl ? <img className="public-content-image public-content-image--admission" src={item.image_url || item.imageUrl} alt={item.title || item.school || "EDUKEN update"} loading="lazy" /> : null}
      <div className="admission-top">
        <span>{item.type || 'Admission'}</span>
        {archived ? <span className="opportunity-status opportunity-status--closed">Past deadline</span> : item.verified ? <span className="verified-pill"><ShieldCheck size={16} strokeWidth={3} aria-hidden="true" /><span>Verified by EDUKEN</span></span> : null}
      </div>
      <h3>{item.school || item.title || 'Admission update'}</h3>
      <p>{item.course || item.programme || 'Course details not specified'}</p>
      {item.details || item.description ? <p>{item.details || item.description}</p> : null}
      <div className="line" />
      <small>Deadline: {item.deadline ? formatPublicDate(item.deadline) : 'Not specified — confirm with the institution'}</small>
      {destination ? <a className="primary" href={destination} target="_blank" rel="noopener noreferrer">{archived ? 'View original notice' : 'View details'} <ArrowRight size={14} /></a> : <span className="admission-no-link">{archived ? 'Original link not available.' : 'No valid official link is available. Contact the institution to confirm current details.'}</span>}
    </article>;
  };

  return (
    <main className="admissions-page">
      <section className="services-page-hero">
        <span className="kicker">EDUKEN CONSULT · ADMISSION HUB</span>
        <h1>Find your next admission opportunity.</h1>
        <p>Explore admission and screening information published by EDUKEN. Check each school’s requirements and confirm important details with the institution before applying.</p>
        <div className="services-page-actions">
          <a className="primary" href="#published-admissions">Browse admissions <ArrowRight size={17} /></a>
          <a className="secondary" href="/aggregate-calculator">Aggregate calculator</a>
        </div>
      </section>
      <section className="section" id="published-admissions">
        <div className="section-head">
          <div><span className="kicker">PUBLISHED ADMISSION INFORMATION</span><h2>Admissions and screening updates</h2></div>
          <p>Records shown here are managed through the secure EDUKEN dashboard. Always confirm deadlines and eligibility with the school.</p>
        </div>
        <label className="search admissions-search">
          <Search size={18} />
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search school, course or admission type…" aria-label="Search admissions" />
        </label>
        <div className="admission-grid">
          {loading ? <p>Loading published admissions…</p> : visibleAdmissions.length === 0 ? (
            <div className="hub-empty-state"><span className="hub-empty-icon" aria-hidden="true">🎓</span><h3>{query ? 'No matching admission updates' : visibleArchivedAdmissions.length ? 'No current admission notices' : 'New admission updates are on the way'}</h3><p>{query ? 'Try a different school, course or admission type.' : visibleArchivedAdmissions.length ? 'Current application notices will appear here when available. Past notices are kept in the reference archive below.' : 'We are preparing this section. In the meantime, explore admission guidance or contact our team for help.'}</p><div className="hub-empty-actions"><a className="primary" href="/services">Explore guidance <ArrowRight size={15} /></a><a className="secondary" href="https://wa.me/2348129811733" target="_blank" rel="noreferrer">Ask EDUKEN</a></div></div>
          ) : visibleAdmissions.map(item => renderAdmissionCard(item))}
        </div>
      </section>
      {visibleArchivedAdmissions.length > 0 ? <section className="section admissions-archive" aria-labelledby="admissions-archive-title"><div className="section-head"><div><span className="kicker">REFERENCE ONLY</span><h2 id="admissions-archive-title">Past admission notices</h2></div><p>These notices have passed their listed deadlines. They remain available for reference and are not open applications.</p></div><div className="admission-grid">{visibleArchivedAdmissions.map(item => renderAdmissionCard(item, true))}</div></section> : null}
    </main>
  );
}
