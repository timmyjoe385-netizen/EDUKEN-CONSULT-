import { useState } from 'react';
import './guides-resources.css';

const resourceGroups = [
  {
    title: 'Admissions & JAMB',
    symbol: '🎓',
    description: 'Find admission information and tools that help you make informed decisions.',
    links: [
      { title: 'Admission updates and guidance', detail: 'Published admission notices, requirements and official application links.', href: '/admissions' },
      { title: 'JAMB and UTME preparation', detail: 'Practise with the existing EDUKEN CBT workspace and subject resources.', href: '/cbt' },
      { title: 'Admission aggregate calculator', detail: 'Estimate your screening aggregate using available institutional formulas.', href: '/aggregate-calculator' },
    ],
  },
  {
    title: 'Scholarships, jobs & internships',
    symbol: '💼',
    description: 'Explore current opportunities instead of duplicating their listings here.',
    links: [
      { title: 'Scholarships and grants', detail: 'Browse published funding opportunities for students and graduates.', href: '/scholarships' },
      { title: 'Jobs and internships', detail: 'Find available roles, internships and graduate opportunities.', href: '/jobs-internships' },
      { title: 'All opportunities', detail: 'Search the full opportunities directory by category and keyword.', href: '/opportunities' },
    ],
  },
  {
    title: 'Learning & study resources',
    symbol: '📚',
    description: 'Go directly to existing learning tools and materials.',
    links: [
      { title: 'EDUKEN Academy and CBT', detail: 'Open the integrated student learning and examination practice area.', href: '/my-eduken' },
      { title: 'Ebook Library', detail: 'Browse individual subject ebooks and your personal ebook library.', href: '/ebooks' },
    ],
  },
  {
    title: 'Student support',
    symbol: '💬',
    description: 'Get answers and find the right support channel.',
    links: [
      { title: 'Frequently asked questions', detail: 'Answers about EDUKEN services, CBT, admissions and student support.', href: '/faqs' },
      { title: 'Educational services', detail: 'Review available services and submit a request where needed.', href: '/services' },
    ],
  },
];

export default function GuidesResourcesPage() {
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const groups = term
    ? resourceGroups.map(group => ({
        ...group,
        links: group.links.filter(link => [group.title, group.description, link.title, link.detail].join(' ').toLowerCase().includes(term)),
      })).filter(group => group.links.length > 0)
    : resourceGroups;

  return (
    <main className="guides-resources-page">
      <section className="guides-resources-hero">
        <span className="kicker">EDUKEN CONSULT · KNOWLEDGE CENTRE</span>
        <h1>Guides &amp; Resources</h1>
        <p>One place to find practical student guidance, learning tools and trusted EDUKEN resources. We link to existing sections so you do not have to search in different places.</p>
        <label className="guides-resources-search">
          <span aria-hidden="true">⌕</span>
          <span className="sr-only">Search guides and resources</span>
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search admissions, JAMB, scholarships, study resources…" />
        </label>
      </section>
      <section className="guides-resources-groups" aria-label="Guide and resource categories">
        {groups.length ? groups.map(group => (
          <section className="guides-resource-group" key={group.title}>
            <div className="guides-resource-heading">
              <span className="guides-resource-icon" aria-hidden="true">{group.symbol}</span>
              <div><h2>{group.title}</h2><p>{group.description}</p></div>
            </div>
            <div className="guides-resource-links">
              {group.links.map(link => (
                <a className="guides-resource-link" href={link.href} key={link.title}>
                  <span><strong>{link.title}</strong><small>{link.detail}</small></span>
                  <span className="guides-resource-arrow" aria-hidden="true">→</span>
                </a>
              ))}
            </div>
          </section>
        )) : <p className="guides-resources-empty">No resources match that search. Try another keyword.</p>}
      </section>
      <section className="guides-resources-note">
        <span aria-hidden="true">📖</span>
        <p><strong>What belongs here?</strong> Step-by-step evergreen guides that explain what to do and how to do it. Current announcements remain in the Newsroom, while live scholarships, jobs and admission notices stay in their existing directories.</p>
        <a href="/newsroom">Visit the Newsroom <span aria-hidden="true">→</span></a>
      </section>
    </main>
  );
}
