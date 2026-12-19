import { useEffect } from 'react';
import { ArrowRight, BookOpen, ChevronRight } from 'lucide-react';
import { CBT_SUBJECT_PAGES, getCbtSubjectPage } from './lib/cbt-subject-pages';
import './cbt-subject-page.css';

type Props = { slug: string };

export default function CbtSubjectPage({ slug }: Props) {
  const page = getCbtSubjectPage(slug);

  useEffect(() => {
    if (!page) return;
    const origin = window.location.origin;
    const canonicalUrl = `${origin}/cbt/${page.slug}`;
    const schemas = [
      {
        id: 'eduken-cbt-subject-faq-schema',
        value: {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: page.faqs.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: { '@type': 'Answer', text: faq.answer },
          })),
        },
      },
      {
        id: 'eduken-cbt-subject-breadcrumb-schema',
        value: {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
            { '@type': 'ListItem', position: 2, name: 'CBT Practice', item: `${origin}/cbt` },
            { '@type': 'ListItem', position: 3, name: page.displayName, item: canonicalUrl },
          ],
        },
      },
    ];

    for (const schema of schemas) {
      let element = document.getElementById(schema.id) as HTMLScriptElement | null;
      if (!element) {
        element = document.createElement('script');
        element.id = schema.id;
        element.type = 'application/ld+json';
        document.head.appendChild(element);
      }
      element.textContent = JSON.stringify(schema.value) ?? '{}';
    }

    return () => {
      for (const schema of schemas) document.getElementById(schema.id)?.remove();
    };
  }, [page]);

  if (!page) {
    return (
      <main className="cbt-subject-page cbt-subject-not-found">
        <span className="cbt-subject-eyebrow">EDUKEN CBT PRACTICE</span>
        <h1>Subject guide not found</h1>
        <p>Choose a subject from the CBT practice page to find its guide.</p>
        <a className="cbt-subject-primary" href="/cbt">Browse CBT practice <ArrowRight size={17} /></a>
      </main>
    );
  }

  const practiceUrl = `/cbt?subject=${encodeURIComponent(page.subject)}`;

  return (
    <main className="cbt-subject-page">
      <nav className="cbt-subject-breadcrumbs" aria-label="Breadcrumb">
        <a href="/">Home</a>
        <ChevronRight size={14} aria-hidden="true" />
        <a href="/cbt">CBT Practice</a>
        <ChevronRight size={14} aria-hidden="true" />
        <span aria-current="page">{page.displayName}</span>
      </nav>

      <header className="cbt-subject-hero">
        <span className="cbt-subject-eyebrow">EDUKEN CBT PRACTICE GUIDE</span>
        <h1>JAMB {page.displayName} CBT Practice</h1>
        <p>{page.intro}</p>
        <div className="cbt-subject-actions">
          <a className="cbt-subject-primary" href={practiceUrl}>
            <BookOpen size={17} /> Start {page.displayName} practice <ArrowRight size={16} />
          </a>
          <a className="cbt-subject-secondary" href="/cbt">Explore all CBT practice</a>
        </div>
        <p className="cbt-subject-disclaimer">
          EDUKEN is an independent study resource, not an official JAMB website. The topics below reflect areas currently represented in EDUKEN's published practice bank; they are not a complete syllabus.
        </p>
      </header>

      <section className="cbt-subject-topics" aria-labelledby="cbt-subject-topics-title">
        <div className="cbt-subject-section-heading">
          <span>TOPIC PRACTICE</span>
          <h2 id="cbt-subject-topics-title">Topics currently available for {page.displayName}</h2>
          <p>Use these areas to guide your revision. For the complete official syllabus, consult <a href="https://ibass.jamb.gov.ng/" target="_blank" rel="noreferrer">JAMB's IBASS portal</a>.</p>
        </div>
        <ul className="cbt-subject-topic-list">
          {page.topics.map((topic) => <li key={topic}>{topic}</li>)}
        </ul>
      </section>

      <section className="cbt-subject-study" aria-labelledby="cbt-subject-study-title">
        <div className="cbt-subject-study-copy">
          <span>STUDY TIP</span>
          <h2 id="cbt-subject-study-title">Make each practice session count.</h2>
          <p>{page.studyTip}</p>
        </div>
        <div className="cbt-subject-study-card">
          <BookOpen size={22} aria-hidden="true" />
          <h3>Try a focused session</h3>
          <p>Choose a question count, attempt the questions and review the explanations after submitting.</p>
          <a href={practiceUrl}>Practise {page.displayName} <ArrowRight size={15} /></a>
        </div>
      </section>

      <section className="cbt-subject-faq" aria-labelledby="cbt-subject-faq-title">
        <div className="cbt-subject-section-heading">
          <span>QUICK ANSWERS</span>
          <h2 id="cbt-subject-faq-title">Questions about {page.displayName} practice</h2>
        </div>
        <div className="cbt-subject-faq-list">
          {page.faqs.map((faq) => (
            <details key={faq.question}>
              <summary>{faq.question}</summary>
              <p>{faq.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="cbt-subject-related" aria-labelledby="cbt-subject-related-title">
        <div className="cbt-subject-section-heading">
          <span>MORE SUBJECTS</span>
          <h2 id="cbt-subject-related-title">Explore other subject guides</h2>
        </div>
        <div className="cbt-subject-related-grid">
          {CBT_SUBJECT_PAGES.filter((subject) => subject.slug !== page.slug).map((subject) => (
            <a href={`/cbt/${subject.slug}`} key={subject.slug}>
              <span>{subject.displayName}</span>
              <ArrowRight size={15} aria-hidden="true" />
            </a>
          ))}
        </div>
      </section>

      <footer className="cbt-subject-footer-cta">
        <div>
          <h2>Ready to practise?</h2>
          <p>Open the CBT page with {page.displayName} already selected.</p>
        </div>
        <a className="cbt-subject-primary" href={practiceUrl}>Start subject practice <ArrowRight size={16} /></a>
      </footer>
    </main>
  );
}
