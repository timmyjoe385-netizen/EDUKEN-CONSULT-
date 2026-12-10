import React, { useEffect, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Award, BookOpen, BriefcaseBusiness, CheckCircle2,
  ChevronRight, CircleHelp, Clock3, Compass, GraduationCap, Headphones,
  Home, Newspaper, Search, Sparkles, UserRound, X
} from 'lucide-react';
import './StudentExperience.css';

type View = 'welcome' | 'tour' | 'assistant' | 'guide';
type GuideKey = 'account' | 'epin' | 'requests' | 'cbt' | 'admissions' | 'opportunities' | 'newsroom';

const SEEN_KEY = 'eduken-student-experience-tour-v1';
const SUPPORT_URL = 'https://wa.me/2348129811733';

const tourSteps = [
  {
    eyebrow: '01 · START HERE',
    title: 'Your EDUKEN homepage',
    description: 'The homepage is your starting point. Use the main menu to reach services, CBT practice, admissions, opportunities and educational updates.',
    href: '/',
    action: 'Go to homepage',
    icon: Home,
  },
  {
    eyebrow: '02 · GET SUPPORT',
    title: 'Find the service you need',
    description: 'Open JAMB Services, review the service description, current availability, price and requirements, then use the request form if the service is available.',
    href: '/services',
    action: 'Explore services',
    icon: GraduationCap,
  },
  {
    eyebrow: '03 · KEEP TRACK',
    title: 'Your My EDUKEN workspace',
    description: 'Sign in to view your service-request history, request updates and any documents EDUKEN has made available to your account.',
    href: '/my-eduken',
    action: 'Open My EDUKEN',
    icon: Compass,
  },
  {
    eyebrow: '04 · KEEP MOVING',
    title: 'Learn and discover opportunities',
    description: 'Practise with CBT, check admission guidance, explore scholarships and jobs, and read the latest education updates.',
    href: '/opportunities',
    action: 'Explore opportunities',
    icon: Award,
  },
];

const guides: Record<GuideKey, { title: string; intro: string; steps: string[]; note: string; href: string; action: string }> = {
  account: {
    title: 'Create or access your student account',
    intro: 'Your My EDUKEN workspace keeps your service requests and account-linked documents together.',
    steps: [
      'Open My EDUKEN from the website menu or homepage.',
      'Choose Continue with Google and select the Google account you want to use with EDUKEN.',
      'Complete any student profile or CBT username setup requested on the screen.',
      'Use the same Google account on future visits to find your service requests, progress and documents.',
    ],
    note: 'Never send your Google password or one-time verification code to anyone. Sign in only through the Google sign-in window on EDUKEN.',
    href: '/my-eduken',
    action: 'Open My EDUKEN',
  },
  epin: {
    title: 'Request a JAMB e-PIN',
    intro: 'Use the JAMB Services page to check the correct e-PIN option and submit a request when it is available.',
    steps: [
      'Open JAMB Services and find the correct option: UTME without mock, UTME with mock, or Direct Entry.',
      'Check that the option is marked Available and read the current price and requirements before continuing.',
      'Sign in with Google if requested. Enter your contact name and WhatsApp number (email is optional), then enter the candidate’s full name exactly as registered with JAMB and the JAMB profile code.',
      'Submit the request. If EDUKEN’s secure checkout opens, verify the service and amount, enter a receipt email if requested, and complete payment using the provider shown. If no checkout opens, keep your request reference and wait for EDUKEN to contact you.',
    ],
    note: 'If the e-PIN option is marked unavailable, do not submit a request or make a payment. Contact EDUKEN for confirmation. Never share your NIN, password, OTP or bank-card details in a service request.',
    href: '/services',
    action: 'Open JAMB Services',
  },
  requests: {
    title: 'Track a service request',
    intro: 'Your submitted requests are linked to your EDUKEN account.',
    steps: [
      'Sign in with the same Google account you used when submitting the request.',
      'Open My EDUKEN and find the Service Requests area.',
      'Check the request reference, service name and latest status shown there.',
      'If a secure checkout page opens, check the service, request reference and amount before paying. If no checkout is shown, wait for EDUKEN to contact you.',
      'If a document is provided after processing, return to My EDUKEN to access the document linked to your request.',
    ],
    note: 'A submitted request is not proof of payment or completed service. Do not pay twice if a request is still being reviewed; contact EDUKEN if you are unsure.',
    href: '/my-eduken',
    action: 'Open My EDUKEN',
  },
  cbt: {
    title: 'Use CBT Practice',
    intro: 'Practise with timed questions and review your performance after submitting an attempt.',
    steps: [
      'Open CBT Practice from the website menu.',
      'Choose the available practice mode and follow the on-screen subject instructions.',
      'Select your subjects and question count where those options are provided.',
      'Start the test, manage your time and submit when you finish.',
      'Review your result and use the feedback to guide your next practice session.',
    ],
    note: 'Use a stable internet connection and avoid refreshing the page while an attempt is in progress.',
    href: '/cbt',
    action: 'Open CBT Practice',
  },
  admissions: {
    title: 'Find admission guidance',
    intro: 'Use the Admissions section to explore published admission information and guidance.',
    steps: [
      'Open Admissions from the main menu.',
      'Browse the available school and programme information.',
      'Read eligibility details, dates and official application instructions carefully.',
      'Use the official institution or examination-board link provided for final confirmation and application.',
    ],
    note: 'Admission requirements and deadlines can change. Always confirm important details with the institution or official examination body.',
    href: '/admissions',
    action: 'Explore Admissions',
  },
  opportunities: {
    title: 'Find scholarships, jobs and internships',
    intro: 'The Opportunities hub brings published opportunities together in one place.',
    steps: [
      'Open Opportunities from the main menu.',
      'Browse scholarships, grants, jobs, internships, fellowships and competitions.',
      'Open a listing and check its eligibility criteria, closing date and application instructions.',
      'Apply through the official provider link and keep a copy of your submission.',
    ],
    note: 'EDUKEN shares opportunities for discovery. Check the provider’s official page before submitting personal information or paying any fee.',
    href: '/opportunities',
    action: 'Explore Opportunities',
  },
  newsroom: {
    title: 'Read educational updates',
    intro: 'The Newsroom contains EDUKEN announcements and educational updates.',
    steps: [
      'Open Newsroom or Educational Updates from the main menu.',
      'Use the available categories or search to find a relevant update.',
      'Open the full update and check its date and any official source links.',
      'Share the original EDUKEN update with classmates when useful.',
    ],
    note: 'For time-sensitive notices, read the full update and verify deadlines from the official source where one is provided.',
    href: '/newsroom',
    action: 'Open Newsroom',
  },
};

const assistantOptions: Array<{ key: GuideKey; title: string; description: string; icon: React.ElementType }> = [
  { key: 'account', title: 'Create or access my account', description: 'Sign in and find your student workspace.', icon: UserRound },
  { key: 'epin', title: 'Purchase a JAMB e-PIN', description: 'Check the service and submit a request.', icon: GraduationCap },
  { key: 'requests', title: 'Track my service request', description: 'See where your submitted request stands.', icon: Clock3 },
  { key: 'cbt', title: 'Practise with CBT', description: 'Find and start a practice session.', icon: BookOpen },
  { key: 'admissions', title: 'Admission guidance', description: 'Find school and admission information.', icon: Search },
  { key: 'opportunities', title: 'Scholarships and jobs', description: 'Discover opportunities and application steps.', icon: BriefcaseBusiness },
  { key: 'newsroom', title: 'Educational updates', description: 'Read notices and announcements.', icon: Newspaper },
];

export default function StudentExperience() {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>('welcome');
  const [tourStep, setTourStep] = useState(0);
  const [guideKey, setGuideKey] = useState<GuideKey>('epin');

  useEffect(() => {
    let timer: number | undefined;
    try {
      if (window.location.pathname === '/' && !window.localStorage.getItem(SEEN_KEY)) {
        timer = window.setTimeout(() => {
          // Do not stack the first-visit tour over the existing browser-notification invitation.
          if (document.querySelector('[aria-label="Allow EDUKEN notifications"]')) return;
          setView('welcome');
          setOpen(true);
        }, 1400);
      }
    } catch {
      // The guide remains available from the floating Help button if storage is blocked.
    }
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        try { window.localStorage.setItem(SEEN_KEY, '1'); } catch { /* guide remains available */ }
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const markSeen = () => {
    try { window.localStorage.setItem(SEEN_KEY, '1'); } catch { /* continue without persistence */ }
  };

  const closeGuide = () => {
    markSeen();
    setOpen(false);
  };

  const openAssistant = () => {
    markSeen();
    setView('assistant');
    setOpen(true);
  };

  useEffect(() => {
    const openFromNavigation = () => {
      try { window.localStorage.setItem(SEEN_KEY, '1'); } catch { /* guide remains available */ }
      setView('assistant');
      setOpen(true);
    };
    window.addEventListener('eduken:open-student-help', openFromNavigation);
    return () => window.removeEventListener('eduken:open-student-help', openFromNavigation);
  }, []);

  const selectGuide = (key: GuideKey) => {
    setGuideKey(key);
    setView('guide');
  };

  const step = tourSteps[tourStep];
  const guide = guides[guideKey];

  return (
    <>
      <button
        type="button"
        className="eduken-student-help-trigger"
        onClick={openAssistant}
        aria-label="Open EDUKEN Student Assistant"
        title="Student help"
      >
        <CircleHelp size={19} aria-hidden="true" />
        <span>Student Help</span>
      </button>

      {open && (
        <div className="eduken-student-help-backdrop" onMouseDown={event => {
          if (event.target === event.currentTarget) closeGuide();
        }}>
          <section
            className="eduken-student-help-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="eduken-student-help-title"
          >
            <header className="eduken-student-help-header">
              <div className="eduken-student-help-brand">
                <span className="eduken-student-help-mark"><GraduationCap size={21} /></span>
                <span><strong>EDUKEN STUDENT EXPERIENCE</strong><small>Your guide around EDUKEN CONSULT</small></span>
              </div>
              <button type="button" className="eduken-student-help-close" onClick={closeGuide} aria-label="Close student guide"><X size={19} /></button>
            </header>

            {view === 'welcome' && (
              <div className="eduken-student-help-content">
                <span className="eduken-student-help-kicker"><Sparkles size={14} /> FIRST TIME HERE?</span>
                <h2 id="eduken-student-help-title">Welcome. Let’s make EDUKEN easy to use.</h2>
                <p>Take a quick tour to see where to find services, CBT practice, admission guidance and opportunities. You can open this guide again whenever you need help.</p>
                <div className="eduken-student-help-welcome-actions">
                  <button type="button" className="eduken-student-help-primary" onClick={() => { markSeen(); setTourStep(0); setView('tour'); }}>Take the quick tour <ArrowRight size={16} /></button>
                  <button type="button" className="eduken-student-help-secondary" onClick={closeGuide}>Not now</button>
                </div>
              </div>
            )}

            {view === 'tour' && (
              <div className="eduken-student-help-content">
                <div className="eduken-student-help-progress" aria-label={`Tour step ${tourStep + 1} of ${tourSteps.length}`}>
                  {tourSteps.map((item, index) => <span key={item.eyebrow} className={index <= tourStep ? 'is-active' : ''} />)}
                </div>
                <span className="eduken-student-help-kicker">{step.eyebrow}</span>
                <div className="eduken-student-help-tour-icon"><step.icon size={25} /></div>
                <h2 id="eduken-student-help-title">{step.title}</h2>
                <p>{step.description}</p>
                <a className="eduken-student-help-primary eduken-student-help-link" href={step.href}>{step.action} <ArrowRight size={16} /></a>
                <div className="eduken-student-help-tour-actions">
                  <button type="button" className="eduken-student-help-secondary" onClick={() => setTourStep(current => Math.max(0, current - 1))} disabled={tourStep === 0}><ArrowLeft size={15} /> Back</button>
                  {tourStep < tourSteps.length - 1
                    ? <button type="button" className="eduken-student-help-secondary" onClick={() => setTourStep(current => Math.min(tourSteps.length - 1, current + 1))}>Next <ArrowRight size={15} /></button>
                    : <button type="button" className="eduken-student-help-primary" onClick={closeGuide}>Finish tour <CheckCircle2 size={16} /></button>}
                </div>
              </div>
            )}

            {view === 'assistant' && (
              <div className="eduken-student-help-content">
                <span className="eduken-student-help-kicker"><Sparkles size={14} /> STUDENT ASSISTANT</span>
                <h2 id="eduken-student-help-title">What would you like to do?</h2>
                <p>Choose a task and follow the steps. You can return here whenever you need help.</p>
                <div className="eduken-student-help-options">
                  {assistantOptions.map(option => {
                    const Icon = option.icon;
                    return (
                      <button type="button" className="eduken-student-help-option" key={option.key} onClick={() => selectGuide(option.key)}>
                        <span className="eduken-student-help-option-icon"><Icon size={19} /></span>
                        <span><strong>{option.title}</strong><small>{option.description}</small></span>
                        <ChevronRight size={17} />
                      </button>
                    );
                  })}
                </div>
                <a className="eduken-student-help-contact" href={SUPPORT_URL} target="_blank" rel="noreferrer"><Headphones size={16} /> Still need help? Contact EDUKEN support</a>
              </div>
            )}

            {view === 'guide' && (
              <div className="eduken-student-help-content">
                <button type="button" className="eduken-student-help-back" onClick={() => setView('assistant')}><ArrowLeft size={15} /> All help topics</button>
                <span className="eduken-student-help-kicker">STEP-BY-STEP GUIDE</span>
                <h2 id="eduken-student-help-title">{guide.title}</h2>
                <p>{guide.intro}</p>
                <ol className="eduken-student-help-steps">
                  {guide.steps.map((item, index) => <li key={item}><span>{index + 1}</span><p>{item}</p></li>)}
                </ol>
                <div className="eduken-student-help-note"><strong>Important</strong><p>{guide.note}</p></div>
                <a className="eduken-student-help-primary eduken-student-help-link" href={guide.href}>{guide.action} <ArrowRight size={16} /></a>
              </div>
            )}
            <footer className="eduken-student-help-footer">
              <span>EDUKEN CONSULT · Your Trusted Plug for Educational Updates, Admissions & Opportunities</span>
              <button type="button" onClick={closeGuide}>Close</button>
            </footer>
          </section>
        </div>
      )}
    </>
  );
}
