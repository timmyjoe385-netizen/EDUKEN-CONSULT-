import { useMemo, useState } from 'react';
import './guides-resources.css';
import { ArrowRight, BookOpen, GraduationCap, BriefcaseBusiness, Search, Calculator, HelpCircle, Library } from 'lucide-react';

const resourceGroups = [
  {
    title: 'Admissions & JAMB',
    description: 'Find admission information and tools that help you make informed decisions.',
    icon: GraduationCap,
    links: [
      { title: 'Admission updates and guidance', detail: 'Published admission notices, requirements and official application links.', href: '/admissions' },
      { title: 'JAMB and UTME preparation', detail: 'Practise with the existing EDUKEN CBT workspace and subject resources.', href: '/cbt' },
      { title: 'Admission aggregate calculator', detail: 'Estimate your screening aggregate using available institutional formulas.', href: '/aggregate-calculator' },
    ],
  },
  {
    title: 'Scholarships, jobs & internships',
    description: 'Explore current opportunities instead of duplicating their listings here.',
    icon: BriefcaseBusiness,
    links: [
      { title: 'Scholarships and grants', detail: 'Browse published funding opportunities for students and graduates.', href: '/scholarships' },
      { title: 'Jobs and internships', detail: 'Find available roles, internships and graduate opportunities.', href: '/jobs-internships' },
      { title: 'All opportunities', detail: 'Search the full opportunities directory by category and keyword.', href: '/opportunities' },
    ],
  },
  {
    title: 'Learning & study resources',
    description: 'Go directly to existing learning tools and materials.',
    icon: Library,
    links: [
      { title: 'EDUKEN Academy and CBT', detail: 'Open the integrated student learning and examination practice area.', href: '/cbt' },
      { title: 'Ebooks and learning resources', detail: 'Explore the learning resources entry point on EDUKEN.', href: '/#ebooks' },
    ],
  },
  {
    title: 'Student support',
    description: 'Get answers and find the right support channel.',
    icon: HelpCircle,
    links: [
      { title: 'Frequently asked questions', detail: 'Answers about EDUKEN services, CBT, admissions and student support.', href: '/faqs' },
      { title: 'Educational services', detail: 'Review available services and submit a request where needed.', href: '/services' },
    ],
  },
];

export default function GuidesResourcesPage() {
  const [query, setQuery] = useState('');
  const groups = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return resourceGroups;
    return resourceGroups.map(group => ({
      ...group,
      links: group.links.filter(link => [group.title, group.description, link.title, link.detail].join(' ').toLowerCase().includes(term)),
    })).filter(group => group.links.length);
  }, [query]);

  return (
    <main className="guides-resources-page">
      <section className="guides-resources-hero">
        <span className="kicker">EDUKEN CONSULT · KNOWLEDGE CENTRE</span>
        <h1>Guides &amp; Resources</h1>
        <p>One place to find practical student guidance, learning tools and trusted EDUKEN resources. We link to existing sections so you do not have to search in different places.</p>
        <label className="guides-resources-search">
          <Search size={19} aria-hidden="true" />
          <span className="sr-only">Search guides and resources</span>
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search admissions, JAMB, scholarships, study resources…" />
        </label>
      </section>
      <section className="guides-resources-groups" aria-label="Guide and resource categories">
        {groups.length ? groups.map(group => {
          const Icon = group.icon;
          return (
            <section className="guides-resource-group" key={group.title}>
              <div className="guides-resource-heading">
                <span className="guides-resource-icon"><Icon size={21} aria-hidden="true" /></span>
                <div><h2>{group.title}</h2><p>{group.description}</p></div>
              </div>
              <div className="guides-resource-links">
                {group.links.map(link => (
                  <a className="guides-resource-link" href={link.href} key={link.title}>
                    <span><strong>{link.title}</strong><small>{link.detail}</small></span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </a>
                ))}
              </div>
            </section>
          );
        }) : <p className="guides-resources-empty">No resources match that search. Try another keyword.</p>}
      </section>
      <section className="guides-resources-note">
        <BookOpen size={20} aria-hidden="true" />
        <p><strong>What belongs here?</strong> Step-by-step evergreen guides that explain what to do and how to do it. Current announcements remain in the Newsroom, while live scholarships, jobs and admission notices stay in their existing directories.</p>
        <a href="/newsroom">Visit the Newsroom <ArrowRight size={15} /></a>
      </section>
    </main>
  );
}
