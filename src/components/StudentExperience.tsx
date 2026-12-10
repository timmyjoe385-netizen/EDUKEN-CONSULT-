import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft, ArrowRight, BookOpen, BriefcaseBusiness, CheckCircle2,
  ChevronRight, CircleHelp, GraduationCap, Headphones, Home,
  Laptop, MessageCircle, Search, Sparkles, X,
} from 'lucide-react';
import './StudentExperience.css';

type GuideTopic = {
  id: string;
  title: string;
  summary: string;
  icon: typeof BookOpen;
  steps: string[];
  action: string;
  href: string;
  note?: string;
};

const topics: GuideTopic[] = [
  {
    id: 'epin',
    title: 'Purchase a JAMB e-PIN',
    summary: 'How to find the right e-PIN service and submit a request.',
    icon: GraduationCap,
    steps: [
      'Sign in with the Google account you use for EDUKEN CONSULT.',
      'Open JAMB Services and find the correct option: UTME without Mock, UTME with Mock, or Direct Entry.',
      'Check the service card carefully. If it says Currently unavailable, the request button will be disabled. Contact EDUKEN to confirm availability instead of choosing a different service.',
      'If the service is available, select Request this service. Enter the candidate’s full name exactly as registered with JAMB and the JAMB profile code.',
      'Review the details before submitting. Never enter your NIN, password, OTP, or bank-card details in the request form.',
      'Follow the next instruction shown on the website. If a secure checkout is presented, check the amount and pay only through that checkout. Otherwise, wait for EDUKEN’s response.',
    ],
    action: 'Open JAMB Services',
    href: '/services#available-services',
    note: 'Submitting a request is not the same as purchasing an e-PIN. Keep your request reference and check My EDUKEN for updates.',
  },
  {
    id: 'request',
    title: 'Submit a service request',
    summary: 'Choose a service, provide the required details and submit correctly.',
    icon: CheckCircle2,
    steps: [
      'Sign in with Google before starting a service request.',
      'Open JAMB Services from the main menu or homepage.',
      'Read the service description, availability, price and requirements before selecting it.',
      'Complete only the fields requested on the form. Check spelling and registration details before submitting.',
      'Submit once and wait for the confirmation message. Avoid sending the same request repeatedly.',
    ],
    action: 'Browse available services',
    href: '/services',
    note: 'A service request is an enquiry or order record. Payment and fulfilment are separate steps shown by the website when applicable.',
  },
  {
    id: 'track',
    title: 'Track a request or document',
    summary: 'Find updates about a request you have already submitted.',
    icon: Search,
    steps: [
      'Sign in with the same Google account used when you submitted the request.',
      'Open My EDUKEN from the website menu.',
      'Find the Service Requests area and review the status and any message attached to your request.',
      'If EDUKEN has provided a document, check the private documents or deliverables area in your account.',
      'If the status has not changed or you need clarification, contact EDUKEN and include your request reference. Do not post private details publicly.',
    ],
    action: 'Open My EDUKEN',
    href: '/my-eduken',
  },
  {
    id: 'cbt',
    title: 'Use CBT Practice',
    summary: 'Start a practice session and review your performance.',
    icon: Laptop,
    steps: [
      'Open CBT Practice from the main menu.',
      'Follow the on-screen sign-in or identity instructions.',
      'Choose the practice format, subjects and question count available to you.',
      'Read the instructions before starting and manage your time during the test.',
      'Submit your answers and review the result or progress information shown after completion.',
    ],
    action: 'Open CBT Practice',
    href: '/cbt',
  },
  {
    id: 'opportunities',
    title: 'Find admissions and opportunities',
    summary: 'Explore scholarships, jobs, internships and school updates.',
    icon: BriefcaseBusiness,
    steps: [
      'Open Admissions for admission information and school updates.',
      'Open Opportunities for scholarships, grants, jobs, internships and related openings.',
      'Read the eligibility criteria, deadline and application instructions carefully.',
      'Use the official provider link where one is supplied. Confirm important requirements with the provider before sharing personal information or paying any fee.',
      'Save useful details or return to the page later to continue your research.',
    ],
    action: 'Explore opportunities',
    href: '/opportunities',
  },
  {
    id: 'account',
    title: 'Use your EDUKEN account',
    summary: 'Understand sign-in and your personal student workspace.',
    icon: Home,
    steps: [
      'Choose My EDUKEN from the website menu.',
      'Continue with Google using the account you want linked to your student activity.',
      'Use the same Google account whenever you return so your requests and progress remain connected.',
      'Review the information available in your dashboard, including service requests, documents, saved items and learning progress.',
      'Sign out on shared or public devices when you finish.',
    ],
    action: 'Open My EDUKEN',
    href: '/my-eduken',
  },
];

const tourSteps = [
  {
    title: 'Start from the homepage',
    text: 'The homepage brings together CBT Practice, JAMB Services, Admissions, Scholarships, Jobs and educational updates. Use the menu to move between sections.',
    action: 'Visit homepage',
    href: '/',
  },
  {
    title: 'Choose the service you need',
    text: 'Open JAMB Services, read the service description and check whether it is available before submitting a request.',
    action: 'Explore services',
    href: '/services',
  },
  {
    title: 'Keep track of your activity',
    text: 'My EDUKEN is your personal workspace for service requests, available documents, account information and student activity.',
    action: 'Open My EDUKEN',
    href: '/my-eduken',
  },
  {
    title: 'Keep learning and discovering',
    text: 'Use CBT Practice to prepare, and check Admissions and Opportunities for relevant education and career information.',
    action: 'Explore EDUKEN',
    href: '/cbt',
  },
];

export default function StudentExperience() {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState('');
  const [tour, setTour] = useState(false);
  const [tourIndex, setTourIndex] = useState(0);
  const [search, setSearch] = useState('');
  const [welcome, setWelcome] = useState(false);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem('eduken-student-guide-seen-v1')) {
        const timer = window.setTimeout(() => setWelcome(true), 1800);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // The guide remains available even when browser storage is disabled.
    }
  }, []);

  useEffect(() => {
    const openGuide = (event: Event) => {
      const detail = (event as CustomEvent<{ topic?: string }>).detail;
      setSelected(detail?.topic || '');
      setTour(false);
      setOpen(true);
      setWelcome(false);
    };
    window.addEventListener('eduken-open-student-guide', openGuide);
    return () => window.removeEventListener('eduken-open-student-guide', openGuide);
  }, []);

  const filteredTopics = useMemo(() => {
    const value = search.trim().toLowerCase();
    if (!value) return topics;
    return topics.filter(topic =>
      [topic.title, topic.summary, ...topic.steps].some(item => item.toLowerCase().includes(value))
    );
  }, [search]);

  const markSeen = () => {
    try { window.localStorage.setItem('eduken-student-guide-seen-v1', '1'); } catch { /* optional */ }
    setWelcome(false);
  };

  const showGuide = () => {
    markSeen();
    setOpen(true);
    setTour(false);
    setSelected('');
  };

  const startTour = () => {
    markSeen();
    setTour(true);
    setTourIndex(0);
    setSelected('');
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    setTour(false);
    setSelected('');
    markSeen();
  };

  const activeTopic = topics.find(topic => topic.id === selected);
  const activeTour = tourSteps[tourIndex];
  const ActiveIcon = activeTopic?.icon;

  return (
    <div className="eduken-guide-root">
      {welcome && !open ? (
        <div className="eduken-guide-welcome" role="status">
          <button className="eduken-guide-welcome-close" type="button" aria-label="Dismiss guide tip" onClick={markSeen}><X size={15} /></button>
          <strong>New to EDUKEN?</strong>
          <span>Get a quick tour or ask the Student Assistant.</span>
          <button type="button" onClick={startTour}>Take the quick tour <ArrowRight size={14} /></button>
        </div>
      ) : null}

      <button
        type="button"
        id="student-guide"
        className="eduken-guide-launcher"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => open ? close() : showGuide()}
      >
        {open ? <X size={19} /> : <CircleHelp size={20} />}
        <span>{open ? 'Close guide' : 'Need help?'}</span>
      </button>

      {open ? (
        <section className="eduken-guide-panel" role="dialog" aria-modal="false" aria-labelledby="eduken-guide-title">
          <header className="eduken-guide-header">
            <div className="eduken-guide-brand">
              <span className="eduken-guide-brand-icon"><Sparkles size={18} /></span>
              <div>
                <span>EDUKEN CONSULT</span>
                <strong id="eduken-guide-title">Student Assistant</strong>
              </div>
            </div>
            <button type="button" className="eduken-guide-close" aria-label="Close Student Assistant" onClick={close}><X size={19} /></button>
          </header>

          {tour ? (
            <div className="eduken-guide-body">
              <div className="eduken-guide-kicker">YOUR QUICK WEBSITE TOUR · {tourIndex + 1} OF {tourSteps.length}</div>
              <div className="eduken-guide-progress" aria-label={'Tour step ' + (tourIndex + 1) + ' of ' + tourSteps.length}>
                {tourSteps.map((step, index) => <span key={step.title} className={index <= tourIndex ? 'is-done' : ''} />)}
              </div>
              <h3>{activeTour.title}</h3>
              <p>{activeTour.text}</p>
              <a className="eduken-guide-primary" href={activeTour.href}>{activeTour.action} <ArrowRight size={16} /></a>
              <div className="eduken-guide-tour-actions">
                <button type="button" className="eduken-guide-secondary" disabled={tourIndex === 0} onClick={() => setTourIndex(index => Math.max(0, index - 1))}><ArrowLeft size={15} /> Back</button>
                {tourIndex < tourSteps.length - 1 ? (
                  <button type="button" className="eduken-guide-secondary" onClick={() => setTourIndex(index => Math.min(tourSteps.length - 1, index + 1))}>Next <ArrowRight size={15} /></button>
                ) : (
                  <button type="button" className="eduken-guide-secondary" onClick={close}>Finish tour <CheckCircle2 size={15} /></button>
                )}
              </div>
              <button type="button" className="eduken-guide-text-button" onClick={() => setTour(false)}>Back to Student Assistant</button>
            </div>
          ) : activeTopic ? (
            <div className="eduken-guide-body">
              <button type="button" className="eduken-guide-back" onClick={() => setSelected('')}><ArrowLeft size={15} /> All help topics</button>
              <div className="eduken-guide-topic-title">
                {ActiveIcon ? <span><ActiveIcon size={21} /></span> : null}
                <div><h3>{activeTopic.title}</h3><p>{activeTopic.summary}</p></div>
              </div>
              <ol className="eduken-guide-steps">
                {activeTopic.steps.map((step, index) => <li key={step}><span>{index + 1}</span><p>{step}</p></li>)}
              </ol>
              {activeTopic.note ? <div className="eduken-guide-note"><strong>Important</strong><span>{activeTopic.note}</span></div> : null}
              <a className="eduken-guide-primary" href={activeTopic.href}>{activeTopic.action} <ArrowRight size={16} /></a>
            </div>
          ) : (
            <div className="eduken-guide-body">
              <div className="eduken-guide-intro">
                <span className="eduken-guide-kicker">HOW CAN WE HELP YOU TODAY?</span>
                <h3>Let’s get you to the right place.</h3>
                <p>Choose what you want to do and follow the instructions.</p>
              </div>
              <button type="button" className="eduken-guide-tour-card" onClick={startTour}>
                <span><Sparkles size={19} /></span>
                <div><strong>Take a 60-second website tour</strong><small>See where everything is and how it works.</small></div>
                <ChevronRight size={18} />
              </button>
              <label className="eduken-guide-search">
                <Search size={17} />
                <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search for help…" aria-label="Search help topics" />
              </label>
              <div className="eduken-guide-topic-list">
                {filteredTopics.map(topic => {
                  const Icon = topic.icon;
                  return (
                    <button type="button" key={topic.id} onClick={() => { setSelected(topic.id); setSearch(''); }}>
                      <span className="eduken-guide-topic-icon"><Icon size={19} /></span>
                      <span><strong>{topic.title}</strong><small>{topic.summary}</small></span>
                      <ChevronRight size={17} />
                    </button>
                  );
                })}
                {filteredTopics.length === 0 ? <p className="eduken-guide-no-results">No matching guide found. Try another word or contact EDUKEN support.</p> : null}
              </div>
              <a className="eduken-guide-support" href="https://wa.me/2348129811733" target="_blank" rel="noreferrer"><MessageCircle size={17} /> Still need help? Contact EDUKEN <ArrowRight size={14} /></a>
            </div>
          )}
          <footer className="eduken-guide-footer">
            <span><Headphones size={14} /> Guidance for using EDUKEN CONSULT</span>
            <span>Education &amp; Knowledge</span>
          </footer>
        </section>
      ) : null}
    </div>
  );
}
