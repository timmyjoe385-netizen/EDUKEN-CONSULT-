import { useEffect, useState } from 'react';
import RichContent from './RichContent';
import { formatPublicDate, isDeadlinePassed, matchesUpdateCategory, opportunityKind, safeExternalUrl } from '../lib/public-content';

type Item = Record<string, any> & { id: string };
type Category = 'jamb-news' | 'admissions' | 'scholarships' | 'education-news' | 'school-updates' | 'jobs-internships' | 'opportunities';

const pageConfig: Record<Category, { title: string; kicker: string; intro: string }> = {
  'jamb-news': { title: 'JAMB News & Examination Updates', kicker: 'JAMB & EXAMINATIONS', intro: 'Important examination announcements, registration information and JAMB-related updates published by EDUKEN CONSULT.' },
  admissions: { title: 'Admission Guidance & Updates', kicker: 'ADMISSION HUB', intro: 'Admission announcements, screening information and guidance to help students follow the next steps.' },
  scholarships: { title: 'Scholarships & Grants', kicker: 'FUNDING OPPORTUNITIES', intro: 'Scholarships, grants, bursaries and fellowships published for students and graduates.' },
  'education-news': { title: 'Educational News', kicker: 'EDUCATION NEWSROOM', intro: 'Education news and important learning-related announcements in one place.' },
  'school-updates': { title: 'School & Institution Updates', kicker: 'SCHOOL UPDATES', intro: 'Notices and announcements from universities, polytechnics, colleges and other institutions.' },
  'jobs-internships': { title: 'Internships & Jobs', kicker: 'CAREER OPPORTUNITIES', intro: 'Job openings, internships, graduate opportunities and career programmes.' },
  opportunities: { title: 'Opportunities', kicker: 'EDUKEN OPPORTUNITY HUB', intro: 'Explore currently published scholarships, jobs, internships, grants and other opportunities.' },
};

const clean = (value: unknown) => String(value ?? '').trim();
const isPlaceholder = (item: Item) => {
  const title = clean(item.title || item.school).toLowerCase();
  const school = clean(item.school || '').toLowerCase();
  const course = clean(item.course || item.programme || '').toLowerCase();
  const body = clean(item.body || item.details || item.description || item.content).toLowerCase();
  const link = clean(item.link || item.application_url);
  const deadline = clean(item.deadline);
  const genericValues = new Set([
    'nigerian universities', 'universities', 'polytechnics', 'colleges of education',
    'admission information', 'application information', 'programme information',
    'general admission information', 'details coming soon',
  ]);
  const identifyingFields = [school || title, course, body].filter(Boolean);
  const genericAdmissionPlaceholder = identifyingFields.length >= 2 &&
    identifyingFields.every(value => genericValues.has(value)) && !link && !deadline;
  // Older seeded opportunity rows used descriptive titles and copy that looked
  // like real listings but were only empty-state placeholders.
  const genericOpportunityTitle = /^(scholarship opportunities|opportunity listings coming soon|remote opportunities|jobs\s*&\s*internships)$/i.test(title);
  const genericOpportunityCopy = /^(browse funding opportunities when published|opportunity listings? (?:are )?coming soon|remote opportunities (?:will be published|coming soon)|jobs? (?:and|&) internships? (?:will be published|coming soon))\.?$/i.test(body);
  const emptyOpportunityPlaceholder = !link && !deadline &&
    (genericOpportunityTitle || genericOpportunityCopy);
  return genericAdmissionPlaceholder || emptyOpportunityPlaceholder ||
    /will appear here|will be published here/.test(title) ||
    /use the eduken admin dashboard to publish clear, useful updates|verified opportunities will appear here/.test(body);
};
const isExpired = (value: unknown) => isDeadlinePassed(value);\nconst isClosedOpportunity = (item: Item) => isExpired(item.deadline) || /^(closed|expired)$/i.test(clean(item.status));

export default function ContentCategoryPage({ category, opportunities, admissions, updates, loading }: {
  category: string; opportunities: Item[]; admissions: Item[]; updates: Item[]; loading: boolean;
}) {
  const key = (pageConfig[category as Category] ? category : 'education-news') as Category;
  const config = pageConfig[key];
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const match = window.location.hash.match(/^#(?:admission\/|admission-)(.+)$/);
    if (!match) return;
    let targetId = '';
    try {
      targetId = decodeURIComponent(match[1]);
    } catch {
      return;
    }
    window.requestAnimationFrame(() => {
      document.getElementById('admission-' + targetId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }, [key, loading, admissions]);

  const updateMatches = (item: Item) => {
    if (isPlaceholder(item)) return false;
    if (key === 'jamb-news') return matchesUpdateCategory(item, 'JAMB & Examinations');
    if (key === 'education-news') return matchesUpdateCategory(item, 'Educational News');
    if (key === 'school-updates') return matchesUpdateCategory(item, 'Universities & Institutions');
    if (key === 'scholarships') return matchesUpdateCategory(item, 'Scholarships');
    if (key === 'jobs-internships') return matchesUpdateCategory(item, 'Jobs & Internships');
    return false;
  };
  const opportunityCategoryMatches = (item: Item) => {
    const kind = opportunityKind(item);
    if (key === 'scholarships') return kind === 'scholarship' || kind === 'grant' || kind === 'fellowship';
    if (key === 'jobs-internships') return kind === 'job' || kind === 'internship' || kind === 'remote';
    return key === 'opportunities' && kind !== null;
  };
  const opportunityMatches = (item: Item) => !isClosedOpportunity(item) && opportunityCategoryMatches(item);
  const archivedOpportunityItems = opportunities.filter(item =>
    !isPlaceholder(item) && isClosedOpportunity(item) && opportunityCategoryMatches(item)
  );
  const updateItems = updates.filter(updateMatches);
  const admissionItems = admissions.filter(item => {
    const hasUsefulDetails = [item.course, item.details, item.description, item.content, item.link, item.application_url, item.deadline].some(value => clean(value));
    return !isPlaceholder(item) && hasUsefulDetails && (
      key === 'admissions' || (key === 'school-updates' && /school|institution|university|polytechnic|college/i.test(clean(item.school + ' ' + item.type)))
    );
  });
  const opportunityItems = opportunities.filter(item => !isPlaceholder(item) && opportunityMatches(item));
  const items: Array<{ id: string; title: string; category: string; body: string; date: string; link: string; label: string; verified: boolean; kind: string }> = [
    ...updateItems.map(item => ({ id: 'update-' + item.id, title: clean(item.title) || 'Education update', category: clean(item.category) || 'EDUKEN Update', body: clean(item.body || item.content || item.description), date: clean(item.date || item.published_at), link: safeExternalUrl(item.link || item.url || item.sourceUrl || item.source_url), label: 'View official announcement', verified: Boolean(item.verified), kind: 'update' })),
    ...admissionItems.map(item => ({ id: 'admission-' + item.id, title: clean(item.school || item.title) || 'Admission update', category: clean(item.type) || 'Admission', body: [clean(item.course), clean(item.details || item.description || item.content)].filter(Boolean).join('\n\n'), date: clean(item.deadline), link: safeExternalUrl(item.link || item.application_url || item.sourceUrl || item.official_source), label: clean(item.link || item.application_url).startsWith('mailto:') ? 'Send email' : item.link || item.application_url ? 'Click here to apply' : 'View official admission notice', verified: Boolean(item.verified), kind: 'admission' })),
    ...opportunityItems.map(item => ({ id: 'opportunity-' + item.id, title: clean(item.title) || 'Opportunity', category: clean(item.category) || 'Opportunity', body: [clean(item.description || item.content), clean(item.eligibility) ? 'Eligibility: ' + clean(item.eligibility) : '', clean(item.benefits) ? 'Benefits: ' + clean(item.benefits) : '', clean(item.how_to_apply) ? 'How to apply: ' + clean(item.how_to_apply) : ''].filter(Boolean).join('\n\n'), date: clean(item.deadline), link: safeExternalUrl(item.link || item.application_url || item.sourceUrl || item.official_source), label: clean(item.link || item.application_url).startsWith('mailto:') ? 'Send email' : item.link || item.application_url ? 'Click here to apply' : 'Visit official website', verified: Boolean(item.verified), kind: 'opportunity' })),
  ];
  const normalizedSearch = searchQuery.trim().toLowerCase();
  const visibleItems = items.filter(item => !normalizedSearch || [item.title, item.category, item.body].join(' ').toLowerCase().includes(normalizedSearch));
  const archivedAdmissions = visibleItems.filter(item => item.kind === 'admission' && isExpired(item.date));
  const currentItems = visibleItems.filter(item => !archivedAdmissions.includes(item));
  const dateLabel = (value: string) => {
    if (!value) return '';
    return formatPublicDate(value) || value;
  };

  return <main id={key === 'admissions' ? 'admissions' : key === 'education-news' ? 'updates' : key === 'opportunities' ? 'opportunities' : undefined} className="content-category-page">
    <div className="content-category-page__inner">
      <nav className="content-category-page__nav" aria-label="EDUKEN navigation">
        <a className="content-category-page__brand" href="/">EDUKEN <strong>CONSULT</strong></a>
        <div><a href="/jamb-news">JAMB News</a><a href="/admissions">Admissions</a><a href="/scholarships">Scholarships</a><a href="/jobs-internships">Jobs</a></div>
      </nav>
      <div className="content-category-page__breadcrumb"><a href="/">Home</a><span>›</span><span>{config.title}</span></div>
      <header className="content-category-page__hero">
        <span className="kicker">{config.kicker}</span>
        <h1>{config.title}</h1>
        <p>{config.intro}</p>
      </header>
      <nav className="content-category-page__quicklinks" aria-label="More EDUKEN categories">
        <a href="/jamb-news">JAMB News</a><a href="/admissions">Admissions</a><a href="/scholarships">Scholarships & Grants</a><a href="/education-news">Educational News</a><a href="/school-updates">School Updates</a><a href="/jobs-internships">Internships & Jobs</a>
      </nav>
      <div className="content-category-page__search">
        <label htmlFor="category-content-search">Search this section</label>
        <input id="category-content-search" type="search" aria-label="Search this section" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="Search published information…" />
        {searchQuery ? <button type="button" onClick={() => setSearchQuery('')}>Clear search</button> : null}
      </div>
      <p className="content-category-page__count" role="status" aria-live="polite">{loading ? 'Loading published information…' : (visibleItems.length + archivedOpportunityItems.length) + ' published item(s)'}</p>
      {loading ? <div className="content-category-page__empty">Please wait while published information loads.</div> :
        visibleItems.length === 0 ? <div className="content-category-page__empty">{normalizedSearch ? 'No matching information found. Try another search.' : 'There are no matching published items in this section yet. Please check back later as EDUKEN publishes verified updates.'}</div> :
        <div className="content-category-page__grid">{currentItems.map(item => <article className="content-category-card" id={item.kind === 'admission' ? item.id : undefined} key={item.id}>
          <div className="content-category-card__meta"><span>{item.category}</span>{item.date ? <span>{item.kind === 'admission' ? 'Deadline: ' : 'Date: '}{dateLabel(item.date)}</span> : null}</div>
          {item.verified ? <span className="verified-pill"><span aria-hidden="true">✓</span> Verified by EDUKEN</span> : null}
          <h2>{item.title}</h2>
          {item.body ? <RichContent text={item.body.length > 700 ? item.body.slice(0, 697) + '…' : item.body} title={item.title} className="rich-content content-category-card__preview" /> : <p>Open the full announcement for details and next steps.</p>}
          <button
            type="button"
            className="content-category-card__details-toggle"
            aria-expanded={expandedItemId === item.id}
            aria-controls={`content-details-${item.id}`}
            onClick={() => setExpandedItemId(current => current === item.id ? null : item.id)}
          >
            {expandedItemId === item.id ? 'Hide details' : 'View details'}
          </button>
          {expandedItemId === item.id ? (
            <div className="content-category-card__details" id={`content-details-${item.id}`} role="region" aria-label={`Full details for ${item.title}`}>
              <RichContent text={item.body || 'No additional description has been provided yet.'} title={item.title} className="rich-content content-category-card__full" />
              {item.date ? <p><strong>{item.kind === 'admission' ? 'Deadline: ' : 'Date: '}</strong>{dateLabel(item.date)}</p> : null}
              {item.link ? <a className="rich-content__cta" href={item.link} target="_blank" rel="noopener noreferrer">{item.label.toUpperCase()} <span aria-hidden="true">↗</span></a> : null}
            </div>
          ) : null}
          {item.link && expandedItemId !== item.id ? <a className="rich-content__cta" href={item.link} target="_blank" rel="noopener noreferrer">{item.label.toUpperCase()} <span aria-hidden="true">↗</span></a> : !item.body && expandedItemId !== item.id ? <a className="rich-content__cta" href="https://wa.me/2348129811733" target="_blank" rel="noopener noreferrer">CONTACT EDUKEN FOR GUIDANCE <span aria-hidden="true">↗</span></a> : null}
        </article>)}</div>}
      {archivedAdmissions.length > 0 ? <section className="content-category-page__archive" aria-labelledby="past-admissions-title"><header><span className="kicker">REFERENCE ONLY</span><h2 id="past-admissions-title">Past admission notices</h2><p>These notices have passed their listed deadlines. They remain available for reference and are not open applications.</p></header><div className="content-category-page__grid">{archivedAdmissions.map(item => <article className="content-category-card content-category-card--archived" id={item.id} key={item.id}><div className="content-category-card__meta"><span>{item.category}</span><span>Deadline: {dateLabel(item.date)}</span></div><span className="opportunity-status opportunity-status--closed">Past deadline</span><h2>{item.title}</h2>{item.body ? <RichContent text={item.body.length > 700 ? item.body.slice(0, 697) + '…' : item.body} title={item.title} className="rich-content content-category-card__preview" /> : <p>Open the notice for its original details.</p>}{item.link ? <a className="rich-content__cta" href={item.link} target="_blank" rel="noopener noreferrer">VIEW ORIGINAL NOTICE <span aria-hidden="true">↗</span></a> : <a className="rich-content__cta" href="https://wa.me/2348129811733" target="_blank" rel="noopener noreferrer">CONTACT EDUKEN FOR UPDATED ADMISSION INFORMATION <span aria-hidden="true">↗</span></a>}</article>)}</div></section> : null}
      {archivedOpportunityItems.length > 0 ? (
        <section className="content-category-page__archive" aria-labelledby="past-opportunities-title">
          <header>
            <span className="kicker">REFERENCE ONLY</span>
            <h2 id="past-opportunities-title">Past opportunities and closed applications</h2>
            <p>These listings have passed their stated deadlines. They are retained for reference and are not open applications.</p>
          </header>
          <div className="content-category-page__grid">
            {archivedOpportunityItems.map(item => {
              const link = safeExternalUrl(item.link || item.application_url || item.sourceUrl || item.official_source);
              const body = [
                clean(item.description || item.content),
                clean(item.eligibility) ? 'Eligibility: ' + clean(item.eligibility) : '',
                clean(item.benefits) ? 'Benefits: ' + clean(item.benefits) : '',
                clean(item.how_to_apply) ? 'Original application instructions: ' + clean(item.how_to_apply) : '',
              ].filter(Boolean).join('\n\n');
              return (
                <article className="content-category-card content-category-card--archived" key={item.id}>
                  <div className="content-category-card__meta"><span>{clean(item.category) || 'Opportunity'}</span><span>Deadline: {dateLabel(clean(item.deadline))}</span></div>
                  <span className="opportunity-status opportunity-status--closed">Closed</span>
                  <h2>{clean(item.title) || 'Past opportunity'}</h2>
                  <RichContent text={body || 'This opportunity has passed its listed deadline.'} title={item.title} className="rich-content content-category-card__preview" />
                  {link ? <a className="rich-content__cta" href={link} target="_blank" rel="noopener noreferrer">VIEW ORIGINAL NOTICE <span aria-hidden="true">↗</span></a> : <a className="rich-content__cta" href="https://wa.me/2348129811733" target="_blank" rel="noopener noreferrer">CONTACT EDUKEN FOR UPDATED INFORMATION <span aria-hidden="true">↗</span></a>}
                </article>
              );
            })}
          </div>
        </section>
      ) : null}
      <a className="content-category-page__back" href="/">← Back to EDUKEN homepage</a>
    </div>
  </main>;
}
