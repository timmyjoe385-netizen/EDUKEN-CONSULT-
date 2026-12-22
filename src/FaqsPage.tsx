import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

type Faq = {
  id: string;
  question?: string;
  answer?: string;
  category?: string;
  status?: string;
};

export default function FaqsPage({ faqs, loading }: { faqs: Faq[]; loading: boolean }) {
  const [openFaq, setOpenFaq] = useState<string | null>(null);
  const publishedFaqs = faqs.filter((faq) =>
    faq.status === 'PUBLISHED' &&
    String(faq.question ?? '').trim() &&
    String(faq.answer ?? '').trim()
  );

  return (
    <main className="faq-page">
      <section id="faq" className="faq section">
        <div className="section-head">
          <div>
            <span className="kicker">EDUKEN HELP CENTRE</span>
            <h2>Frequently asked questions.</h2>
          </div>
          <p>Clear answers about EDUKEN services, admissions information, opportunities and student support.</p>
        </div>

        {loading ? <p role="status">Loading published questions…</p> : null}
        {!loading && publishedFaqs.length === 0 ? (
          <p>No questions have been published yet. Contact EDUKEN if you need help with a specific request.</p>
        ) : null}

        {publishedFaqs.map((faq, index) => {
          const id = String(faq.id || `faq-${index + 1}`);
          const answerId = `faq-answer-${index + 1}`;
          const expanded = openFaq === id;
          return (
            <div className="faq-row" key={id}>
              <button type="button" aria-expanded={expanded} aria-controls={answerId} onClick={() => setOpenFaq(expanded ? null : id)}>
                <span>{faq.question}</span>
                <ChevronDown className={expanded ? 'rot' : ''} aria-hidden="true" />
              </button>
              {expanded ? <p id={answerId}>{faq.answer}</p> : null}
            </div>
          );
        })}
      </section>

      <section className="section faq-page__next-steps">
        <div className="section-head">
          <div>
            <span className="kicker">NEED MORE GUIDANCE?</span>
            <h2>Find the right next step.</h2>
          </div>
          <p>Explore the relevant EDUKEN section or contact the team for personal guidance.</p>
        </div>
        <div className="final-actions">
          <a className="primary" href="/admissions">Explore admissions</a>
          <a className="primary" href="/opportunities">Browse opportunities</a>
          <a className="primary" href="/services">View services</a>
          <a className="primary" href="/#contact">Request guidance</a>
        </div>
      </section>
    </main>
  );
}
