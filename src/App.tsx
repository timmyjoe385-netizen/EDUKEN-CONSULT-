import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import RichContent, { cleanArticleText } from './components/RichContent';
import ContentCategoryPage from './components/ContentCategoryPage';
import './eduken-readability.css';
import './homepage-visual-redesign.css';
import './eduken-nexus-motion.css';
import './eduken-nexus-sections.css';
import './eduken-admin-cbt-refresh.css';
import { analyticsApi, api, auth, usesIsolatedTestBackend } from './lib/api';
import { installAnalyticsTracking, trackEvent } from './lib/analytics';
import { formatNigeriaDate } from './lib/date-format';
import { formatPublicDate, matchesUpdateCategory, safeExternalUrl } from './lib/public-content';
import BrowserPushInvitation from './components/BrowserPushInvitation';
import StudentExperience from './components/StudentExperience';
import CbtPage from './CbtPage';
import EbookStore from './EbookStore';
import AcademyLibrary from './AcademyLibrary';
import GuidesResourcesPage from './GuidesResourcesPage';
import CbtSubjectPage from './CbtSubjectPage';
import { CBT_SUBJECT_PAGES, getCbtSubjectPage } from './lib/cbt-subject-pages';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  BriefcaseBusiness,
  CheckCircle2,
  ChevronDown,
  GraduationCap,
  Home,
  Laptop,
  LayoutDashboard,
  Newspaper,
  LogOut,
  Menu,
  MessageCircle,
  Monitor,
  Plus,
  Search,
  School,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  UserRound,
  X,
} from 'lucide-react';
const PlatformHub = lazy(() => import('./PlatformHub'));
const AdmissionsPage = lazy(() => import('./AdmissionsPage'));
const OpportunitiesPage = lazy(() => import('./OpportunitiesPage'));
const NewsroomPage = lazy(() => import('./NewsroomPage'));
const FaqsPage = lazy(() => import('./FaqsPage'));
const CertificateVerificationPage = lazy(() => import('./CertificateVerificationPage'));
const AggregateCalculator = lazy(() => import('./AggregateCalculator'));
const CbtQuestionBankAdmin = lazy(() => import('./CbtQuestionBankAdmin'));
const PaymentsAdmin = lazy(() => import('./PaymentsAdmin'));
const QuickDraftInbox = lazy(() => import('./QuickDraftInbox'));
const CbtMonitoringAdmin = lazy(() => import('./CbtMonitoringAdmin'));
const CbtWeeklyRecognitionAdmin = lazy(() => import('./CbtWeeklyRecognitionAdmin'));
const AcademyEbookAdmin = lazy(() => import('./AcademyEbookAdmin'));

const SectionLoading = () => <div className="section-loading" role="status" aria-live="polite">Loading this section…</div>;
import { JAMB_SERVICE_TEMPLATES, jambServiceFieldsFor, isJambCatalogueService, jambServiceDefaultAvailability, jambServicePublicRequirements } from './lib/jamb-service-catalogue.mjs';

const isPublicJambCatalogueService = (service: any) => {
  if (!isJambCatalogueService(service)) return false;
  const name = String(service?.name || '').trim();
  return !(service?.is_test_only === true || String(service?.is_test_only).toLowerCase() === 'true' || service?.is_test_service === true || /\btest\s*only\b|synthetic service/i.test(name));
};

const serviceActionLabel = (service: Item, available: boolean, hasPrice: boolean) => {
  if (!available) return 'Currently unavailable';
  if (/e-pin/i.test(String(service?.name || '')) && hasPrice) return 'Start e-PIN order';
  return hasPrice ? 'Request this service' : 'Enquire about this service';
};

const WA = 'https://wa.me/2348129811733';
const channel = 'https://whatsapp.com/channel/0029VbCwMut3WHTfyxih1U0g';

const EMAIL_ALERT_TOPICS = [
  ['admissions', 'Admissions'],
  ['scholarships-grants', 'Scholarships & grants'],
  ['jobs-internships', 'Jobs & internships'],
  ['remote-opportunities', 'Remote opportunities'],
  ['educational-updates', 'Educational updates'],
  ['career-mentorship', 'Career & mentorship'],
] as const;

type Item = Record<string, any> & { id: string };
type Content = {
  opportunities: Item[];
  admissions: Item[];
  updates: Item[];
  faqs: Item[];
  services: Item[];
};

const DEFAULT_SYSTEM_SETTINGS = {
  subscriberNotificationsEnabled: true,
  deadlineEmailAlertsEnabled: true,
  defaultNotifyOnPublish: false,
};

type SystemSettings = typeof DEFAULT_SYSTEM_SETTINGS;

const emptyContent: Content = {
  opportunities: [],
  admissions: [],
  updates: [],
  faqs: [],
  services: [],
};



function App() {
  const [menu, setMenu] = useState(false);
  const [studentSignedIn, setStudentSignedIn] = useState(() => auth.isSignedIn());

  // Reflect successful sign-in, token refresh, and logout immediately in the drawer.
  useEffect(() => {
    const syncStudentSession = () => setStudentSignedIn(auth.isSignedIn());
    window.addEventListener('eduken-auth-changed', syncStudentSession);
    window.addEventListener('storage', syncStudentSession);
    window.addEventListener('focus', syncStudentSession);
    return () => {
      window.removeEventListener('eduken-auth-changed', syncStudentSession);
      window.removeEventListener('storage', syncStudentSession);
      window.removeEventListener('focus', syncStudentSession);
    };
  }, []);

  const handleStudentLogout = async () => {
    await auth.signOut();
    setStudentSignedIn(false);
    setMenu(false);
    window.location.assign('/');
  };

  // Keep the page behind the mobile drawer stationary while its own panel scrolls.
  // Restore the exact previous inline overflow value when the drawer closes or unmounts.
  useEffect(() => {
    if (!menu) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenu(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [menu]);
  const [servicesMenuOpen, setServicesMenuOpen] = useState(false);
  const isServicesPage = window.location.pathname.replace(/\/+$/, '') === '/services';
  const categoryPageSlug = window.location.pathname.replace(/\/+$/, '').slice(1);
  const isContentCategoryPage = ['jamb-news', 'scholarships', 'education-news', 'school-updates', 'jobs-internships'].includes(categoryPageSlug);
  const [oppFilter, setOppFilter] = useState('All');
  const [updateFilter, setUpdateFilter] = useState('All updates');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [content, setContent] = useState<Content>(emptyContent);
  const [loading, setLoading] = useState(true);
  const [contentLoadFailed, setContentLoadFailed] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [adminView, setAdminView] = useState(false);
  const [adminTab, setAdminTab] = useState('overview');
  const [adminNavOpen, setAdminNavOpen] = useState(false);

  useEffect(() => {
    if (!adminNavOpen) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAdminNavOpen(false);
    };
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [adminNavOpen]);

  // Reuse OAuth callback processing across React StrictMode effect replay.
  const oauthCallbackPromiseRef = useRef<Promise<any> | null>(null);
  const [systemSettings, setSystemSettings] = useState<SystemSettings>(DEFAULT_SYSTEM_SETTINGS);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState('');
  const [adminItems, setAdminItems] = useState<Item[]>([]);
  const [consultations, setConsultations] = useState<Item[]>([]);
  const [serviceRequests, setServiceRequests] = useState<Item[]>([]);
  const [uploadingDeliverableFor, setUploadingDeliverableFor] = useState<string | null>(null);
  const [deliverableAdminMessage, setDeliverableAdminMessage] = useState('');
  const [selectedService, setSelectedService] = useState<Item | null>(null);
  const [serviceForm, setServiceForm] = useState<Record<string, string>>({});
  const [serviceSubmitting, setServiceSubmitting] = useState(false);
  const [customerSignInRequest, setCustomerSignInRequest] = useState(0);
  const [customerSignInOpen, setCustomerSignInOpen] = useState(false);
  const [customerSignInMessage, setCustomerSignInMessage] = useState('');
  const [servicesCustomerSignInOpen, setServicesCustomerSignInOpen] = useState(false);
  const [servicesCustomerSignInMessage, setServicesCustomerSignInMessage] = useState('');
  const [paymentPage, setPaymentPage] = useState(() => window.location.pathname.replace(/\/+$/, '') === '/make-payments');
  const [checkoutSession, setCheckoutSession] = useState<any>(null);
  const [paymentEmail, setPaymentEmail] = useState('');
  const [paymentProvider, setPaymentProvider] = useState<'paystack' | 'flutterwave'>('flutterwave');
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState('');
  const [addingServiceTemplates, setAddingServiceTemplates] = useState(false);
  const [alertEmail, setAlertEmail] = useState('');
  const [alertTopics, setAlertTopics] = useState<string[]>(['admissions', 'scholarships-grants', 'jobs-internships']);
  const [alertSubmitting, setAlertSubmitting] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');
  const [pendingEmailAction, setPendingEmailAction] = useState<{ type: 'verify' | 'unsubscribe'; token: string } | null>(null);
  const [emailActionSubmitting, setEmailActionSubmitting] = useState(false);
  const [form, setForm] = useState<Record<string, any>>({});
  const contentEditorRef = useRef<HTMLTextAreaElement | null>(null);
  const serviceDeepLinkHandled = useRef(false);

  const formatAdminText = (field: string, kind: 'bold' | 'heading' | 'bullet') => {
    const textarea = contentEditorRef.current;
    const value = String(form[field] ?? '');
    const start = textarea?.selectionStart ?? value.length;
    const end = textarea?.selectionEnd ?? value.length;
    const selected = value.slice(start, end);
    let next = value;
    let cursorStart = start;
    let cursorEnd = end;
    if (kind === 'bold') {
      const phrase = selected || 'important text';
      const replacement = '**' + phrase + '**';
      next = value.slice(0, start) + replacement + value.slice(end);
      cursorStart = start + 2;
      cursorEnd = cursorStart + phrase.length;
    } else {
      const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
      const prefix = kind === 'heading' ? '## ' : '- ';
      next = value.slice(0, lineStart) + prefix + value.slice(lineStart);
      cursorStart = start + prefix.length;
      cursorEnd = end + prefix.length;
    }
    setForm(current => ({ ...current, [field]: next }));
    window.requestAnimationFrame(() => {
      contentEditorRef.current?.focus();
      contentEditorRef.current?.setSelectionRange(cursorStart, cursorEnd);
    });
  };
  const [deleteTarget, setDeleteTarget] = useState<{ item: Item; table: string } | null>(null);
  const [deletingAdmin, setDeletingAdmin] = useState(false);
  const [adminTrashItems, setAdminTrashItems] = useState<Item[]>([]);
  const [trashLoading, setTrashLoading] = useState(false);
  const [trashBusyId, setTrashBusyId] = useState<string | null>(null);
  const [selectedTrashIds, setSelectedTrashIds] = useState<string[]>([]);
  const [selectedAdminContentIds, setSelectedAdminContentIds] = useState<string[]>([]);
  const [savingAdminMode, setSavingAdminMode] = useState<'draft' | 'publish' | 'preserve' | null>(null);
  const [analyticsSummary, setAnalyticsSummary] = useState<any>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState('');
  const [systemHealth, setSystemHealth] = useState<{ checkedAt: string; checks: Array<{ name: string; status: string; checkedAt: string; detail: string }> } | null>(null);
  const [systemHealthLoading, setSystemHealthLoading] = useState(false);
  const [systemHealthError, setSystemHealthError] = useState('');
  const [browserPushTestLoading, setBrowserPushTestLoading] = useState(false);
  const [browserPushTestMessage, setBrowserPushTestMessage] = useState('');
  const [analyticsDays, setAnalyticsDays] = useState(30);
  const [articleSlug, setArticleSlug] = useState('');
  const [admissionId, setAdmissionId] = useState('');
  const [shareCopied, setShareCopied] = useState(false);
  const [shareDraft, setShareDraft] = useState('');
  const [installPrompt, setInstallPrompt] = useState<Event | null>(null);
  const [installOpen, setInstallOpen] = useState(false);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    const path = window.location.pathname.replace(/\/+$/, '') || '/';
    const pages: Record<string, { title: string; description: string }> = {
      '/': { title: 'EDUKEN CONSULT — Education, Admissions & Opportunities', description: 'Find educational updates, admissions guidance, scholarships, jobs, internships, JAMB services and CBT practice with EDUKEN CONSULT.' },
      '/admissions': { title: 'Admission Guidance & Updates | EDUKEN CONSULT', description: 'Explore admission notices, screening updates and practical guidance for Nigerian students.' },
      '/opportunities': { title: 'Scholarships, Jobs & Opportunities | EDUKEN CONSULT', description: 'Discover published scholarships, grants, jobs, internships and fellowships for students and graduates.' },
      '/scholarships': { title: 'Scholarships & Grants | EDUKEN CONSULT', description: 'Explore scholarships, grants, bursaries and fellowships published for students and graduates.' },
      '/jobs-internships': { title: 'Internships & Jobs | EDUKEN CONSULT', description: 'Find job openings, internships, graduate roles and career opportunities.' },
      '/school-updates': { title: 'School & Institution Updates | EDUKEN CONSULT', description: 'Read notices and announcements from universities, polytechnics, colleges and other institutions.' },
      '/education-news': { title: 'Educational News & Updates | EDUKEN CONSULT', description: 'Stay informed with educational news and important student-focused announcements.' },
      '/jamb-news': { title: 'JAMB & UTME Updates | EDUKEN CONSULT', description: 'Follow JAMB, UTME, examination and registration updates for candidates.' },
      '/newsroom': { title: 'EDUKEN Newsroom — Education Updates | EDUKEN CONSULT', description: 'Read education updates, admission notices and student-focused news published by EDUKEN CONSULT.' },
      '/services': { title: 'JAMB & Educational Services | EDUKEN CONSULT', description: 'Explore JAMB registration support, document services and educational guidance from EDUKEN CONSULT.' },
      '/cbt': { title: 'EDUKEN CBT Practice — Exam Preparation', description: 'Practise UTME subjects and prepare for examinations with EDUKEN CBT.' },
      '/aggregate-calculator': { title: 'Admission Aggregate Calculator | EDUKEN CONSULT', description: 'Estimate your admission screening aggregate using available institutional formulas.' },
      '/faqs': { title: 'Frequently Asked Questions | EDUKEN CONSULT', description: 'Find answers to common questions about EDUKEN services, CBT practice, admissions and student support.' },
      '/guides-resources': { title: 'Guides & Resources | EDUKEN CONSULT', description: 'Find practical education guides, useful links and student resources for admissions, opportunities, JAMB services and learning.' },
      '/ebooks': { title: 'EDUKEN Ebook Library | EDUKEN Academy', description: 'Browse EDUKEN subject ebooks with at least 500 verified questions and answers, secure access and Premium benefits.' },
      '/my-library': { title: 'My Ebook Library | EDUKEN Academy', description: 'Sign in to access ebooks purchased or claimed through EDUKEN Academy. Your purchased and claimed ebooks remain available in your private library.' },
    };
    const subjectPageMeta = CBT_SUBJECT_PAGES.find((item) => path === `/cbt/${item.slug}`);
    const meta = subjectPageMeta ? { title: subjectPageMeta.seoTitle, description: subjectPageMeta.seoDescription } : pages[path] || pages['/'];
    document.title = meta.title;
    const setMeta = (name: string, content: string, property = false) => {
      const selector = property ? `meta[property="${name}"]` : `meta[name="${name}"]`;
      let element = document.head.querySelector<HTMLMetaElement>(selector);
      if (!element) { element = document.createElement('meta'); if (property) element.setAttribute('property', name); else element.name = name; document.head.appendChild(element); }
      element.content = content;
    };
    const canonicalUrl = new URL(path === '/' ? '/' : path, window.location.origin).toString();
    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.appendChild(canonical); }
    canonical.href = canonicalUrl;
    setMeta('robots', path === '/my-library' ? 'noindex, nofollow' : 'index, follow');
    setMeta('description', meta.description);
    setMeta('og:title', meta.title, true);
    setMeta('og:description', meta.description, true);
    setMeta('og:url', canonicalUrl, true);
    setMeta('og:type', 'website', true);
    setMeta('twitter:card', 'summary');
    setMeta('twitter:title', meta.title);
    setMeta('twitter:description', meta.description);

    const pageSchema = {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: meta.title,
      description: meta.description,
      url: canonicalUrl,
      isPartOf: {
        '@type': 'WebSite',
        name: 'EDUKEN CONSULT',
        url: window.location.origin + '/',
      },
    };
    let pageSchemaElement = document.getElementById('eduken-page-schema') as HTMLScriptElement | null;
    if (!pageSchemaElement) {
      pageSchemaElement = document.createElement('script');
      pageSchemaElement.id = 'eduken-page-schema';
      pageSchemaElement.type = 'application/ld+json';
      document.head.appendChild(pageSchemaElement);
    }
    pageSchemaElement.textContent = JSON.stringify(pageSchema) ?? '{}';
  }, []);

  useEffect(() => {
    if (customerSignInRequest > 0) {
      setCustomerSignInMessage('');
      setCustomerSignInOpen(true);
    }
  }, [customerSignInRequest]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = 'light';
    root.dataset.themePreference = 'light';
    root.style.colorScheme = 'light';
    try {
      window.localStorage.removeItem('eduken-theme');
    } catch {
      // The light theme remains active for this session if storage is unavailable.
    }
  }, []);

  const navigationJambServices = useMemo(() => {
    const databaseServices = Array.isArray(content.services)
      ? content.services.filter(service => {
          if (!isJambCatalogueService(service)) return false;
          const name = String(service?.name || '').trim();
          const isTestOnly = service?.is_test_only === true ||
            String(service?.is_test_only).toLowerCase() === 'true' ||
            service?.is_test_service === true ||
            /\btest\s*only\b|synthetic service/i.test(name);
          return !isTestOnly;
        })
      : [];
    const templateNames = JAMB_SERVICE_TEMPLATES.flatMap(template => [template.name, ...template.legacyNames].map(name => name.trim().toLowerCase()));
    const catalogueServices = JAMB_SERVICE_TEMPLATES.map(template => {
      const aliases = [template.name, ...template.legacyNames].map(name => name.trim().toLowerCase());
      const existing = databaseServices.find(service => aliases.includes(String(service.name || '').trim().toLowerCase()));
      return existing
        ? { ...template, ...existing, name: template.name, is_navigation_only: false }
        : { ...template, id: template.name, is_navigation_only: true };
    });
    const additionalServices = databaseServices.filter(service => !templateNames.includes(String(service.name || '').trim().toLowerCase()));
    return [...catalogueServices, ...additionalServices].sort((left, right) => String(left.name || '').localeCompare(String(right.name || '')));
  }, [content.services]);

  const jambServiceMenuHref = (service: Item) => service.is_navigation_only
    ? '/services#available-services'
    : `/services?requestService=${encodeURIComponent(String(service.id || service.name))}#service-${encodeURIComponent(String(service.name || ''))}`;

  const sharedPublicNavigation = (
    <>
      <BrowserPushInvitation />
      <StudentExperience />
      <header className={menu ? "nav hybrid-nav is-menu-open" : "nav hybrid-nav"}>
      {menu && <button className="mobile-drawer-backdrop" type="button" aria-label="Dismiss navigation backdrop" tabIndex={-1} onClick={() => setMenu(false)} />}
      <a className="brand" href="/" onClick={() => setMenu(false)}>
        <img className="brand-logo" src="./icons/icon.svg" alt="EDUKEN CONSULT" />
        <span>EDUKEN <b>CONSULT</b></span>
      </a>
      <nav id="primary-navigation" className={menu ? 'nav-links mobile-drawer-links open' : 'nav-links mobile-drawer-links'} aria-label="Mobile main navigation">
        <div className="mobile-drawer-heading">
          <span className="mobile-drawer-brand">EDUKEN <b>CONSULT</b></span>
          <span className="mobile-drawer-tagline">Your Education. Your Future.</span>
        </div>
        <div className="mobile-nav-group-label">EXPLORE EDUKEN</div>
        <a href="/" onClick={() => setMenu(false)}><Home size={19} /><span><strong>Home</strong><small>Return to the EDUKEN homepage.</small></span></a>
        <a href="/my-eduken" onClick={() => setMenu(false)}><Users size={19} /><span><strong>My EDUKEN</strong><small>Your student workspace and account.</small></span></a>
        <a href="/cbt" onClick={() => setMenu(false)}><Monitor size={19} /><span><strong>CBT Practice</strong><small>Practise and prepare for examinations.</small></span></a>
        <a href="/aggregate-calculator" onClick={() => setMenu(false)}><Calculator size={19} /><span><strong>Aggregate Calculator</strong><small>Estimate your admission aggregate.</small></span></a>
        <a href="/services" onClick={() => setMenu(false)}><GraduationCap size={19} /><span><strong>JAMB Services</strong><small>Registration and document support.</small></span></a>
        <details className="mobile-service-details">
          <summary>Browse individual JAMB services <ChevronDown size={15} /></summary>
          <div className="mobile-service-submenu" aria-label="Available JAMB services">
            {navigationJambServices.map((service) => (
              <a key={service.id || service.name} href={jambServiceMenuHref(service)} onClick={() => setMenu(false)}>
                <span>{service.name}</span><small>{service.is_available === false ? 'Currently unavailable' : service.is_navigation_only ? 'View available services' : 'Open request form'}</small>
              </a>
            ))}
          </div>
        </details>
        <a href="/admissions" onClick={() => setMenu(false)}><School size={19} /><span><strong>Admissions</strong><small>Admission guidance and school updates.</small></span></a>
        <a href="/opportunities" onClick={() => setMenu(false)}><BriefcaseBusiness size={19} /><span><strong>Opportunities</strong><small>Scholarships, grants, jobs and internships.</small></span></a>
        <a href="/newsroom" onClick={() => setMenu(false)}><Newspaper size={19} /><span><strong>Educational Updates</strong><small>News and announcements.</small></span></a>
        <div className="mobile-nav-group-label">HELP</div>
        <a href={WA} target="_blank" rel="noreferrer" onClick={() => setMenu(false)}><MessageCircle size={19} /><span><strong>Help & Support</strong><small>Contact EDUKEN for assistance.</small></span></a>
        <div className="mobile-nav-group-label">YOUR ACCOUNT</div>
        {studentSignedIn ? (
          <>
            <a href="/my-eduken" onClick={() => setMenu(false)}><UserRound size={19} /><span><strong>My Account</strong><small>Open your student dashboard, CBT history, results and achievements.</small></span></a>
            <button type="button" className="mobile-drawer-logout" onClick={() => void handleStudentLogout()}><LogOut size={19} /><span><strong>Logout</strong><small>Securely sign out of this EDUKEN account.</small></span></button>
          </>
        ) : (
          <>
            <a href="/my-eduken?account=login" onClick={() => setMenu(false)}><UserRound size={19} /><span><strong>Login</strong><small>Sign in to your existing EDUKEN account.</small></span></a>
            <a href="/my-eduken?account=register" onClick={() => setMenu(false)}><Plus size={19} /><span><strong>Register</strong><small>Create an EDUKEN account for CBT and student features.</small></span></a>
          </>
        )}
      </nav>
      <nav id="desktop-primary-navigation" className="desktop-primary-links" aria-label="Main navigation">
        <a href="/">Home</a>
        <a href="/my-eduken">My EDUKEN</a>
        <a href="/cbt">CBT Practice</a>
        <a href="/aggregate-calculator">Aggregate Calculator</a>
        <a href="/admissions">Admissions</a>
        <a href="/opportunities">Opportunities</a>
        <a href="/newsroom">Newsroom</a>
        <div className="desktop-services-menu">
          <button type="button" className="desktop-services-trigger" aria-label="Browse EDUKEN services" aria-expanded={servicesMenuOpen} aria-controls="eduken-services-menu" onClick={() => setServicesMenuOpen(open => !open)}>
            JAMB Services <ChevronDown size={14} />
          </button>
          {servicesMenuOpen && <div id="eduken-services-menu" className="desktop-services-menu__panel">
            <a href="/services" onClick={() => setServicesMenuOpen(false)}>View all services</a>
            {navigationJambServices.map(service => (
              <a key={service.id || service.name} href={jambServiceMenuHref(service)} onClick={() => setServicesMenuOpen(false)}>
                <span>{service.name}</span><small>{service.is_available === false ? 'Unavailable' : service.is_navigation_only ? 'View available' : 'Available'}</small>
              </a>
            ))}
          </div>}
        </div>
      </nav>
      <div className="auth-nav-actions"><a className="header-sign-in" href="/my-eduken">My EDUKEN</a></div>
      <button type="button" className="menu-btn" aria-label={menu ? 'Close navigation' : 'Open navigation'} aria-controls="primary-navigation" aria-expanded={menu} onClick={() => setMenu(open => !open)}>
        {menu ? <X /> : <Menu />}
      </button>
      </header>
    </>
  );

  const makeSlug = (value: string) =>
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

  const syncArticleFromHash = () => {
    const hash = window.location.hash;
    const opportunityMatch = hash.match(/^#opportunity\/(.+)$/);
    const admissionMatch = hash.match(/^#admission\/(.+)$/);
    const decodeHashValue = (value: string | undefined) => {
      if (!value) return '';
      try {
        return decodeURIComponent(value);
      } catch {
        return '';
      }
    };
    setArticleSlug(decodeHashValue(opportunityMatch?.[1]));
    setAdmissionId(decodeHashValue(admissionMatch?.[1]));
    if (!admissionMatch) window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const articleUrl = (slug: string) =>
    window.location.origin + '/opportunities#opportunity/' + encodeURIComponent(slug);

  // Share stable public routes so links work when copied from /admin as well.
  const shortArticleUrl = (slug: string) =>
    window.location.origin + '/opportunities#opportunity/' + encodeURIComponent(slug);

  const admissionUrl = (item: Item) =>
    window.location.origin + '/admissions#admission/' + encodeURIComponent(String(item.id));

  const formatShareDate = (value: string) => {
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
    if (!match) return value;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) return value;
    return new Intl.DateTimeFormat('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(date);
  };

  const shareAdmissionOnWhatsApp = (item: Item) => {
    const title = String(item.school || item.title || 'Admission update').trim();
    const course = String(item.course || item.programme || '').trim();
    const rawDetails = cleanArticleText(item.details || item.description || item.content || '', title)
      .replace(/\s+/g, ' ')
      .trim();
    const details = rawDetails.slice(0, 240);
    const dateValue = String(item.deadline || '').trim();
    const link = admissionUrl(item);
    const context = [title, course, String(item.type || ''), rawDetails].join(' ');
    const calendarMatch = context.match(/\b(20\d{2}\s*[/–-]\s*20\d{2})\b/);
    const isAcademicCalendar = /academic calendar/i.test(context) && Boolean(calendarMatch);
    const session = calendarMatch?.[1].replace(/\s*([/–-])\s*/g, '$1');
    const genericCourse = /^(all\s+programmes?|all\s+programs?|all courses?)$/i.test(course);
    const headlineTitle = isAcademicCalendar && session
      ? title + ' — ' + session + ' Academic Calendar'
      : title + (course && !genericCourse ? ' — ' + course : '');
    const headline = '🎓 ADMISSION SPOTLIGHT: ' + headlineTitle;
    const dateLabel = /\b(resumption|resume|reopening|re-open|reopen|resumes)\b/i.test(context)
      ? 'Resumption Date'
      : /\b(application deadline|deadline|closing date|last date to apply|applications close)\b/i.test(context)
        ? 'Application Deadline'
        : 'Key Date';
    const formattedDate = dateValue ? formatShareDate(dateValue) : '';
    const intro = isAcademicCalendar
      ? '📣 STUDENTS, TAKE NOTE! Check this academic calendar update from EDUKEN CONSULT.'
      : '📣 Looking for your next admission opportunity? Check out this update from EDUKEN CONSULT.';
    const message = [
      headline,
      '',
      intro,
      ...(details ? ['', details] : []),
      ...(formattedDate ? ['', '📅 ' + dateLabel + ': ' + formattedDate] : []),
      '',
      '👉 READ MORE on EDUKEN CONSULT:',
      link,
      '',
      '🌍 EDUKEN CONSULT — Your Trusted Plug for Educational Updates, Admissions & Opportunities.',
    ].join('\n');
    window.open('https://wa.me/?text=' + encodeURIComponent(message), '_blank', 'noopener,noreferrer');
  };

  useEffect(() => {
    if (!admissionId || loading) return;
    const target = document.getElementById('admission-' + admissionId);
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [admissionId, loading, content.admissions]);

  const openOpportunity = (item: Item) => {
    trackEvent('opportunity_view', { target: item.title || item.slug || item.id });
    const slug = item.slug || makeSlug(item.title || item.id);
    window.location.hash = 'opportunity/' + encodeURIComponent(slug);
    setArticleSlug(slug);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const loadContent = async () => {
    try {
      const res = usesIsolatedTestBackend
        ? await api.get('/public-content')
        : await fetch('https://pphxltbkwygqjtjgkhxu.supabase.co/functions/v1/eduken-api/public-content', { cache: 'no-store', headers: { apikey: 'sb_publishable__qH331oDMJzmjqlOig3C0Q_EIHRa24p' } }).then(async response => { if (!response.ok) throw new Error('Live content request failed'); return { data: await response.json() }; });
      const live = res.data || {};
      // Preview checkout must use only the isolated test catalogue. Keep a known test-only
      // service visible if public catalogue loading fails; the checkout API still validates
      // the service ID and availability against the isolated database before creating a request.
      if (usesIsolatedTestBackend) {
        const previewTestService = {
          id: '376b883f-3a8c-490f-a130-ee5adefeaa2b',
          name: 'EDUKEN TEST CHECKOUT SERVICE — TEST ONLY',
          category: 'JAMB Services',
          description: 'TEST ONLY — synthetic ₦100 checkout. No real service will be delivered. Do not enter sensitive personal or banking information.',
          requirements: 'Use fictional test details only. Never enter NIN, passwords, OTPs or bank details.',
          price: 100,
          is_available: true,
          is_catalog_item: true,
          is_published: true,
        };
        try {
          const testContent = await api.get('/public-content');
          const testServices = Array.isArray(testContent.data?.services) ? testContent.data.services : [];
          live.services = testServices.some((service: Item) => service.id === previewTestService.id)
            ? testServices
            : [previewTestService, ...testServices];
        } catch {
          live.services = [previewTestService];
        }
      }
      setContentLoadFailed(false);
      const normalizeFlag = (value: unknown) =>
        value === true || String(value).toLowerCase() === 'true' || String(value) === '1';
      const normalizePublished = (item: Item) =>
        normalizeFlag(item.is_published ?? item.isPublished ?? item.published);
      setContent({
        opportunities: (live.opportunities || []).map((item: Item) => ({
          ...item,
          verified: normalizeFlag(item.verified ?? item.is_verified ?? item.isVerified),
          featured: normalizeFlag(item.featured ?? item.is_featured ?? item.isFeatured),
          urgent: normalizeFlag(item.urgent ?? item.is_urgent ?? item.isUrgent),
          sourceUrl: safeExternalUrl(item.sourceUrl ?? item.source_url ?? item.official_source ?? ''),
          link: safeExternalUrl(item.link ?? item.application_url ?? ''),
          status: normalizePublished(item) ? 'PUBLISHED' : 'DRAFT',
        })),
        admissions: (live.admissions || []).map((item: Item) => ({
          ...item,
          school: item.school ?? item.title ?? '',
          course: item.course ?? item.programme ?? '',
          type: item.type ?? item.category ?? '',
          details: item.details ?? item.description ?? item.content ?? '',
          link: safeExternalUrl(item.link ?? item.application_url ?? ''),
          sourceUrl: safeExternalUrl(item.sourceUrl ?? item.source_url ?? item.official_source ?? ''),
          verified: normalizeFlag(item.verified ?? item.is_verified ?? item.isVerified),
          slug: item.slug ?? '',
          featured: normalizeFlag(item.featured ?? item.is_featured ?? item.isFeatured),
          urgent: normalizeFlag(item.urgent ?? item.is_urgent ?? item.isUrgent),
          notifyOnPublish: normalizeFlag(item.notifyOnPublish ?? item.notify_on_publish),
          status: normalizePublished(item) ? 'PUBLISHED' : 'DRAFT',
        })),
        updates: (live.updates || []).map((item: Item) => ({
          ...item,
          body: item.body ?? item.content ?? '',
          sourceUrl: item.sourceUrl ?? item.source_url ?? '',
          verified: normalizeFlag(item.verified ?? item.is_verified ?? item.isVerified),
          slug: item.slug ?? '',
          featured: normalizeFlag(item.featured ?? item.is_featured ?? item.isFeatured),
          urgent: normalizeFlag(item.urgent ?? item.is_urgent ?? item.isUrgent),
          notifyOnPublish: normalizeFlag(item.notifyOnPublish ?? item.notify_on_publish),
          status: normalizePublished(item) ? 'PUBLISHED' : 'DRAFT',
        })),
        faqs: (live.faqs || []).map((item: Item) => ({
          ...item,
          status: normalizePublished(item) ? 'PUBLISHED' : 'DRAFT',
        })),
        services: (live.services || []).map((item: Item) => ({
          ...item,
          is_available: item.is_available === undefined ? jambServiceDefaultAvailability(item) : normalizeFlag(item.is_available),
          is_catalog_item: normalizeFlag(item.is_catalog_item),
          status: normalizePublished(item) ? 'PUBLISHED' : 'DRAFT',
        })),
      });
    } catch {
      setContentLoadFailed(true);
      setToast('Unable to load live content. Please refresh.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (serviceDeepLinkHandled.current || loading || contentLoadFailed) return;
    const params = new URLSearchParams(window.location.search);
    const requestedServiceId = params.get('requestService');
    if (!requestedServiceId) return;
    const requestedService = content.services.find(service =>
      String(service.id || '') === requestedServiceId ||
      String(service.name || '') === requestedServiceId
    );
    if (!requestedService) return;
    serviceDeepLinkHandled.current = true;
    if (requestedService.is_available === false) {
      setToast('This service is currently unavailable. Please choose another available service.');
    } else if (!auth.isGoogleSignedIn()) {
      setServicesCustomerSignInMessage('Sign in with Google to continue with ' + requestedService.name + '.');
      setServicesCustomerSignInOpen(true);
      setSelectedService(requestedService);
      setServiceForm({});
    } else {
      setSelectedService(requestedService);
      setServiceForm({});
    }
    params.delete('requestService');
    const nextQuery = params.toString();
    window.history.replaceState({}, document.title, window.location.pathname + (nextQuery ? '?' + nextQuery : '') + window.location.hash);
  }, [loading, contentLoadFailed, content.services]);

  useEffect(() => {
    let active = true;
    // Admin entry stays off the public homepage and navigation.
    // Owners can always open /admin directly, including after signing out.
    if (window.location.pathname.replace(/\/+$/, '') === '/admin') {
      setLoginOpen(true);
    }
    const params = new URLSearchParams(window.location.search);
    const verificationToken = params.get('email_alert_verify');
    const unsubscribeToken = params.get('email_alert_unsubscribe');
    if (verificationToken || unsubscribeToken) {
      // Remove one-time tokens from the visible URL before making a request.
      window.history.replaceState({}, document.title, window.location.pathname + window.location.hash);
      // Do not perform a subscription-changing action just because a browser or
      // email-security scanner opened the link. Ask the visitor to confirm first.
      setPendingEmailAction({
        type: verificationToken ? 'verify' : 'unsubscribe',
        token: (verificationToken || unsubscribeToken)!,
      });
    }
    if (!oauthCallbackPromiseRef.current) {
      oauthCallbackPromiseRef.current = auth.completeOAuthCallback();
    }
    void oauthCallbackPromiseRef.current.then(async (result: any) => {
      if (!active) return;
      // A hard refresh resets React state, not the saved EDUKEN auth session.
      // Re-check the server-side admin session on /admin before showing the
      // dashboard. The server remains the authority for admin permissions.
      if (!result) {
        if (window.location.pathname.replace(/\/+$/, '') === '/admin' && auth.isSignedIn()) {
          try {
            const access = await api.get('/api/admin/session');
            if (!active) return;
            if (access.data?.admin !== true) throw new Error('Admin access is not available.');
            const savedUser = auth.getUser();
            if (!savedUser) throw new Error('The saved sign-in session is incomplete.');
            setUser(savedUser);
            setAdminView(true);
            setLoginOpen(false);
            void loadAdmin('opportunities');
            void loadSystemSettings();
          } catch (error) {
            if (!active) return;
            setUser(null);
            setAdminView(false);
            setLoginOpen(true);
            const message = error instanceof Error ? error.message : '';
            if (/403|admin access required/i.test(message)) {
              setToast('This Google account is not authorized for the EDUKEN admin dashboard. Please use an authorized administrator account.');
            } else if (/session expired|incomplete/i.test(message)) {
              setToast('Your admin sign-in has expired. Please sign in again.');
            } else {
              setToast('EDUKEN could not restore admin access. Please sign in again.');
            }
          }
        }
        return;
      }
      // OAuth can also be used by customers from the public wallet. Completing that
      // callback establishes their customer session, but must never switch the public
      // homepage into the admin dashboard merely because their email is admin-allowlisted.
      if (window.location.pathname.replace(/\/+$/, '') !== '/admin') {
        setUser(null);
        setAdminView(false);
        return;
      }
      // Only the private /admin route may transition into the admin workspace.
      // The server remains the authority for whether this account is an administrator.
      try {
        const access = await api.get('/api/admin/session');
        if (access.data?.admin !== true) throw new Error('Admin access is not available.');
        if (!active) return;
        setUser(result.user);
        setAdminView(true);
        setLoginOpen(false);
        void loadAdmin('opportunities');
        void loadSystemSettings();
      } catch (error) {
        if (!active) return;
        setUser(null);
        setAdminView(false);
        const message = error instanceof Error ? error.message : '';
        setToast(
          /403|admin access required/i.test(message)
            ? 'This Google account is not authorized for the EDUKEN admin dashboard. Please use an authorized administrator account.'
            : 'Google sign-in completed, but EDUKEN could not verify admin access. Please try again. If this continues, the admin access check needs investigation.'
        );
      }
    }).catch((error: unknown) => {
      if (active) setToast(error instanceof Error ? error.message : 'Google sign-in could not be completed. Please try again.');
    });
    loadContent();
    syncArticleFromHash();
    const onHashChange = () => syncArticleFromHash();
    window.addEventListener('hashchange', onHashChange);
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true;
    setInstalled(standalone);
    const onInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
      setInstallOpen(false);
      setToast('EDUKEN CONSULT is now installed on your device.');
    };
    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      active = false;
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    if (window.location.pathname.replace(/\/+$/, '') !== '/make-payments') return;
    setPaymentPage(true);
    let saved: any = null;
    try {
      const raw = window.sessionStorage.getItem('eduken_guest_checkout');
      saved = raw ? JSON.parse(raw) : null;
    } catch { saved = null; }
    if (saved && typeof saved === 'object' && typeof saved.checkoutToken === 'string' && typeof saved.requestId === 'string') {
      setCheckoutSession(saved);
      setPaymentEmail(typeof saved.email === 'string' ? saved.email : '');
      setPaymentProvider('flutterwave');
    }
    const params = new URLSearchParams(window.location.search);
    const returnedReference = params.get('reference') || params.get('trxref') || params.get('tx_ref') || '';
    const returnedProvider = (params.get('provider') === 'flutterwave' || saved?.paymentProvider === 'flutterwave') ? 'flutterwave' : 'paystack';
    const returnedTransactionId = params.get('transaction_id') || '';
    if (returnedReference && params.get('wallet') === '1') {
      const pendingWalletDepositKey = 'eduken_pending_wallet_deposit_reference';
      // Preserve the non-secret provider reference so a customer who returns signed
      // out can sign back in and verify the same deposit without paying again.
      try { window.sessionStorage.setItem(pendingWalletDepositKey, returnedReference); } catch { /* direct verification still works while signed in */ }
      window.history.replaceState({}, document.title, '/make-payments');
      if (!auth.isGoogleSignedIn()) {
        setPaymentMessage('Sign in with the same Google account used to start this wallet deposit. The payment reference is saved for verification: ' + returnedReference);
        return;
      }
      setPaymentMessage('Wallet deposit returned. Verifying securely…');
      void api.post('/api/wallet/deposit/verify', { reference: returnedReference })
        .then((result: any) => {
          if (result.data?.paid) {
            try { window.sessionStorage.removeItem(pendingWalletDepositKey); } catch { /* keep success visible */ }
            setPaymentMessage('Wallet funded successfully. Your updated balance is available in your EDUKEN Wallet.');
            window.dispatchEvent(new Event('eduken-wallet-updated'));
          } else if (result.data?.status === 'Failed') {
            try { window.sessionStorage.removeItem(pendingWalletDepositKey); } catch { /* keep failure visible */ }
            setPaymentMessage('The payment provider did not complete this deposit. No wallet credit was added. You can start a new deposit attempt from your wallet.');
            window.dispatchEvent(new Event('eduken-wallet-updated'));
          } else {
            setPaymentMessage('The deposit is not confirmed yet. Do not pay again immediately. Its reference is saved so your wallet can check again: ' + returnedReference);
          }
        })
        .catch((error: unknown) => {
          setPaymentMessage((error instanceof Error ? error.message : 'We could not verify this wallet deposit yet.') + ' Your reference is saved for another check: ' + returnedReference);
        });
      return;
    }
    if (returnedReference) {
      window.history.replaceState({}, document.title, '/make-payments');
      if (!saved?.checkoutToken || !saved?.requestId) {
        if (returnedProvider === 'flutterwave') {
          setPaymentMessage('Checkout session not found. Checking the Flutterwave reference securely…');
          void api.post('/api/flutterwave/payments/recover-guest', { reference: returnedReference, transactionId: returnedTransactionId })
            .then((result: any) => {
              setPaymentMessage(result.data?.paid
                ? 'Payment confirmed successfully. Your service request is marked as paid. Keep your reference for follow-up.'
                : 'Flutterwave has not confirmed this payment yet. Do not pay again immediately. Contact EDUKEN CONSULT with reference ' + returnedReference + '.');
            })
            .catch((error: unknown) => {
              setPaymentMessage((error instanceof Error ? error.message : 'We could not verify the Flutterwave payment yet.') + ' Reference: ' + returnedReference);
            });
          return;
        }
        setPaymentMessage('Checkout session not found in this browser. Checking the payment reference securely…');
        void api.post('/api/payments/recover-guest', { reference: returnedReference })
          .then((result: any) => {
            if (result.data?.paid) {
              setPaymentMessage('Payment confirmed successfully. Your service request is marked as paid. Keep your reference for follow-up.');
            } else {
              setPaymentMessage('The provider has not confirmed this payment yet. Do not pay again immediately. Refresh this page later or contact EDUKEN CONSULT with your payment reference.');
            }
          })
          .catch((error: unknown) => {
            setPaymentMessage(error instanceof Error ? error.message : 'We could not verify this payment yet. Please contact EDUKEN CONSULT with your reference before paying again.');
          });
        return;
      }
      setPaymentMessage('Payment returned from the gateway. Verifying the transaction securely…');
      const verificationRequest = returnedProvider === 'flutterwave'
        ? api.post('/api/flutterwave/payments/verify-guest', {
            serviceRequestId: saved.requestId, checkoutToken: saved.checkoutToken, reference: returnedReference, transactionId: returnedTransactionId,
          })
        : api.post('/api/payments/verify-guest', { serviceRequestId: saved.requestId, checkoutToken: saved.checkoutToken, reference: returnedReference });
      void verificationRequest.then((result: any) => {
          if (result.data?.paid) {
            const next = { ...saved, paymentStatus: 'Paid', paymentReference: returnedReference };
            setCheckoutSession(next);
            setPaymentMessage('Payment confirmed successfully. Your service request is marked as paid. Keep your reference for follow-up.');
            try { window.sessionStorage.setItem('eduken_guest_checkout', JSON.stringify(next)); } catch { /* success remains visible */ }
          } else {
            setPaymentMessage('The payment is not confirmed yet. Do not pay again immediately. Refresh this page or contact EDUKEN CONSULT with your payment reference.');
          }
        }).catch((error: unknown) => {
          setPaymentMessage(error instanceof Error ? error.message : 'We could not verify the payment yet. Please contact EDUKEN CONSULT before paying again.');
        });
    }
  }, []);

  useEffect(() => installAnalyticsTracking(), []);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 3500);
  };

  const installApp = async () => {
    if (installed) return;
    if (installPrompt) {
      const prompt = installPrompt as Event & {
        prompt?: () => Promise<void>;
        userChoice?: Promise<{ outcome: string }>;
      };
      if (prompt.prompt) {
        await prompt.prompt();
        const choice = await prompt.userChoice;
        if (choice?.outcome === 'accepted')
          setToast('Installing EDUKEN CONSULT…');
      }
      return;
    }
    setInstallOpen(true);
  };

  const isPlaceholderOpportunity = (item: Item) => {
    const title = String(item.title || '').trim().toLowerCase();
    const description = String(item.description || '').trim().toLowerCase();
    const hasDetails = Boolean(
      String(item.content || '').trim() ||
      String(item.link || item.application_url || '').trim() ||
      String(item.sourceUrl || item.official_source || '').trim()
    );
    return !hasDetails && (
      /coming soon|will be published here|will be listed here|when published/.test(title) ||
      /verified opportunities will appear here|student and graduate opportunities will be listed here|browse funding opportunities when published|remote opportunities curated for young people/.test(description)
    );
  };

  const opportunityDeadlineTime = (rawValue: unknown) => {
    const rawDeadline = String(rawValue || '').trim();
    if (!rawDeadline) return NaN;

    // Interpret date-only deadlines through the end of the stated day.
    const humanDate = rawDeadline.match(/\b(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\b/);
    const isoDate = rawDeadline.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
    let deadline: Date;
    if (humanDate) {
      const month = Date.parse(humanDate[2] + ' 1, 2000');
      if (Number.isNaN(month)) return NaN;
      deadline = new Date(Number(humanDate[3]), new Date(month).getMonth(), Number(humanDate[1]), 23, 59, 59, 999);
    } else if (isoDate) {
      deadline = new Date(Number(isoDate[1]), Number(isoDate[2]) - 1, Number(isoDate[3]), 23, 59, 59, 999);
    } else {
      deadline = new Date(rawDeadline);
      if (Number.isNaN(deadline.getTime())) return NaN;
      if (!/\d[T ]\d{1,2}:\d{2}/.test(rawDeadline)) deadline.setHours(23, 59, 59, 999);
    }
    return deadline.getTime();
  };

  const isExpiredOpportunity = (item: Item) => {
    const deadline = opportunityDeadlineTime(item.deadline);
    return Number.isFinite(deadline) && deadline < Date.now();
  };

  const isPlaceholderUpdate = (item: Item) => {
    const title = String(item.title || '').trim().toLowerCase();
    const body = String(item.body || '').trim().toLowerCase();
    return /will appear here|will be published here/.test(title) ||
      /use the eduken admin dashboard to publish clear, useful updates|add scholarships, jobs, internships, grants, fellowships and competitions from the dashboard|publish practical career guidance and development opportunities/.test(body);
  };

  const opportunityStatus = (item: Item) => {
    if (isExpiredOpportunity(item) || /^(closed|expired)$/i.test(String(item.status || ''))) return 'Closed';
    const deadline = opportunityDeadlineTime(item.deadline);
    if (Number.isFinite(deadline) && deadline > Date.now() && deadline - Date.now() <= 14 * 864e5) return 'Closing soon';
    const publishedValue = item.published_at || item.created_at || item.createdAt || item.date;
    const published = publishedValue ? new Date(String(publishedValue)).getTime() : NaN;
    if (Number.isFinite(published) && published <= Date.now() && Date.now() - published <= 7 * 864e5) return 'New';
    return 'Ongoing';
  };

  const closedOpps = useMemo(
    () => content.opportunities.filter(item =>
      !isPlaceholderOpportunity(item) && (isExpiredOpportunity(item) || /^(closed|expired)$/i.test(String(item.status || '')))
    ).slice(0, 4),
    [content.opportunities]
  );

  const featuredOpportunityIds = useMemo(
    () => new Set(
      content.opportunities
        .filter(item => opportunityStatus(item) !== 'Closed' && (item.featured === true || String(item.featured).toLowerCase() === 'true'))
        .slice(0, 4)
        .map(item => String(item.id))
    ),
    [content.opportunities]
  );

  const filteredOpps = useMemo(
    () =>
      content.opportunities.filter(o => {
        if (isPlaceholderOpportunity(o) || opportunityStatus(o) === 'Closed' || featuredOpportunityIds.has(String(o.id))) return false;
        const category = String(o.category || '').trim().toLowerCase();
        const filter = oppFilter.toLowerCase();
        const categoryMatches = oppFilter === 'All' ||
          (filter === 'scholarships' && /scholarship|grant|fellowship|funding/.test(category)) ||
          (filter === 'jobs' && /job|career|employment|vacancy/.test(category)) ||
          (filter === 'internships' && /internship|trainee/.test(category)) ||
          (filter === 'grants' && /grant|funding/.test(category)) ||
          (filter === 'fellowships' && /fellowship/.test(category)) ||
          (filter === 'remote' && /remote/.test(category)) ||
          (filter === 'competitions' && /competition|contest/.test(category));
        return categoryMatches &&
          [o.title, o.description, o.content, o.category, o.eligibility, o.benefits]
            .some(value => String(value || '').toLowerCase().includes(search.toLowerCase()));
      }),
    [content.opportunities, oppFilter, search, featuredOpportunityIds]
  );

  const visibleUpdates = useMemo(
    () => content.updates.filter(item => !isPlaceholderUpdate(item) && matchesUpdateCategory(item, updateFilter)),
    [content.updates, updateFilter]
  );

  const isPlaceholderAdmission = (item: Item) => {
    const school = String(item.school || '').trim().toLowerCase();
    const course = String(item.course || '').trim().toLowerCase();
    const details = String(item.details || item.description || item.content || '').trim().toLowerCase();
    const link = String(item.link || item.application_url || '').trim();
    const deadline = String(item.deadline || '').trim();
    // A single generic field is not enough to discard a potentially real record.
    // Hide only linkless/deadlineless rows whose populated identifying fields are all generic.
    const identifyingFields = [school, course, details].filter(Boolean);
    const genericValues = new Set([
      'nigerian universities',
      'universities',
      'polytechnics',
      'colleges of education',
      'admission information',
      'application information',
      'programme information',
      'general admission information',
      'details coming soon',
    ]);
    return identifyingFields.length >= 2 &&
      identifyingFields.every(value => genericValues.has(value)) &&
      !link &&
      !deadline;
  };

  const filteredAdmissions = useMemo(
    () =>
      content.admissions.filter(a =>
        !isPlaceholderAdmission(a) &&
        !isExpiredOpportunity({ deadline: a.deadline } as Item) &&
        ((a.school || '') + (a.course || '') + (a.type || ''))
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [content.admissions, search]
  );

  const globalSearchResults = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return [];
    const opportunities = content.opportunities
      .filter(item =>
        !isPlaceholderOpportunity(item) &&
        opportunityStatus(item) !== 'Closed' &&
        [item.title, item.description, item.content, item.category, item.eligibility, item.benefits]
          .some(value => String(value || '').toLowerCase().includes(query))
      )
      .map(item => ({ type: 'Opportunity', id: item.id, title: item.title || 'Opportunity', detail: item.category || 'Opportunity', item }));
    const admissions = content.admissions
      .filter(item =>
        !isPlaceholderAdmission(item) &&
        [item.school, item.course, item.type, item.status, item.details]
          .some(value => String(value || '').toLowerCase().includes(query))
      )
      .map(item => ({ type: 'Admission', id: item.id, title: item.school || 'Admission update', detail: [item.course, item.type, item.status].filter(Boolean).join(' • '), item }));
    const updates = content.updates
      .filter(item =>
        !isPlaceholderUpdate(item) &&
        [item.title, item.body, item.category, item.date]
          .some(value => String(value || '').toLowerCase().includes(query))
      )
      .map(item => ({ type: 'Update', id: item.id, title: item.title || 'Education update', detail: item.category || 'EDUKEN Update', item }));
    return [...opportunities, ...admissions, ...updates].slice(0, 12);
  }, [content.opportunities, content.admissions, content.updates, search]);

  const closingSoon = useMemo(
    () =>
      content.opportunities
        .map(item => ({
          item,
          time: new Date(String(item.deadline || '')).getTime(),
        }))
        .filter(
          x =>
            !featuredOpportunityIds.has(String(x.item.id)) &&
            opportunityStatus(x.item) !== 'Closed' &&
            Number.isFinite(x.time) &&
            x.time > Date.now() &&
            x.time - Date.now() <= 14 * 864e5
        )
        .sort((a, b) => a.time - b.time)
        .map(x => x.item)
        .slice(0, 4),
    [content.opportunities]
  );

  const featuredOpps = useMemo(
    () =>
      content.opportunities
        .filter(
          item =>
            opportunityStatus(item) !== 'Closed' &&
            (item.featured === true ||
            String(item.featured).toLowerCase() === 'true')
        )
        .slice(0, 4),
    [content.opportunities]
  );

  const signIn = async () => {
    try {
      await auth.signIn();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to start Google sign-in. Please try again.');
    }
  };

  const loadSystemHealth = async () => {
    setSystemHealthLoading(true);
    setSystemHealthError('');
    try {
      const result = await api.get('/api/admin/system-health');
      setSystemHealth(result.data);
    } catch (error) {
      setSystemHealthError(error instanceof Error ? error.message : 'System health could not be checked.');
    } finally {
      setSystemHealthLoading(false);
    }
  };

  const sendAdminBrowserPushTest = async () => {
    setBrowserPushTestLoading(true);
    setBrowserPushTestMessage('');
    try {
      const result = await api.post('/api/admin/browser-push-test', {});
      setBrowserPushTestMessage(result.data?.message || 'The test notification was accepted for this admin account.');
    } catch (error) {
      setBrowserPushTestMessage(error instanceof Error ? error.message : 'The test notification could not be sent.');
    } finally {
      setBrowserPushTestLoading(false);
    }
  };

  const loadSystemSettings = async () => {
    setSettingsLoading(true);
    setSettingsError('');
    try {
      const result = await api.get('/api/admin/system-settings');
      setSystemSettings({ ...DEFAULT_SYSTEM_SETTINGS, ...(result.data.settings || {}) });
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : 'Could not load system settings.');
    } finally {
      setSettingsLoading(false);
    }
  };

  const updateSystemSetting = async (key: keyof SystemSettings, value: boolean) => {
    const previous = systemSettings;
    const next = { ...systemSettings, [key]: value };
    setSystemSettings(next);
    setSettingsSaving(key);
    setSettingsError('');
    try {
      await api.put('/api/admin/system-settings', { settings: next });
      showToast('System setting saved.');
    } catch (error) {
      setSystemSettings(previous);
      setSettingsError(error instanceof Error ? error.message : 'Setting could not be saved. Your previous value was restored.');
    } finally {
      setSettingsSaving(null);
    }
  };

  const adminLoadSequence = useRef(0);

  const loadAdmin = async (table = adminTab) => {
    const requestId = ++adminLoadSequence.current;
    // Clear the previous section immediately so stale records never appear
    // beneath a newly selected section while its request is in flight.
    if (table === 'consultations') setConsultations([]);
    else if (table === 'service-requests') setServiceRequests([]);
    else setAdminItems([]);

    try {
      const res =
        table === 'consultations'
          ? await api.get('/api/admin/consultations')
          : table === 'service-requests'
            ? await api.get('/api/admin/service-requests')
            : await api.get('/api/admin/content/' + table);
      if (requestId !== adminLoadSequence.current) return;
      if (table === 'consultations') {
        setConsultations(res.data.items || []);
        return;
      }
      if (table === 'service-requests') {
        setServiceRequests(res.data.items || []);
        return;
      }

      const normalizeFlag = (value: unknown) =>
        value === true || String(value).toLowerCase() === 'true' || String(value) === '1';
      const items = (res.data.items || []).map((item: Item) => {
        const published = normalizeFlag(item.is_published ?? item.isPublished ?? item.published);
        if (table === 'opportunities') {
          return {
            ...item,
            status: published ? 'PUBLISHED' : 'DRAFT',
            verified: normalizeFlag(item.verified ?? item.is_verified ?? item.isVerified),
            featured: normalizeFlag(item.featured ?? item.is_featured ?? item.isFeatured),
            urgent: normalizeFlag(item.urgent ?? item.is_urgent ?? item.isUrgent),
            sourceUrl: item.sourceUrl ?? item.source_url ?? item.official_source ?? '',
            link: item.link ?? item.application_url ?? '',
            notifyOnPublish: normalizeFlag(item.notifyOnPublish ?? item.notify_on_publish),
            notifyBrowserPush: normalizeFlag(item.notifyBrowserPush ?? item.notify_browser_push),
          };
        }
        if (table === 'admissions') {
          return {
            ...item,
            status: published ? 'PUBLISHED' : 'DRAFT',
            school: item.school ?? item.title ?? '',
            course: item.course ?? item.programme ?? '',
            type: item.type ?? item.category ?? '',
            details: item.details ?? item.description ?? item.content ?? '',
            link: item.link ?? item.application_url ?? '',
            sourceUrl: item.sourceUrl ?? item.source_url ?? item.official_source ?? '',
            verified: normalizeFlag(item.verified ?? item.is_verified ?? item.isVerified),
            slug: item.slug ?? '',
            featured: normalizeFlag(item.featured ?? item.is_featured ?? item.isFeatured),
            urgent: normalizeFlag(item.urgent ?? item.is_urgent ?? item.isUrgent),
            notifyOnPublish: normalizeFlag(item.notifyOnPublish ?? item.notify_on_publish),
            notifyBrowserPush: normalizeFlag(item.notifyBrowserPush ?? item.notify_browser_push),
          };
        }
        if (table === 'updates') {
          return {
            ...item,
            status: published ? 'PUBLISHED' : 'DRAFT',
            body: item.body ?? item.content ?? '',
            sourceUrl: safeExternalUrl(item.sourceUrl ?? item.source_url ?? ''),
            verified: normalizeFlag(item.verified ?? item.is_verified ?? item.isVerified),
            slug: item.slug ?? '',
            featured: normalizeFlag(item.featured ?? item.is_featured ?? item.isFeatured),
            urgent: normalizeFlag(item.urgent ?? item.is_urgent ?? item.isUrgent),
            notifyBrowserPush: normalizeFlag(item.notifyBrowserPush ?? item.notify_browser_push),
          };
        }
        return { ...item, status: published ? 'PUBLISHED' : 'DRAFT' };
      });
      if (requestId === adminLoadSequence.current) setAdminItems(items);
    } catch (error) {
      // A temporary network/server error must not sign an administrator out.
      // Only authentication/authorization responses should leave the dashboard.
      if (requestId !== adminLoadSequence.current) return;
      const status = (error as Error & { status?: number })?.status;
      if (status === 401 || status === 403) {
        showToast('Your admin session is no longer authorized. Please sign in again.');
        setAdminView(false);
        return;
      }
      showToast(error instanceof Error
        ? 'Could not load ' + table.replace(/-/g, ' ') + ': ' + error.message
        : 'Could not load ' + table.replace(/-/g, ' ') + '. Check your connection and try again.');
    }
  };

  const loadAnalytics = async (days = analyticsDays) => {
    setAnalyticsLoading(true);
    setAnalyticsError('');
    try {
      const result = await analyticsApi.summary(days);
      setAnalyticsSummary(result.data);
    } catch (error) {
      setAnalyticsError(error instanceof Error ? error.message : 'Could not load analytics.');
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const shareOpportunityOnWhatsApp = (item: Item) => {
    const slug = String(item.slug || item.id);
    const link = shortArticleUrl(slug);
    const category = String(item.category || '').trim();
    const location = String(item.location || '').replace(/\s+/g, ' ').trim();
    const context = [category, item.title, item.description, item.content]
      .filter(Boolean)
      .join(' ');
    const categoryHeading = /scholarship|grant|bursar|funding|fellowship/i.test(category)
      ? '🎓 *SCHOLARSHIPS & GRANTS*'
      : /admission|post.?utme|ijmb|jupeb|pre.?degree/i.test(category)
        ? '🎓 *ADMISSION OPPORTUNITIES*'
        : /remote/i.test(category)
          ? '🌍 *REMOTE OPPORTUNITIES*'
          : /job|employment|vacanc|internship|graduate trainee/i.test(category) ||
              (!category && /job|employment|vacanc|internship|graduate trainee|class teacher|teacher vacancy/i.test(context))
            ? '💼 *JOB OPPORTUNITIES*'
            : /career|mentor/i.test(category)
              ? '🌱 *CAREER & MENTORSHIP*'
              : /education|update|announcement|exam/i.test(category)
                ? '📢 *EDUCATIONAL UPDATES*'
                : /scholarship|grant|bursar|funding|fellowship/i.test(context)
                  ? '🎓 *SCHOLARSHIPS & GRANTS*'
                  : /admission|post.?utme|ijmb|jupeb|pre.?degree/i.test(context)
                    ? '🎓 *ADMISSION OPPORTUNITIES*'
                    : /remote/i.test(context)
                      ? '🌍 *REMOTE OPPORTUNITIES*'
                      : /job|employment|vacanc|internship|graduate trainee|class teacher|teacher vacancy/i.test(context)
                        ? '💼 *JOB OPPORTUNITIES*'
                        : '📢 *EDUKEN OPPORTUNITIES*';
    const title = String(item.title || 'EDUKEN CONSULT Opportunity').trim();
    const deadline = String(item.deadline || item.expires_at || item.application_deadline || '').replace(/\s+/g, ' ').trim();
    const compensation = String(item.salary || item.compensation || item.benefits || '').replace(/\s+/g, ' ').trim();
    const howToApply = String(item.howToApply || item.how_to_apply || '').replace(/\s+/g, ' ').trim();
    const message = [
      categoryHeading,
      '',
      '📢 *' + title + '*',
      ...(location ? ['📍 Location: ' + location] : []),
      ...(deadline ? ['📅 Deadline: ' + deadline] : []),
      ...(compensation ? ['💼 Salary / Benefits: ' + compensation] : []),
      ...(howToApply ? ['', '📝 *HOW TO APPLY*', howToApply] : []),
      '',
      '🔗 *READ FULL DETAILS & APPLY 👇*',
      link,
      '',
      '🎓 *EDUKEN CONSULT*',
      'Your Trusted Plug for Educational Updates, Admissions & Opportunities.',
    ].join('\n');
    window.open(
      'https://wa.me/?text=' + encodeURIComponent(message),
      '_blank',
      'noopener,noreferrer'
    );
  };

  const shareUpdateOnWhatsApp = (item: Item) => {
    const title = String(item.title || 'EDUKEN educational update').trim();
    const rawCategory = String(item.category || '').trim();
    const category = !rawCategory || /^update$/i.test(rawCategory)
      ? 'Educational Update'
      : rawCategory;
    const fullBody = cleanArticleText(item.body || item.content || item.description || '', title)
      .replace(/\s+/g, ' ')
      .trim();
    const bodyLimit = 800;
    const body = fullBody.length > bodyLimit
      ? fullBody.slice(0, bodyLimit).replace(/\s+\S*$/, '').trimEnd() + '…'
      : fullBody;
    const link = window.location.origin + '/newsroom#update/' + encodeURIComponent(String(item.id));
    const message = [
      '📰 EDUKEN CONSULT UPDATE',
      '',
      '📌 ' + title,
      '🏷️ Category: ' + category,
      ...(body ? ['', body] : []),
      ...(item.sourceUrl ? ['', '🔎 Official/source link: ' + String(item.sourceUrl).trim()] : []),
      '',
      '👉 Read this update on EDUKEN CONSULT:',
      link,
      '',
      '🌍 EDUKEN CONSULT — Your Trusted Plug for Educational Updates, Admissions & Opportunities.',
    ].join('\n');
    window.open(
      'https://wa.me/?text=' + encodeURIComponent(message),
      '_blank',
      'noopener,noreferrer'
    );
  };

  const saveAdmin = async (publishMode: 'draft' | 'publish' | 'preserve' = 'preserve') => {
    if (savingAdminMode) return;
    const table = adminTab;
    const requiredFields: Record<string, { field: string; label: string }[]> = {
      opportunities: [{ field: 'title', label: 'opportunity title' }],
      admissions: [{ field: 'school', label: 'school name' }],
      updates: [{ field: 'title', label: 'update title' }],
      faqs: [
        { field: 'question', label: 'FAQ question' },
        { field: 'answer', label: 'FAQ answer' },
      ],
      services: [{ field: 'name', label: 'service name' }],
    };
    const missingField = (requiredFields[table] || []).find(
      required => !String(form[required.field] ?? '').trim()
    );
    if (missingField) {
      showToast('Please enter the ' + missingField.label + ' before saving or publishing.');
      return;
    }
    setSavingAdminMode(publishMode);
    try {
      const payload: Record<string, any> = { ...form };
      if (table === 'services') {
        const rawPrice = String(payload.price ?? '').trim();
        if (rawPrice && (!Number.isFinite(Number(rawPrice)) || Number(rawPrice) < 0)) {
          showToast('Enter a valid non-negative service price.');
          return;
        }
        payload.price = rawPrice ? Number(rawPrice) : null;
        payload.requirements = String(payload.requirements ?? '').trim();
        payload.is_available = payload.is_available === undefined ? true : (payload.is_available === true || String(payload.is_available).toLowerCase() === 'true');
      }
      if (table !== 'opportunities') {
        // Keep the database boolean in sync with the editor's Draft/Published
        // control, including when an existing row is switched to a new state.
        if (publishMode === 'draft') {
          payload.status = 'DRAFT';
          payload.is_published = false;
        } else if (publishMode === 'publish') {
          payload.status = 'PUBLISHED';
          payload.is_published = true;
        } else if (payload.status !== undefined) {
          payload.is_published = String(payload.status).toUpperCase() === 'PUBLISHED';
        }
      }
      if (table === 'opportunities') {
        if (publishMode === 'draft') {
          payload.status = 'DRAFT';
          payload.is_published = false;
        } else if (publishMode === 'publish') {
          payload.status = 'PUBLISHED';
          payload.is_published = true;
        } else if (payload.is_published === undefined) {
          payload.is_published = String(payload.status || '').toUpperCase() === 'PUBLISHED';
        }
        if (!payload.slug)
          payload.slug = makeSlug(payload.title || '') + '-' + Date.now().toString(36);
        if (!payload.description)
          payload.description = (payload.content || '').split(/\r?\n/)[0].slice(0, 180);
      }
      const saveResponse = form.id
        ? await api.put('/api/admin/content/' + table + '/' + form.id, payload)
        : await api.post('/api/admin/content/' + table, payload);
      const saveWarnings: string[] = Array.isArray(saveResponse?.data?.warnings)
        ? saveResponse.data.warnings
        : [];

      setForm({});
      await loadAdmin(table);
      await loadContent();

      if (publishMode === 'draft') {
        showToast(saveWarnings.length ? 'Saved as draft, but some notifications could not be completed.' : 'Saved as draft successfully.');
      } else if (publishMode === 'publish') {
        showToast(saveWarnings.length ? 'Published successfully, but some notifications could not be completed.' : 'Published successfully.');
        if (['opportunities', 'admissions', 'updates'].includes(table)) {
          const title = String(payload.title || payload.school || payload.name || 'EDUKEN CONSULT Update').trim();
          const summary = cleanArticleText(payload.description || payload.body || payload.details || payload.content || '', title)
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 220);
          const slug = String(payload.slug || makeSlug(title));
          const savedContentId = String(form.id || saveResponse?.data?.id || saveResponse?.data?.item?.id || saveResponse?.data?.record?.id || '');
          const link = table === 'opportunities'
            ? articleUrl(slug)
            : table === 'admissions' && savedContentId
              ? window.location.origin + '/admissions#admission/' + encodeURIComponent(savedContentId)
              : table === 'updates' && savedContentId
                ? window.location.origin + '/newsroom#update/' + encodeURIComponent(savedContentId)
                : table === 'admissions'
                  ? window.location.origin + '/admissions'
                  : window.location.origin + '/newsroom';
          const opportunityCategory = String(payload.category || '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
          const opportunityHeading = /scholarship|grant|bursar|funding/i.test(opportunityCategory)
            ? '🎓 SCHOLARSHIP OPPORTUNITY'
            : /internship|siwes|industrial training/i.test(opportunityCategory)
              ? '💼 INTERNSHIP OPPORTUNITY'
              : /fellowship/i.test(opportunityCategory)
                ? '🌍 FELLOWSHIP OPPORTUNITY'
                : /training|course|skillsbuild/i.test(opportunityCategory)
                  ? '📚 TRAINING OPPORTUNITY'
                  : /job|employment|vacanc|career/i.test(opportunityCategory)
                    ? '💼 JOB OPPORTUNITY'
                    : /competition|contest|challenge/i.test(opportunityCategory)
                      ? '🏆 COMPETITION'
                      : /admission|post.?utme|ijmb|jupeb|pre.?degree/i.test(opportunityCategory)
                        ? '🎓 ADMISSION OPPORTUNITY'
                        : '📢 OPPORTUNITY UPDATE';
          const heading = table === 'opportunities'
            ? opportunityHeading
            : table === 'admissions'
              ? '🎓 ADMISSION UPDATE'
              : '📰 EDUKEN UPDATE';
          setShareDraft([
            heading,
            '',
            '*'+title+'*',
            ...(summary ? ['ABOUT THIS OPPORTUNITY', summary, ''] : ['']),
            'Read the full details here 👇',
            link,
            '',
            '🌍 EDUKEN CONSULT — Your Trusted Plug for Educational Updates, Admissions & Opportunities.',
          ].join('\n'));
        }
      } else {
        showToast(saveWarnings.length ? 'Changes saved, but some notifications could not be completed.' : 'Changes saved successfully.');
      }
    } catch (error) {
      showToast(error instanceof Error ? 'Could not save this item: ' + error.message : 'Could not save this item. Please try again.');
    } finally {
      setSavingAdminMode(null);
    }
  };

  const loadTrash = async () => {
    setTrashLoading(true);
    try {
      const response = await api.get('/api/admin/trash');
      setAdminTrashItems(response.data.items || []);
    } catch {
      showToast('Trash could not be loaded. Please try again.');
    } finally {
      setTrashLoading(false);
    }
  };

  const restoreTrashItem = async (item: Item) => {
    if (!item?.id || !item.content_type || trashBusyId) return;
    setTrashBusyId(item.id);
    try {
      await api.put('/api/admin/trash/' + item.content_type + '/' + item.id, {});
      await loadTrash();
      await loadAdmin(item.content_type);
      await loadContent();
      showToast(item.is_published ? 'Published item restored to the public website.' : 'Draft restored to your content manager.');
    } catch {
      showToast('Could not restore this item.');
    } finally {
      setTrashBusyId(null);
    }
  };

  const bulkRestoreTrashItems = async () => {
    const selected = adminTrashItems.filter(item => selectedTrashIds.includes(item.content_type + ':' + item.id));
    if (!selected.length || trashBusyId) return;
    setTrashBusyId('bulk');
    try {
      for (const item of selected) await api.put('/api/admin/trash/' + item.content_type + '/' + item.id, {});
      setSelectedTrashIds([]);
      await loadTrash();
      await loadContent();
      showToast(selected.length + ' item(s) restored.');
    } catch {
      showToast('Some items could not be restored. Refresh Trash to check the remaining items.');
      await loadTrash();
    } finally {
      setTrashBusyId(null);
    }
  };

  const bulkPermanentlyDeleteTrashItems = async () => {
    const selected = adminTrashItems.filter(item => selectedTrashIds.includes(item.content_type + ':' + item.id));
    if (!selected.length || trashBusyId || !window.confirm('Permanently delete ' + selected.length + ' selected item(s)? This cannot be undone.')) return;
    setTrashBusyId('bulk');
    try {
      for (const item of selected) await api.delete('/api/admin/trash/' + item.content_type + '/' + item.id);
      setSelectedTrashIds([]);
      await loadTrash();
      showToast(selected.length + ' item(s) permanently deleted.');
    } catch {
      showToast('Some items could not be permanently deleted. Refresh Trash to check the remaining items.');
      await loadTrash();
    } finally {
      setTrashBusyId(null);
    }
  };

  const permanentlyDeleteTrashItem = async (item: Item) => {
    if (!item?.id || !item.content_type || trashBusyId) return;
    if (!window.confirm('Permanently delete this item? This cannot be undone.')) return;
    setTrashBusyId(item.id);
    try {
      await api.delete('/api/admin/trash/' + item.content_type + '/' + item.id);
      await loadTrash();
      showToast('Item permanently deleted.');
    } catch {
      showToast('Could not permanently delete this item.');
    } finally {
      setTrashBusyId(null);
    }
  };

  const bulkMoveAdminContentToTrash = async () => {
    const selected = adminItems.filter(item => selectedAdminContentIds.includes(item.id));
    if (!selected.length || deletingAdmin || !window.confirm('Move ' + selected.length + ' selected item(s) to Trash? Published items will immediately disappear from the public website and can be restored later.')) return;
    setDeletingAdmin(true);
    try {
      for (const item of selected) await api.delete('/api/admin/content/' + adminTab + '/' + item.id);
      setSelectedAdminContentIds([]);
      await loadAdmin(adminTab);
      await loadContent();
      showToast(selected.length + ' item(s) moved to Trash.');
    } catch {
      showToast('Some items could not be moved. Refresh this content list and check Trash.');
      await loadAdmin(adminTab);
    } finally {
      setDeletingAdmin(false);
    }
  };

  const deleteAdmin = async (item: Item, table: string) => {
    if (!item?.id || !table || deletingAdmin) return;
    setDeletingAdmin(true);
    try {
      await api.delete('/api/admin/content/' + table + '/' + item.id);
      setDeleteTarget(null);
      await loadAdmin(table);
      await loadContent();
      showToast('Deleted successfully.');
    } catch {
      showToast('Could not delete this item. Please try again.');
    } finally {
      setDeletingAdmin(false);
    }
  };

  const updateConsultation = async (item: Item, status: string) => {
    try {
      await api.put('/api/admin/consultations/' + item.id, { status });
      await loadAdmin('consultations');
      showToast('Consultation status updated.');
    } catch {
      showToast('Could not update consultation.');
    }
  };

  const addJambServiceTemplates = async () => {
    if (addingServiceTemplates) return;
    setAddingServiceTemplates(true);
    try {
      const existing = await api.get('/api/admin/content/services');
      const existingItems: Item[] = existing.data.items || [];
      let added = 0;
      let converted = 0;
      let alreadyConfigured = 0;

      // Reuse legacy rows where possible so existing service-request references stay intact.
      // Once a row is marked as a catalogue item, repeat clicks never overwrite admin pricing or availability.
      for (const template of JAMB_SERVICE_TEMPLATES) {
        const templateNames = [template.name, ...template.legacyNames].map(name => name.trim().toLowerCase());
        const match = existingItems.find(item => templateNames.includes(String(item.name || '').trim().toLowerCase()));
        const { legacyNames, ...templateData } = template;
        if (match) {
          const alreadyCatalogueItem = match.is_catalog_item === true || String(match.is_catalog_item).toLowerCase() === 'true';
          if (alreadyCatalogueItem) {
            alreadyConfigured += 1;
            continue;
          }
          await api.put('/api/admin/content/services/' + encodeURIComponent(match.id), {
            ...templateData,
            is_published: true,
            status: 'PUBLISHED',
          });
          converted += 1;
        } else {
          await api.post('/api/admin/content/services', {
            ...templateData,
            is_published: true,
            status: 'PUBLISHED',
          });
          added += 1;
        }
      }

      await loadAdmin('services');
      await loadContent();
      showToast(`JAMB catalogue ready: ${added} added, ${converted} existing services configured, ${alreadyConfigured} already set up. Prices and availability can be edited in Services.`);
    } catch (error) {
      await loadAdmin('services').catch(() => undefined);
      showToast(error instanceof Error
        ? 'Catalogue setup may be partial. Review Services and retry safely: ' + error.message
        : 'Catalogue setup may be partial. Review Services before retrying.');
    } finally {
      setAddingServiceTemplates(false);
    }
  };

  const updateServiceRequest = async (item: Item, status: string) => {
    try {
      await api.put('/api/admin/service-requests/' + encodeURIComponent(item.id), { status });
      await loadAdmin('service-requests');
      showToast('Service request status updated.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not update service request.');
    }
  };

  const uploadServiceDeliverable = async (e: React.FormEvent<HTMLFormElement>, request: Item) => {
    e.preventDefault();
    if (uploadingDeliverableFor) return;
    const formElement = e.currentTarget;
    const fd = new FormData(formElement);
    const file = fd.get('deliverableFile');
    const title = String(fd.get('deliverableTitle') || '').trim();
    const description = String(fd.get('deliverableDescription') || '').trim();
    const publish = fd.get('publishDeliverable') === 'on';
    if (!(file instanceof File) || !file.size) {
      setDeliverableAdminMessage('Choose a document to upload.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setDeliverableAdminMessage('The document must be 15 MB or smaller.');
      return;
    }
    if (!title || title.length > 160 || description.length > 3000) {
      setDeliverableAdminMessage('Enter a title (up to 160 characters) and a description no longer than 3,000 characters.');
      return;
    }
    setUploadingDeliverableFor(request.id);
    setDeliverableAdminMessage('');
    try {
      const prepared = await api.post('/api/admin/service-deliverables/upload-url', {
        serviceRequestId: request.id,
        title,
        description,
        filename: file.name,
        mimeType: file.type,
        fileSizeBytes: file.size,
      });
      const uploadUrl = String(prepared.data?.uploadUrl || '');
      const storagePath = String(prepared.data?.storagePath || '');
      if (!uploadUrl.startsWith('https://') || !storagePath) {
        throw new Error('The secure upload service did not return a valid upload URL.');
      }
      const uploaded = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type, 'x-upsert': 'false' },
        body: file,
      });
      if (!uploaded.ok) {
        throw new Error('The file upload failed. Check the file type and try again; no document was published.');
      }
      await api.post('/api/admin/service-deliverables', {
        serviceRequestId: request.id,
        storagePath,
        title,
        description,
        originalFilename: file.name,
        mimeType: file.type,
        fileSizeBytes: file.size,
        publish,
      });
      formElement.reset();
      setDeliverableAdminMessage(publish
        ? 'Document uploaded and published to the student account.'
        : 'Document uploaded as a draft. It is not visible to the student yet.');
      await loadAdmin('service-requests');
    } catch (error) {
      setDeliverableAdminMessage(error instanceof Error ? error.message : 'Could not upload this document.');
    } finally {
      setUploadingDeliverableFor(null);
    }
  };

  const submitServiceRequest = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedService || serviceSubmitting) return;
    if (!auth.isGoogleSignedIn()) {
      setCustomerSignInRequest(current => current + 1);
      setToast('Please sign in with Google before submitting this service request.');
      return;
    }
    const formElement = e.currentTarget;
    const fd = new FormData(formElement);
    const requestedQuantity = isJambCatalogueService(selectedService) ? Math.max(1, Math.min(100, Math.floor(Number(fd.get('candidateCount') || 1)))) : 1;
    setServiceSubmitting(true);
    try {
      const result = await api.post('/api/service-requests', {
        serviceId: selectedService.id && !String(selectedService.id).startsWith('fallback-') ? selectedService.id : null,
        quantity: requestedQuantity,
        customerName: String(fd.get('customerName') || '').trim(),
        whatsapp: String(fd.get('whatsapp') || '').trim(),
        email: String(fd.get('email') || '').trim(),
        details: [
          ...(isJambCatalogueService(selectedService) ? [
            'Number of candidates: ' + String(requestedQuantity),
            Number.isFinite(Number(selectedService.price)) && Number(selectedService.price) > 0
              ? 'Estimated total: ₦' + (Number(selectedService.price) * requestedQuantity).toLocaleString('en-NG')
              : 'Service price: To be confirmed by EDUKEN',
          ] : []),
          ...jambServiceFieldsFor(selectedService).map(field => field.label + ': ' + String(fd.get('serviceField_' + field.name) || '').trim()),
          String(fd.get('details') || '').trim() ? 'Additional notes: ' + String(fd.get('details') || '').trim() : '',
        ].filter(Boolean).join('\n'),
      });
      const savedRequest = result.data?.request;
      const checkoutToken = result.data?.checkoutToken;
      const payableAmount = Number(selectedService.price) * requestedQuantity;
      if (savedRequest?.id && typeof checkoutToken === 'string' && checkoutToken.length >= 32 && Number.isFinite(payableAmount) && payableAmount > 0) {
        const nextCheckout = {
          requestId: String(savedRequest.id), checkoutToken,
          referenceNumber: String(result.data.referenceNumber || savedRequest.reference_number || ''),
          serviceName: String(selectedService.name || 'EDUKEN service'), amount: payableAmount, quantity: requestedQuantity,
          email: String(fd.get('email') || '').trim(), customerName: String(fd.get('customerName') || '').trim(),
          paymentStatus: 'Not paid',
        };
        try { window.sessionStorage.setItem('eduken_guest_checkout', JSON.stringify(nextCheckout)); }
        catch {
          showToast('Your request was saved, but this browser could not keep the checkout session. Contact EDUKEN CONSULT with reference ' + nextCheckout.referenceNumber + '.');
          formElement.reset(); setSelectedService(null); return;
        }
        formElement.reset();
        setCheckoutSession(nextCheckout); setPaymentEmail(nextCheckout.email); setPaymentMessage('');
        setPaymentPage(true); setSelectedService(null);
        window.history.pushState({}, document.title, '/make-payments');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        formElement.reset(); setSelectedService(null);
        showToast('Request received. Reference: ' + String(result.data.referenceNumber || 'saved') + '. The service price may need confirmation; EDUKEN will contact you.');
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not submit your request. Please try again.');
    } finally {
      setServiceSubmitting(false);
    }
  };

  const submitWalletServicePayment = async () => {
    if (!auth.isGoogleSignedIn() || !checkoutSession?.requestId || paymentSubmitting) return;
    setPaymentSubmitting(true);
    setPaymentMessage('Checking your wallet balance and confirming the service price…');
    try {
      const result = await api.post('/api/wallet/pay-service', { serviceRequestId: checkoutSession.requestId });
      const next = { ...checkoutSession, paymentStatus: 'Paid', paymentReference: result.data?.wallet?.payment_reference || '' };
      setCheckoutSession(next);
      setPaymentMessage('Payment completed from your EDUKEN Wallet. Your service request is marked as paid.');
      try { window.sessionStorage.setItem('eduken_guest_checkout', JSON.stringify(next)); } catch { /* visible success is preserved */ }
      window.dispatchEvent(new Event('eduken-wallet-updated'));
    } catch (error) {
      setPaymentMessage(error instanceof Error ? error.message : 'Wallet payment could not be completed. Check your wallet history before retrying.');
    } finally {
      setPaymentSubmitting(false);
    }
  };

  const submitGuestPayment = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (usesIsolatedTestBackend) {
      setPaymentMessage('Preview safety is enabled: external service checkout is disabled here. No payment has been started.');
      return;
    }
    if (!checkoutSession || paymentSubmitting || checkoutSession.paymentStatus === 'Paid') return;
    const email = paymentEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setPaymentMessage('Enter a valid email address so your payment receipt can be sent.');
      return;
    }
    setPaymentSubmitting(true);
    setPaymentMessage(paymentProvider === 'flutterwave' ? 'Preparing secure Flutterwave checkout…' : 'Preparing secure Paystack checkout…');
    try {
      const result = paymentProvider === 'flutterwave'
        ? await api.post('/api/flutterwave/payments/initialize-guest', {
            serviceRequestId: checkoutSession.requestId, checkoutToken: checkoutSession.checkoutToken, email,
          })
        : await api.post('/api/payments/initialize-guest', {
            serviceRequestId: checkoutSession.requestId, checkoutToken: checkoutSession.checkoutToken, email,
          });
      const confirmedAmount = Number(result.data?.payment?.amount);
      if (!Number.isFinite(confirmedAmount) || confirmedAmount <= 0) {
        throw new Error('The server did not return a valid payment amount. No payment was started.');
      }
      const priceChanged = Math.round(confirmedAmount * 100) !== Math.round(Number(checkoutSession.amount) * 100);
      const next = { ...checkoutSession, amount: confirmedAmount, email, paymentReference: result.data.reference, paymentProvider, paymentStatus: 'Pending' };
      setCheckoutSession(next);
      try { window.sessionStorage.setItem('eduken_guest_checkout', JSON.stringify(next)); } catch { /* token remains in memory */ }
      if (priceChanged) {
        setPaymentMessage('The published price changed since this request was opened. The total above has been updated. Review the new amount, then continue to ' + (paymentProvider === 'flutterwave' ? 'Flutterwave' : 'Paystack') + ' again. No payment has been taken yet.');
        return;
      }
      const authorizationUrl = result.data.authorizationUrl;
      const validCheckoutUrl = typeof authorizationUrl === 'string' && (
        paymentProvider === 'flutterwave'
          ? (authorizationUrl.startsWith('https://checkout.flutterwave.com/') || authorizationUrl.startsWith('https://checkout-v2.dev-flutterwave.com/'))
          : authorizationUrl.startsWith('https://checkout.paystack.com/')
      );
      if (!validCheckoutUrl) {
        throw new Error((paymentProvider === 'flutterwave' ? 'Flutterwave' : 'Paystack') + ' returned an invalid checkout address. No payment was started.');
      }
      window.location.assign(authorizationUrl);
    } catch (error) {
      setPaymentMessage(error instanceof Error ? error.message : 'Could not start payment. Please try again or contact EDUKEN CONSULT.');
    } finally { setPaymentSubmitting(false); }
  };

  const submitEmailAlerts = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (alertSubmitting) return;
    if (!alertTopics.length) {
      setAlertMessage('Choose at least one category.');
      return;
    }
    setAlertSubmitting(true);
    setAlertMessage('');
    try {
      const result = await api.post('/api/email-alerts/subscribe', {
        email: alertEmail,
        topics: alertTopics,
      });
      setAlertMessage(result.data.message || 'Check your inbox for a confirmation link.');
      setAlertEmail('');
    } catch (error) {
      setAlertMessage(error instanceof Error ? error.message : 'We could not start your email subscription. Please try again.');
    } finally {
      setAlertSubmitting(false);
    }
  };

  const confirmEmailAlertAction = async () => {
    if (!pendingEmailAction || emailActionSubmitting) return;
    setEmailActionSubmitting(true);
    try {
      const path = pendingEmailAction.type === 'verify'
        ? '/api/email-alerts/verify'
        : '/api/email-alerts/unsubscribe';
      const result = await api.post(path, { token: pendingEmailAction.token });
      const message = result.data.message || 'Your email alert preference has been updated.';
      setAlertMessage(message);
      setToast(message);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'This email alert link could not be processed.';
      setAlertMessage(message);
      setToast(message);
    } finally {
      setEmailActionSubmitting(false);
      setPendingEmailAction(null);
    }
  };

  const submitConsultation = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!auth.isGoogleSignedIn()) {
      setCustomerSignInRequest(current => current + 1);
      setToast('Please sign in with Google before sending a consultation request.');
      return;
    }
    const formElement = e.currentTarget;
    const fd = new FormData(formElement);
    try {
      await api.post('/consultations', {
        name: fd.get('name'),
        whatsapp: fd.get('whatsapp'),
        email: fd.get('email'),
        state: fd.get('state'),
        educationLevel: fd.get('educationLevel'),
        interest: fd.get('interest'),
        schoolCourse: fd.get('schoolCourse'),
        message: fd.get('message'),
      });
      trackEvent('consultation_submit', { target: 'Consultation form' });
      formElement.reset();
      showToast(
        'Consultation request received. We will follow up through your contact details.'
      );
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : 'We could not save your request. Please try again.'
      );
    }
  };

  const logout = async () => {
    await auth.signOut();
    setUser(null);
    setAdminView(false);
    // Keep the owner on the private /admin entrance with the sign-in prompt ready,
    // so signing out never strands them on a blank or public view.
    setLoginOpen(true);
  };

  const adminFields: Record<string, string[]> = {
    opportunities: [
      'title',
      'category',
      'description',
      'location',
      'deadline',
      'link',
      'status',
      'content',
      'eligibility',
      'benefits',
      'howToApply',
      'sourceUrl',
      'verified',
      'slug',
      'featured',
      'urgent',
      'notifyOnPublish',
      'notifyBrowserPush',
    ],
    admissions: [
      'school',
      'type',
      'course',
      'status',
      'deadline',
      'details',
      'link',
      'sourceUrl',
      'verified',
      'slug',
      'featured',
      'urgent',
      'notifyOnPublish',
      'notifyBrowserPush',
    ],
    updates: [
      'category',
      'title',
      'body',
      'sourceUrl',
      'verified',
      'slug',
      'featured',
      'urgent',
      'notifyBrowserPush',
      'status',
    ],
    faqs: ['question', 'answer', 'category', 'status'],
    services: ['name', 'category', 'description', 'requirements', 'price', 'is_available', 'status'],
  };

  const selectAdminTab = (tab: string) => {
    // Invalidate any slower request from the section we just left.
    adminLoadSequence.current += 1;
    setAdminTab(tab);
    setSelectedAdminContentIds([]);
    setAdminNavOpen(false);
    setForm({});
    if (tab === 'analytics') loadAnalytics();
    else if (tab === 'system-settings') loadSystemSettings();
    else if (tab === 'system-health') loadSystemHealth();
    else if (tab === 'trash') loadTrash();
    else if (tab !== 'overview' && tab !== 'quick-drafts' && tab !== 'payments' && tab !== 'cbt-questions' && tab !== 'academy-ebooks' && tab !== 'cbt-monitoring' && tab !== 'weekly-recognition') loadAdmin(tab);
  };

  if (adminView) {
    const fields = adminFields[adminTab] || [];
    return (
      <div className="admin-shell">
        {toast && (
          <div className="toast" role="status" aria-live="polite">
            <CheckCircle2 size={18} />
            <span>{toast}</span>
            <button type="button" aria-label="Dismiss notification" onClick={() => setToast('')}><X size={16} /></button>
          </div>
        )}
        {shareDraft && (
          <div className="share-composer-backdrop" role="dialog" aria-modal="true" aria-labelledby="share-composer-title">
            <section className="share-composer">
              <button type="button" className="share-composer-close" aria-label="Close share message" onClick={() => setShareDraft('')}>×</button>
              <span className="kicker">PUBLISHED SUCCESSFULLY</span>
              <h2 id="share-composer-title">Your update is ready to share 🎉</h2>
              <p>Review or edit this WhatsApp-ready message. Nothing is sent automatically.</p>
              <textarea aria-label="WhatsApp share message" value={shareDraft} onChange={e => setShareDraft(e.target.value)} />
              <div className="share-composer-actions">
                <button type="button" className="secondary" onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(shareDraft);
                    showToast('Share message copied. You can paste it into your WhatsApp DM or group.');
                  } catch {
                    showToast('Copy was blocked by this browser. Select the message and copy it manually.');
                  }
                }}>Copy message</button>
                <button type="button" className="primary" onClick={() => window.open('https://wa.me/?text=' + encodeURIComponent(shareDraft), '_blank', 'noopener,noreferrer')}>Open WhatsApp</button>
                <button type="button" className="secondary" onClick={() => setShareDraft('')}>Close</button>
              </div>
              <small>Choose a WhatsApp chat after it opens. EDUKEN does not send messages on your behalf.</small>
            </section>
          </div>
        )}
        {deleteTarget && (
          <div className="admin-confirm-backdrop">
            <section className="admin-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="admin-delete-title" aria-describedby="admin-delete-description">
              <h2 id="admin-delete-title">Move this item to Trash?</h2>
              <p id="admin-delete-description"><strong>{deleteTarget.item.title || deleteTarget.item.school || deleteTarget.item.question || deleteTarget.item.name || deleteTarget.item.id}</strong> will be hidden from the public website if published. You can restore it later from Trash.</p>
              <div className="admin-confirm-actions">
                <button type="button" className="secondary" disabled={deletingAdmin} onClick={() => setDeleteTarget(null)}>Cancel</button>
                <button type="button" className="danger" disabled={deletingAdmin} onClick={() => deleteAdmin(deleteTarget.item, deleteTarget.table)}>{deletingAdmin ? 'Moving…' : 'Move to Trash'}</button>
              </div>
            </section>
          </div>
        )}
        <header className="admin-header">
          <div className="admin-header-brand">
            <button className="admin-mobile-menu" type="button" aria-label="Open admin navigation" aria-controls="eduken-admin-nav" aria-expanded={adminNavOpen} onClick={() => setAdminNavOpen(value => !value)}>
              <Menu size={21} />
            </button>
            <div className="brand">
              <img className="brand-logo" src="./icons/icon.svg" alt="EDUKEN CONSULT" />
              <span>EDUKEN <b>ADMIN</b></span>
            </div>
          </div>
          <div className="admin-user">
            <span>{user?.email}</span>
            <button
              className="secondary"
              type="button"
              onClick={() => void sendAdminBrowserPushTest()}
              disabled={browserPushTestLoading}
              aria-label="Send a test EDUKEN alert to my device"
            >
              {browserPushTestLoading ? 'Sending test…' : 'Send test to my device'}
            </button>
            {browserPushTestMessage ? <span role="status" aria-live="polite">{browserPushTestMessage}</span> : null}
            <button onClick={logout}>
              <LogOut size={16} /> Sign out
            </button>
          </div>
        </header>
        <div className="admin-layout">
          {adminNavOpen ? <button className="admin-nav-backdrop" type="button" aria-label="Close admin navigation" onClick={() => setAdminNavOpen(false)} /> : null}
          <aside className={`admin-side ${adminNavOpen ? 'is-open' : ''}`} id="eduken-admin-nav" aria-label="Admin navigation">
            <div className="admin-side-heading">
              <span className="admin-side-eyebrow">WORKSPACE</span>
              <strong>Management</strong>
            </div>
            <button className={adminTab === 'overview' ? 'active' : ''} onClick={() => selectAdminTab('overview')}>
              <LayoutDashboard size={17} /><span>Overview</span>
            </button>
            {[
              { title: 'Content management', items: ['quick-drafts', 'opportunities', 'admissions', 'updates', 'faqs', 'trash'] },
              { title: 'Business operations', items: ['services', 'consultations', 'service-requests', 'payments'] },
              { title: 'Student & CBT', items: ['cbt-monitoring', 'weekly-recognition', 'cbt-questions', 'academy-ebooks'] },
              { title: 'Insights & system', items: ['analytics', 'system-settings', 'system-health'] },
            ].map(group => (
              <div className="admin-nav-group" key={group.title}>
                <span className="admin-nav-group-title">{group.title}</span>
                {group.items.map(tab => (
                  <button className={adminTab === tab ? 'active' : ''} key={tab} onClick={() => selectAdminTab(tab)}>
                    <span className="admin-nav-dot" aria-hidden="true" />
                    <span>{tab === 'quick-drafts' ? 'Quick Draft Inbox' : tab === 'service-requests' ? 'Service Requests' : tab === 'weekly-recognition' ? 'Weekly CBT Recognition' : tab === 'cbt-monitoring' ? 'CBT Monitoring' : tab === 'cbt-questions' ? 'CBT Question Bank' : tab === 'academy-ebooks' ? 'Academy Ebook Catalogue' : tab === 'system-settings' ? 'Manage System' : tab === 'system-health' ? 'System Health' : tab === 'analytics' ? 'Analytics & Insights' : tab[0].toUpperCase() + tab.slice(1)}</span>
                  </button>
                ))}
              </div>
            ))}
            <div className="admin-side-footer">
              <button onClick={() => window.location.assign('/')}>← <span>View public website</span></button>
            </div>
          </aside>
          <main className="admin-main">
            <div className="admin-title">
              <div>
                <span className="kicker">EDUKEN CONSULT</span>
                <h1>{adminTab === 'overview' ? 'Dashboard Overview' : adminTab === 'quick-drafts' ? 'Quick Draft Inbox' : adminTab === 'analytics' ? 'Analytics & Insights' : adminTab === 'system-settings' ? 'Manage System' : adminTab === 'system-health' ? 'System Health' : adminTab === 'cbt-questions' ? 'CBT Question Bank' : adminTab === 'cbt-monitoring' ? 'CBT Monitoring' : adminTab === 'weekly-recognition' ? 'Weekly CBT Recognition' : adminTab === 'trash' ? 'Trash / Recycle Bin' : adminTab === 'payments' ? 'Payment records' : adminTab[0].toUpperCase() + adminTab.slice(1) + ' Manager'}</h1>
              </div>
              {adminTab !== 'quick-drafts' && adminTab !== 'consultations' && adminTab !== 'service-requests' && adminTab !== 'payments' && adminTab !== 'analytics' && adminTab !== 'system-settings' && adminTab !== 'system-health' && adminTab !== 'cbt-monitoring' && adminTab !== 'weekly-recognition' && adminTab !== 'trash' && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  {adminTab === 'services' && (
                    <button
                      className="secondary"
                      type="button"
                      disabled={addingServiceTemplates || savingAdminMode !== null}
                      onClick={() => void addJambServiceTemplates()}
                    >
                      {addingServiceTemplates ? 'Adding templates…' : 'Add JAMB service templates'}
                    </button>
                  )}
                  <button className="primary" onClick={() => setForm(['opportunities', 'admissions', 'updates'].includes(adminTab) ? { ...(adminTab === 'opportunities' ? { notifyOnPublish: systemSettings.defaultNotifyOnPublish } : {}), notifyBrowserPush: true } : {})}>
                    <Plus size={17} /> New
                  </button>
                </div>
              )}
            </div>
            {adminTab === 'academy-ebooks' ? (
              <Suspense fallback={<SectionLoading />}><AcademyEbookAdmin /></Suspense>
            ) : adminTab === 'overview' ? (
              <section className="admin-overview">
                <div className="admin-welcome-card">
                  <div>
                    <span className="admin-overline">YOUR EDUKEN WORKSPACE</span>
                    <h2>Welcome back, Administrator</h2>
                    <p>Manage opportunities, support students and keep your education platform up to date.</p>
                  </div>
                  <div className="admin-welcome-mark"><LayoutDashboard size={34} /></div>
                </div>
                <div className="admin-overview-heading">
                  <div><span className="admin-overline">QUICK ACCESS</span><h2>What would you like to manage?</h2></div>
                </div>
                <div className="admin-shortcut-grid">
                  {[
                    { tab: 'quick-drafts', title: 'Quick Draft Inbox', desc: 'Review content waiting for your approval', mark: 'QD' },
                    { tab: 'opportunities', title: 'Opportunities', desc: 'Manage jobs, scholarships and internships', mark: 'OP' },
                    { tab: 'admissions', title: 'Admissions', desc: 'Update school and admission information', mark: 'AD' },
                    { tab: 'updates', title: 'Education updates', desc: 'Publish important news and announcements', mark: 'UP' },
                    { tab: 'service-requests', title: 'Service requests', desc: 'Review requests from customers', mark: 'SR' },
                    { tab: 'cbt-monitoring', title: 'CBT monitoring', desc: 'Monitor student practice and mock activity', mark: 'CB' },
                  ].map(item => (
                    <button className="admin-shortcut-card" type="button" key={item.tab} onClick={() => selectAdminTab(item.tab)}>
                      <span className="admin-shortcut-mark">{item.mark}</span>
                      <span className="admin-shortcut-copy"><strong>{item.title}</strong><small>{item.desc}</small></span>
                      <span className="admin-shortcut-arrow" aria-hidden="true">↗</span>
                    </button>
                  ))}
                </div>
                <div className="admin-overview-note"><strong>Administrator access</strong><span>Changes made in this workspace use your existing protected admin account and permissions.</span></div>
              </section>
            ) : adminTab === 'quick-drafts' ? (
              <Suspense fallback={<SectionLoading />}><QuickDraftInbox onNavigate={selectAdminTab} /></Suspense>
            ) : adminTab === 'trash' ? (
              <section className="analytics-panel" aria-label="Trashed content">
                <div className="analytics-toolbar">
                  <div><span className="tag">ADMIN ONLY · RECOVERABLE CONTENT</span><p>Items here are hidden from the public website. Restore returns each item to its previous draft or published state.</p></div>
                  <button className="secondary" type="button" onClick={() => void loadTrash()} disabled={trashLoading}>{trashLoading ? 'Refreshing…' : '↻ Refresh'}</button>
                </div>
                {adminTrashItems.length ? (
                  <div className="analytics-toolbar">
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input type="checkbox" checked={selectedTrashIds.length === adminTrashItems.length && adminTrashItems.length > 0} onChange={event => setSelectedTrashIds(event.target.checked ? adminTrashItems.map(item => item.content_type + ':' + item.id) : [])} />
                      Select all ({adminTrashItems.length})
                    </label>
                    <span>{selectedTrashIds.length} selected</span>
                    <button className="secondary" type="button" disabled={!selectedTrashIds.length || trashBusyId !== null} onClick={() => void bulkRestoreTrashItems()}>Restore selected</button>
                    <button className="danger" type="button" disabled={!selectedTrashIds.length || trashBusyId !== null} onClick={() => void bulkPermanentlyDeleteTrashItems()}>Delete selected forever</button>
                  </div>
                ) : null}
                {trashLoading ? <div className="admin-empty">Loading Trash…</div> : adminTrashItems.length ? (
                  <div className="system-settings-list">
                    {adminTrashItems.map(item => (
                      <article className="system-setting-row" key={item.content_type + ':' + item.id}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <input type="checkbox" checked={selectedTrashIds.includes(item.content_type + ':' + item.id)} onChange={event => setSelectedTrashIds(current => event.target.checked ? [...current, item.content_type + ':' + item.id] : current.filter(key => key !== item.content_type + ':' + item.id))} aria-label={'Select ' + (item.title || item.name || item.id)} />
                        </label>
                        <span className="system-setting-copy">
                          <b>{item.title || item.school || item.question || item.name || item.id}</b>
                          <small>{String(item.content_type).toUpperCase()} · {item.is_published ? 'Was published' : 'Draft'} · Moved to Trash: {item.deleted_at ? formatNigeriaDate(item.deleted_at) : '—'}</small>
                        </span>
                        <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button className="secondary" type="button" disabled={trashBusyId === item.id} onClick={() => void restoreTrashItem(item)}>{trashBusyId === item.id ? 'Working…' : 'Restore'}</button>
                          <button className="danger" type="button" disabled={trashBusyId === item.id} onClick={() => void permanentlyDeleteTrashItem(item)}>Delete forever</button>
                        </span>
                      </article>
                    ))}
                  </div>
                ) : <div className="admin-empty">Trash is empty. Deleted content will appear here.</div>}
              </section>
            ) : adminTab === 'cbt-monitoring' ? (
              <Suspense fallback={<SectionLoading />}><CbtMonitoringAdmin /></Suspense>
            ) : adminTab === 'weekly-recognition' ? (
              <Suspense fallback={<SectionLoading />}><CbtWeeklyRecognitionAdmin /></Suspense>
            ) : adminTab === 'cbt-questions' ? (
              <Suspense fallback={<SectionLoading />}><CbtQuestionBankAdmin /></Suspense>
            ) : adminTab === 'system-health' ? (
              <section className="analytics-panel" aria-label="System health checks">
                <div className="analytics-toolbar">
                  <div>
                    <span className="tag">ADMIN ONLY · READ-ONLY CHECKS</span>
                    <p><a href="https://github.com/timmyjoe385-netizen/EDUKEN-CONSULT-/actions/workflows/health-check.yml" target="_blank" rel="noreferrer">Open monitoring run history and alert delivery logs ↗</a></p>
                    <p>Scheduled monitoring sends separate email alerts. This page runs live checks when opened or refreshed; email configuration status does not guarantee inbox delivery.</p>
                    {systemHealth?.checkedAt ? <small>Last checked: {formatNigeriaDate(systemHealth.checkedAt)}</small> : null}
                  </div>
                  <button className="primary" type="button" onClick={() => void loadSystemHealth()} disabled={systemHealthLoading}>{systemHealthLoading ? 'Checking…' : '↻ Check again'}</button>
                  <button className="secondary" type="button" onClick={() => void sendAdminBrowserPushTest()} disabled={browserPushTestLoading}>{browserPushTestLoading ? 'Sending test…' : 'Send test to my device'}</button>
                </div>
                {systemHealthError ? <div className="analytics-error" role="alert"><b>Health checks could not load</b><p>{systemHealthError}</p></div> : null}
                {browserPushTestMessage ? <p role="status" className="system-settings-footnote">{browserPushTestMessage}</p> : null}
                {systemHealthLoading && !systemHealth ? <div className="admin-empty">Checking monitored services…</div> : null}
                {systemHealth ? (
                  <div className="system-settings-list">
                    {systemHealth.checks.map(check => (
                      <article className="system-setting-row" key={check.name}>
                        <span className="system-setting-copy"><b>{check.name}</b><small>{check.detail}</small><small>Checked: {formatNigeriaDate(check.checkedAt)}</small></span>
                        <span className="tag" role="status">{check.status === 'operational' ? '🟢 OPERATIONAL' : check.status === 'degraded' ? '🟠 DEGRADED' : check.status === 'down' ? '🔴 DOWN' : '⚪ NOT CHECKED'}</span>
                      </article>
                    ))}
                  </div>
                ) : null}
                <p className="system-settings-footnote">Payment checks verify configuration only; no payment is created. Detailed errors, environment values, and credentials are never shown here.</p>
              </section>
            ) : adminTab === 'system-settings' ? (
              <section className="system-settings-panel">
                <div className="system-settings-intro">
                  <span className="tag">ADMIN ONLY · SAVES IMMEDIATELY</span>
                  <h2>System-wide preferences</h2>
                  <p>These controls are separate from creating or publishing content. Changes are saved to the protected settings store; if a save fails, the previous value is restored.</p>
                </div>
                {settingsError ? <div className="analytics-error" role="alert"><b>Settings need attention</b><p>{settingsError}</p><button className="secondary" type="button" onClick={() => void loadSystemSettings()}>Retry loading</button></div> : null}
                {settingsLoading ? <div className="admin-empty">Loading saved system settings…</div> : (
                  <div className="system-settings-list">
                    <label className="system-setting-row">
                      <span className="system-setting-copy"><b>Subscriber notifications</b><small>Allow opted-in subscribers to receive notifications when an opportunity is published.</small></span>
                      <span className="admin-toggle-control"><input type="checkbox" role="switch" checked={systemSettings.subscriberNotificationsEnabled} disabled={settingsSaving !== null} onChange={event => void updateSystemSetting('subscriberNotificationsEnabled', event.target.checked)} /><span>{settingsSaving === 'subscriberNotificationsEnabled' ? 'SAVING…' : systemSettings.subscriberNotificationsEnabled ? 'ON' : 'OFF'}</span></span>
                    </label>
                    <label className="system-setting-row">
                      <span className="system-setting-copy"><b>Smart Alerts · deadline email reminders</b><small>Allow the automated email-alert queue to schedule and reschedule opportunity deadline reminders.</small></span>
                      <span className="admin-toggle-control"><input type="checkbox" role="switch" checked={systemSettings.deadlineEmailAlertsEnabled} disabled={settingsSaving !== null} onChange={event => void updateSystemSetting('deadlineEmailAlertsEnabled', event.target.checked)} /><span>{settingsSaving === 'deadlineEmailAlertsEnabled' ? 'SAVING…' : systemSettings.deadlineEmailAlertsEnabled ? 'ON' : 'OFF'}</span></span>
                    </label>
                    <label className="system-setting-row">
                      <span className="system-setting-copy"><b>Default “Notify on Publish”</b><small>Preselect the notification option when an administrator creates a new opportunity. Existing items are not changed.</small></span>
                      <span className="admin-toggle-control"><input type="checkbox" role="switch" checked={systemSettings.defaultNotifyOnPublish} disabled={settingsSaving !== null} onChange={event => void updateSystemSetting('defaultNotifyOnPublish', event.target.checked)} /><span>{settingsSaving === 'defaultNotifyOnPublish' ? 'SAVING…' : systemSettings.defaultNotifyOnPublish ? 'ON' : 'OFF'}</span></span>
                    </label>
                  </div>
                )}
                <p className="system-settings-footnote">Content publishing remains available in its own manager tabs. These settings do not grant admin access; server-side Google-account authorization remains required.</p>
              </section>
            ) : adminTab === 'analytics' ? (
              <section className="analytics-panel">
                              <div className="analytics-toolbar">
                                <div>
                                  <span className="tag">First-party analytics</span>
                                  <p>Anonymous site activity. Visitor counts are estimates based on anonymous browser IDs.</p>
                                </div>
                                <div className="analytics-controls">
                                  <select value={analyticsDays} onChange={e => { const days = Number(e.target.value); setAnalyticsDays(days); loadAnalytics(days); }} aria-label="Analytics date range">
                                    <option value={7}>Last 7 days</option>
                                    <option value={30}>Last 30 days</option>
                                    <option value={90}>Last 90 days</option>
                                  </select>
                                  <button className="primary" onClick={() => loadAnalytics()} disabled={analyticsLoading}>{analyticsLoading ? 'Refreshing…' : '↻ Refresh'}</button>
                                </div>
                              </div>
                              {analyticsError ? <div className="analytics-error"><b>Analytics could not load</b><p>{analyticsError}</p><small>Analytics storage is separate from the content database.</small></div> : null}
                              {analyticsLoading && !analyticsSummary ? <div className="admin-empty">Loading analytics…</div> : null}
                              {analyticsSummary ? (
                                <>
                                  <div className="analytics-cards">
                                    <article><span>Unique visitors</span><strong>{analyticsSummary.totals?.visitors ?? 0}</strong><small>Estimated unique browsers</small></article>
                                    <article><span>Page views</span><strong>{analyticsSummary.totals?.pageViews ?? 0}</strong><small>Across {analyticsSummary.days} days</small></article>
                                    <article><span>Clicks</span><strong>{analyticsSummary.totals?.clicks ?? 0}</strong><small>Buttons and outgoing links</small></article>
                                    <article><span>Online estimate</span><strong>{analyticsSummary.onlineNow ?? 0}</strong><small>Active in the last 5 minutes</small></article>
                                    <article><span>AI queries</span><strong>{analyticsSummary.totals?.aiQueries ?? 0}</strong><small>Submitted to EDUKEN AI</small></article>
                                    <article><span>Consultation leads</span><strong>{analyticsSummary.totals?.consultationSubmissions ?? 0}</strong><small>Successful form submissions</small></article>
                                  </div>
                                  <div className="analytics-grid">
                                    <article className="analytics-card"><h3>Most visited pages</h3>{(analyticsSummary.topPages || []).length ? analyticsSummary.topPages.map((item: any) => <div className="analytics-row" key={item.label}><span>{item.label === '/' ? 'Homepage' : (item.label || 'Unknown page')}</span><b>{item.count}</b></div>) : <p>{analyticsSummary.totals?.pageViews ? 'Page views are recorded, but the page breakdown is unavailable. Tap Refresh to try again.' : 'No page views recorded yet.'}</p>}</article>
                                    <article className="analytics-card"><h3>Most clicked items</h3>{(analyticsSummary.topTargets || []).length ? analyticsSummary.topTargets.map((item: any) => <div className="analytics-row" key={item.label}><span>{item.label}</span><b>{item.count}</b></div>) : <p>No clicks recorded yet.</p>}</article>
                                    <article className="analytics-card"><h3>Traffic sources</h3>{(analyticsSummary.sources || []).length ? analyticsSummary.sources.map((item: any) => <div className="analytics-row" key={item.label}><span>{item.label || 'Direct'}</span><b>{item.count}</b></div>) : <p>Sources appear as traffic arrives.</p>}</article>
                                    <article className="analytics-card"><h3>Devices</h3>{(analyticsSummary.devices || []).length ? analyticsSummary.devices.map((item: any) => <div className="analytics-row" key={item.label}><span>{item.label}</span><b>{item.count}</b></div>) : <p>No device data yet.</p>}</article>
                                    <article className="analytics-card"><h3>Visitor countries</h3>{(analyticsSummary.countries || []).length ? analyticsSummary.countries.map((item: any) => <div className="analytics-row" key={item.label}><span>{item.label}</span><b>{item.count}</b></div>) : <p>Country data appears as traffic arrives.</p>}</article>
                                    <article className="analytics-card"><h3>Daily page views</h3>{(analyticsSummary.daily || []).length ? analyticsSummary.daily.map((item: any) => <div className="analytics-row" key={item.day}><span>{item.day}</span><b>{item.views}</b></div>) : <p>No daily trend yet.</p>}</article>
                                  </div>
                                  <p className="analytics-privacy">{analyticsSummary.privacy || 'Analytics are anonymous and designed to avoid collecting personal details.'} Last updated {analyticsSummary.generatedAt ? formatNigeriaDate(analyticsSummary.generatedAt) : 'just now'}.</p>
                                </>
                              ) : null}
                            </section>
            ) : adminTab === 'payments' ? (
              <Suspense fallback={<SectionLoading />}><PaymentsAdmin /></Suspense>
            ) : adminTab === 'service-requests' ? (
              <div className="admin-list">
                {serviceRequests.length === 0 ? (
                  <div className="admin-empty">No service requests yet.</div>
                ) : serviceRequests.map(item => (
                  <article className="admin-item" key={item.id}>
                    <div>
                      <span className="tag">{item.status || 'New Requests'}</span>
                      <h3>{item.reference_number || 'Service request'} — {item.services?.name || 'Service enquiry'}</h3>
                      <p>{item.details}</p>
                      <small>{item.customer_name} • {item.whatsapp} • {item.email || 'No email'} • {item.created_at ? formatNigeriaDate(item.created_at) : ''}</small>
                      <small>Payment: {((Array.isArray(item.payments) ? item.payments : item.payments ? [item.payments] : []).find((payment: Item) => payment.status === 'Paid') || (Array.isArray(item.payments) ? item.payments : item.payments ? [item.payments] : [])[0])?.status || (item.status === 'Paid' ? 'Paid' : 'Not paid')} {((Array.isArray(item.payments) ? item.payments : item.payments ? [item.payments] : []).find((payment: Item) => payment.status === 'Paid')?.amount != null) ? '· ₦' + Number((Array.isArray(item.payments) ? item.payments : item.payments ? [item.payments] : []).find((payment: Item) => payment.status === 'Paid')?.amount).toLocaleString('en-NG') : ''}</small>
                    </div>
                    <select aria-label={'Fulfilment status for ' + (item.reference_number || 'service request')} value={item.status || 'New Requests'} disabled={item.status === 'Completed'} onChange={e => updateServiceRequest(item, e.target.value)}>
                      {((Array.isArray(item.payments) ? item.payments : item.payments ? [item.payments] : []).some((payment: Item) => payment.status === 'Paid') || item.status === 'Paid') ? (
                        <>
                          {item.status === 'Paid' && <option value="Paid" disabled>Paid — awaiting processing</option>}
                          {item.status !== 'Paid' && !['In Progress', 'Completed'].includes(item.status) && <option value={item.status} disabled>{item.status} — payment confirmed</option>}
                          <option>In Progress</option><option>Completed</option>
                        </>
                      ) : (
                        <>
                          <option>New Requests</option><option>Contacted</option><option>In Progress</option><option>Completed</option><option>Cancelled</option>
                        </>
                      )}
                    </select>
                    <details className="admin-deliverable-upload">
                      <summary>Upload result / document</summary>
                      {item.user_id ? (
                        <form className="service-request-form" onSubmit={e => void uploadServiceDeliverable(e, item)}>
                          <label className="service-request-field">
                            <span>Document title</span>
                            <input name="deliverableTitle" maxLength={160} required placeholder="e.g. Admission result letter" />
                          </label>
                          <label className="service-request-field">
                            <span>Short description (optional)</span>
                            <textarea name="deliverableDescription" maxLength={3000} rows={2} placeholder="Tell the student what this file contains." />
                          </label>
                          <label className="service-request-field">
                            <span>File (PDF, image, TXT, DOCX or XLSX; max 15 MB)</span>
                            <input name="deliverableFile" type="file" required accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.docx,.xlsx,application/pdf,image/jpeg,image/png,image/webp,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" />
                          </label>
                          <label className="admin-deliverable-publish">
                            <input type="checkbox" name="publishDeliverable" defaultChecked />
                            Publish immediately to the student's account
                          </label>
                          <button className="primary" type="submit" disabled={uploadingDeliverableFor === item.id}>
                            {uploadingDeliverableFor === item.id ? 'Uploading securely…' : 'Upload document'}
                          </button>
                          {deliverableAdminMessage ? <p role="status" aria-live="polite">{deliverableAdminMessage}</p> : null}
                        </form>
                      ) : (
                        <p>This request is not linked to a signed-in student account, so secure account delivery is unavailable. Do not link it using email alone.</p>
                      )}
                    </details>
                  </article>
                ))}
              </div>
            ) : adminTab === 'consultations' ? (
              <div className="admin-list">
                {consultations.length === 0 ? (
                  <div className="admin-empty">
                    No consultation requests yet.
                  </div>
                ) : (
                  consultations.map(item => (
                    <article className="admin-item" key={item.id}>
                      <div>
                        <span className="tag">{item.status}</span>
                        <h3>{item.name}</h3>
                        <p>{item.message}</p>
                        <small>
                          {item.whatsapp} • {item.email || 'No email'} •{' '}
                          {item.createdAt}
                        </small>
                      </div>
                      <select
                        value={item.status || 'New'}
                        onChange={e => updateConsultation(item, e.target.value)}
                      >
                        <option>New</option>
                        <option>Contacted</option>
                        <option>Completed</option>
                        <option>Archived</option>
                      </select>
                    </article>
                  ))
                )}
              </div>
            ) : (
              <div className="admin-grid">
                <div className="admin-list">
                  {['opportunities', 'admissions', 'updates', 'faqs', 'services'].includes(adminTab) && adminItems.length > 0 ? (
                    <div className="analytics-toolbar">
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <input type="checkbox" checked={selectedAdminContentIds.length === adminItems.length && adminItems.length > 0} onChange={event => setSelectedAdminContentIds(event.target.checked ? adminItems.map(item => item.id) : [])} />
                        Select all ({adminItems.length})
                      </label>
                      <span>{selectedAdminContentIds.length} selected</span>
                      <button className="danger" type="button" disabled={!selectedAdminContentIds.length || deletingAdmin} onClick={() => void bulkMoveAdminContentToTrash()}>{deletingAdmin ? 'Moving…' : 'Move selected to Trash'}</button>
                    </div>
                  ) : null}
                  {adminItems.map(item => (
                    <article className="admin-item" key={item.id}>
                      <div>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                          <input type="checkbox" checked={selectedAdminContentIds.includes(item.id)} onChange={event => setSelectedAdminContentIds(current => event.target.checked ? [...current, item.id] : current.filter(id => id !== item.id))} aria-label={'Select ' + (item.title || item.name || item.id)} />
                          <span className="tag">Select</span>
                        </label>
                        {adminTab === 'opportunities' ? (
                          <div className="admin-item-meta">
                            <span className="tag">{item.category || 'Opportunity'}</span>
                            <span className="tag" aria-label="Publication status">
                              {item.is_published === false ||
                              String(item.is_published).toLowerCase() === 'false' ||
                              String(item.is_published) === '0' ||
                              String(item.status || '').toUpperCase() === 'DRAFT'
                                ? 'Draft'
                                : 'Published'}
                            </span>
                            {isExpiredOpportunity(item) && (
                              <span className="tag admin-expired-status" aria-label="Expired opportunity">
                                Expired — hidden from public list
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="tag">
                            {item.category || item.status || 'Published'}
                          </span>
                        )}
                        <h3>
                          {item.title ||
                            item.school ||
                            item.question ||
                            item.name}
                        </h3>
                        <p>
                          {item.description ||
                            item.body ||
                            item.answer ||
                            item.course ||
                            ''}
                        </p>
                      </div>
                      <div className="admin-actions">
                        {adminTab === 'opportunities' &&
                          (String(item.status || '').toUpperCase() === 'PUBLISHED' ||
                            item.is_published === true ||
                            String(item.is_published).toLowerCase() === 'true' ||
                            String(item.is_published) === '1') && (
                            <button
                              type="button"
                              className="secondary"
                              onClick={() => shareOpportunityOnWhatsApp(item)}
                              title="Share a teaser with a Read More link on WhatsApp"
                            >
                              <Share2 size={14} /> Share
                            </button>
                          )}
                        {adminTab === 'admissions' &&
                          (String(item.status || '').toUpperCase() === 'PUBLISHED' ||
                            item.is_published === true ||
                            String(item.is_published).toLowerCase() === 'true' ||
                            String(item.is_published) === '1') && (
                            <button
                              type="button"
                              className="secondary"
                              onClick={() => shareAdmissionOnWhatsApp(item)}
                              title="Share this published admission post and its direct EDUKEN link on WhatsApp"
                            >
                              <Share2 size={14} /> Share on WhatsApp
                            </button>
                          )}
                        {adminTab === 'updates' &&
                          (String(item.status || '').toUpperCase() === 'PUBLISHED' ||
                            item.is_published === true ||
                            String(item.is_published).toLowerCase() === 'true' ||
                            String(item.is_published) === '1') && (
                            <button
                              type="button"
                              className="secondary"
                              onClick={() => shareUpdateOnWhatsApp(item)}
                              title="Share this published educational update on WhatsApp"
                            >
                              <Share2 size={14} /> Share on WhatsApp
                            </button>
                          )}
                        <button onClick={() => setForm(adminTab === 'opportunities' ? { ...item, status: (item.is_published === true || String(item.is_published).toLowerCase() === 'true' || String(item.is_published) === '1') ? 'PUBLISHED' : 'DRAFT' } : item)}>Edit</button>
                        <button
                          className="danger"
                          onClick={() => setDeleteTarget({ item, table: adminTab })}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
                <div className="admin-editor">
                  <h2>{form.id ? 'Edit item' : 'Create item'}</h2>
                  {fields.map(field => {
                    const booleanFields = [
                      'verified',
                      'featured',
                      'urgent',
                      'notifyOnPublish',
                      'notifyBrowserPush',
                    ];
                    const isBoolean = booleanFields.includes(field);
                    const isLongText = [
                      'content',
                      'description',
                      'details',
                      'body',
                      'answer',
                      'eligibility',
                      'benefits',
                      'howToApply',
                      'requirements',
                    ].includes(field);
                    const checked =
                      form[field] === true ||
                      String(form[field]).toLowerCase() === 'true' ||
                      String(form[field]) === '1';
                    const fieldLabel = field === 'notifyBrowserPush'
                      ? 'Send browser push alerts when published'
                      : field
                        .replace(/_/g, ' ')
                        .replace(/([A-Z])/g, ' $1')
                        .replace(/^./, letter => letter.toUpperCase());
                    return (
                      <label
                        key={field}
                        className={isBoolean ? 'admin-toggle-field' : undefined}
                      >
                        <span>{fieldLabel}</span>
                        {field === 'is_available' ? (
                          <select
                            value={String(form.is_available === undefined ? true : form.is_available).toLowerCase() === 'true' ? 'true' : 'false'}
                            onChange={e => setForm({ ...form, is_available: e.target.value === 'true' })}
                          >
                            <option value="true">Available</option>
                            <option value="false">Unavailable</option>
                          </select>
                        ) : field === 'status' ? (
                          <select
                            value={String(form.status || (form.is_published ? 'PUBLISHED' : 'DRAFT')).toUpperCase() === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT'}
                            onChange={e => setForm({ ...form, status: e.target.value, is_published: e.target.value === 'PUBLISHED' })}
                          >
                            <option value="DRAFT">Draft</option>
                            <option value="PUBLISHED">Published</option>
                          </select>
                        ) : isBoolean ? (
                          <span className="admin-toggle-control">
                            <input
                              type="checkbox"
                              role="switch"
                              checked={checked}
                              onChange={e =>
                                setForm({ ...form, [field]: e.target.checked })
                              }
                            />
                            <span>{checked ? 'ON' : 'OFF'}</span>
                          </span>
                        ) : isLongText ? (
                          <>
                            <div className="rich-editor-toolbar" role="group" aria-label="Text formatting">
                              <button type="button" className="secondary" onMouseDown={event => event.preventDefault()} onClick={() => formatAdminText(field, 'bold')}><b>B</b> Bold</button>
                              <button type="button" className="secondary" onMouseDown={event => event.preventDefault()} onClick={() => formatAdminText(field, 'heading')}>Subheading</button>
                              <button type="button" className="secondary" onMouseDown={event => event.preventDefault()} onClick={() => formatAdminText(field, 'bullet')}>• Bullet</button>
                            </div>
                            <textarea
                              ref={contentEditorRef}
                              value={form[field] ?? ''}
                              onChange={e => setForm({ ...form, [field]: e.target.value })}
                              rows={field === 'content' ? 8 : 5}
                              placeholder="Write normally. Select words and tap Bold, or add a subheading or bullet point."
                            />
                            <small className="rich-editor-hint">Formatting preview</small>
                            <RichContent text={String(form[field] ?? '')} className="rich-content rich-content-preview" />
                          </>
                        ) : /(^|_)(date|deadline|expires_at|scheduled_at|start_date|end_date|publish_at)(_|$)/i.test(field) ? (
                          <input
                            type={/(_at|datetime|scheduled_at|publish_at)$/i.test(field) ? 'datetime-local' : 'date'}
                            value={(() => {
                              const raw = String(form[field] ?? '').trim();
                              if (!raw) return '';
                              if (/(_at|datetime|scheduled_at|publish_at)$/i.test(field)) {
                                const parsed = new Date(raw);
                                if (Number.isNaN(parsed.getTime())) return '';
                                const local = new Date(parsed.getTime() - parsed.getTimezoneOffset() * 60000);
                                return local.toISOString().slice(0, 16);
                              }
                              const iso = raw.match(/^(\d{4}-\d{2}-\d{2})/);
                              if (iso) return iso[1];
                              const human = raw.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)\s+(\d{4})\b/i);
                              if (!human) return '';
                              const month = Date.parse(human[2] + ' 1, 2000');
                              if (Number.isNaN(month)) return '';
                              const date = new Date(Number(human[3]), new Date(month).getMonth(), Number(human[1]));
                              if (date.getFullYear() !== Number(human[3]) || date.getMonth() !== new Date(month).getMonth() || date.getDate() !== Number(human[1])) return '';
                              return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
                            })()}
                            onChange={e => {
                              const selectedDate = e.target.value;
                              setForm(current => ({ ...current, [field]: selectedDate }));
                            }}
                            aria-label={field.replace(/_/g, ' ') + ' (optional)'}
                          />
                        ) : field === 'price' ? (
                          <input
                            type="number"
                            min="0"
                            step="1"
                            inputMode="numeric"
                            value={form[field] ?? ''}
                            onChange={e => setForm({ ...form, [field]: e.target.value })}
                          />
                        ) : (
                          <input
                            value={form[field] ?? ''}
                            onChange={e =>
                              setForm({ ...form, [field]: e.target.value })
                            }
                          />
                        )}
                      </label>
                    );
                  })}
                  {adminTab === 'opportunities' ? (
                    <div className="admin-editor-actions">
                      <button
                        className="secondary"
                        type="button"
                        disabled={
                          savingAdminMode !== null ||
                          !form.id ||
                          !(String(form.status || '').toUpperCase() === 'PUBLISHED' ||
                            form.is_published === true ||
                            String(form.is_published).toLowerCase() === 'true' ||
                            String(form.is_published) === '1')
                        }
                        onClick={() => shareOpportunityOnWhatsApp(form as Item)}
                        title="Save and publish the opportunity before sharing its Read More link"
                      >
                        <Share2 size={15} /> Share to WhatsApp
                      </button>
                      <button className="secondary" disabled={savingAdminMode !== null} onClick={() => saveAdmin('draft')}>
                        {savingAdminMode === 'draft' ? 'Saving Draft…' : 'Save Draft'}
                      </button>
                      {form.id ? (
                        <>
                          <button className="primary" disabled={savingAdminMode !== null} onClick={() => saveAdmin('preserve')}>
                            {savingAdminMode === 'preserve' ? 'Saving…' : 'Save Changes'}
                          </button>
                          <button className="primary" disabled={savingAdminMode !== null} onClick={() => saveAdmin('publish')}>
                            {savingAdminMode === 'publish' ? 'Publishing…' : 'Publish Changes'}
                          </button>
                        </>
                      ) : (
                        <button className="primary" disabled={savingAdminMode !== null} onClick={() => saveAdmin('publish')}>
                          {savingAdminMode === 'publish' ? 'Publishing…' : 'Publish Item'}
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="admin-editor-actions">
                      <button
                        className="secondary"
                        type="button"
                        disabled={savingAdminMode !== null}
                        onClick={() => saveAdmin('draft')}
                      >
                        {savingAdminMode === 'draft' ? 'Saving Draft…' : 'Save Draft'}
                      </button>
                      {form.id ? (
                        <button
                          className="secondary"
                          type="button"
                          disabled={savingAdminMode !== null}
                          onClick={() => saveAdmin('preserve')}
                        >
                          {savingAdminMode === 'preserve' ? 'Saving…' : 'Save Changes'}
                        </button>
                      ) : null}
                      <button
                        className="primary"
                        type="button"
                        disabled={savingAdminMode !== null}
                        onClick={() => saveAdmin('publish')}
                      >
                        {savingAdminMode === 'publish' ? 'Publishing…' : (form.id ? 'Publish Changes' : 'Publish Item')}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    );
  }

  const activeOpportunity = articleSlug
    ? content.opportunities.find(
        o => (o.slug || makeSlug(o.title || o.id)) === articleSlug
      )
    : null;

  if (activeOpportunity) {
    return (
      <div className="site home-compact article-view">
        {toast && (
          <div className="toast">
            <CheckCircle2 size={18} />
            {toast}
          </div>
        )}
        <header className="nav" style={{ position: "static" }}>
          <a className="brand" href="#home" onClick={() => setArticleSlug('')}>
            <img
              className="brand-logo"
              src="./icons/icon.svg"
              alt="EDUKEN CONSULT"
            />
            <span>
              EDUKEN <b>CONSULT</b>
            </span>
          </a>
          <nav className="nav-links">
            <a href="#home">Home</a>
            <a href="#opportunities">Opportunities</a>
            <a href="#contact">Contact</a>
            {!installed && (
              <button className="install-nav" onClick={installApp}>
                Install App
              </button>
            )}
          </nav>
        </header>
        <main className="article-page">
          <button
            className="article-back"
            onClick={() => {
              window.location.hash = 'opportunities';
              setArticleSlug('');
            }}
          >
            <ArrowRight size={16} /> Back to Opportunity Hub
          </button>
          <div className="article-hero">
            <span className="tag">
              {activeOpportunity.category || 'Opportunity'}
            </span>
            <h1>{activeOpportunity.title}</h1>
            <p>{activeOpportunity.description}</p>
            <div className="article-meta">
              <span>
                📅 Deadline:{' '}
                <b>{activeOpportunity.deadline || 'See details'}</b>
              </span>
              <span>🌍 EDUKEN OPPORTUNITY HUB</span>
            </div>
          </div>
          <div className="article-layout">
            <article className="article-body">
              <RichContent
                text={[
                  activeOpportunity.content || activeOpportunity.description || '',
                  activeOpportunity.eligibility ? '## Eligibility\n' + activeOpportunity.eligibility : '',
                  activeOpportunity.benefits ? '## Benefits\n' + activeOpportunity.benefits : '',
                  activeOpportunity.howToApply ? '## How to Apply\n' + activeOpportunity.howToApply : '',
                ].filter(Boolean).join('\n\n')}
                title={activeOpportunity.title}
                className="rich-content article-rich-content"
              />
              <div className="article-note">
                ⚠️ Always confirm requirements, deadlines and application
                instructions with the official opportunity provider before
                submitting personal information or payment.
              </div>
            </article>
            <aside className="article-side">
              <div className="article-apply">
                <span className="kicker">{opportunityStatus(activeOpportunity) === 'Closed' ? 'CLOSED OPPORTUNITY' : 'READY TO APPLY?'}</span>
                <h3>{activeOpportunity.title}</h3>
                <div className="article-deadline">
                  Deadline
                  <br />
                  <strong>
                    {activeOpportunity.deadline || 'Check details'}
                  </strong>
                </div>
                {(activeOpportunity.link || activeOpportunity.sourceUrl) ? (
                  <a className="primary" href={activeOpportunity.link || activeOpportunity.sourceUrl} target="_blank" rel="noopener noreferrer">
                    {opportunityStatus(activeOpportunity) === 'Closed' ? 'VIEW ORIGINAL NOTICE' : activeOpportunity.link?.startsWith('mailto:') ? 'SEND EMAIL' : activeOpportunity.link ? 'CLICK HERE TO APPLY' : 'VISIT OFFICIAL WEBSITE'} <ArrowRight size={16} />
                  </a>
                ) : null}
                <button
                  className="secondary"
                  onClick={() => {
                    const slug =
                      activeOpportunity.slug ||
                      makeSlug(activeOpportunity.title || activeOpportunity.id);
                    const link = shortArticleUrl(slug);
                    const message = [
                      '🎓 EDUKEN CONSULT',
                      '',
                      activeOpportunity.title || 'Educational opportunity',
                      activeOpportunity.description || '',
                      '',
                      'Read the full details here:',
                      link,
                      '',
                      'Stay informed. Stay ahead with EDUKEN CONSULT.',
                    ]
                      .filter(Boolean)
                      .join('\n');
                    window.open(
                      'https://wa.me/?text=' + encodeURIComponent(message),
                      '_blank',
                      'noopener,noreferrer'
                    );
                  }}
                >
                  <Share2 size={16} /> Share on WhatsApp
                </button>
                <button
                  className="secondary"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        articleUrl(
                          activeOpportunity.slug ||
                            makeSlug(
                              activeOpportunity.title || activeOpportunity.id
                            )
                        )
                      );
                      setShareCopied(true);
                      window.setTimeout(() => setShareCopied(false), 2500);
                    } catch {
                      showToast(
                        'Copy failed. You can copy the page address from your browser.'
                      );
                    }
                  }}
                >
                  {shareCopied ? 'Link Copied ✓' : 'Copy Article Link'}
                </button>
                {activeOpportunity.sourceUrl && (
                  <a
                    className="article-source rich-content__cta"
                    href={activeOpportunity.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    VIEW OFFICIAL SOURCE ↗
                  </a>
                )}
              </div>
            </aside>
          </div>
        </main>
        {loginOpen && (
        <div className="login-backdrop" role="presentation" onClick={event => { if (event.target === event.currentTarget) setLoginOpen(false); }}>
          <section className="login-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-login-title">
            <button className="login-close" type="button" aria-label="Close sign-in" onClick={() => setLoginOpen(false)}>×</button>
            <span className="kicker">SECURE ADMIN ACCESS</span>
            <h2 id="admin-login-title">Admin sign in</h2>
            <p>Continue with one of the authorized Google accounts for EDUKEN CONSULT administration.</p>
            <button className="primary login-submit" type="button" onClick={() => void signIn()}><ArrowRight size={17} /> Continue with Google</button>
          </section>
        </div>
      )}
      <footer>
          <div className="footer-main">
            <div>
              <a className="brand" href="#home">
                <img
                  className="brand-logo"
                  src="./icons/icon.svg"
                  alt="EDUKEN CONSULT"
                />
                <span>
                  EDUKEN <b>CONSULT</b>
                </span>
              </a>
              <p>
                Your Trusted Plug for Educational Updates, Admissions &
                Opportunities.
              </p>
            </div>
            <div>
              <b>Explore</b>
              <a href="/#opportunities">Opportunities</a>
              <a href="/newsroom">Newsroom</a>
            </div>
            <div>
              <b>Connect</b>
              <a href={channel} target="_blank" rel="noreferrer">
                WhatsApp Channel
              </a>
              <a href={WA} target="_blank" rel="noreferrer">
                08129811733
              </a>
            </div>
          </div>
          <div className="footer-bottom">
            <span>© 2026 EDUKEN CONSULT. All rights reserved.</span>
          </div>
        </footer>
        <a className="wa-float" href={WA} target="_blank" rel="noreferrer">
          <MessageCircle size={22} />
        </a>
      </div>
    );
  }

  if (paymentPage) {
    return (
      <div className="site make-payments-page">
        {sharedPublicNavigation}
        <main className="make-payments-main">
          <section className="make-payments-card" aria-labelledby="make-payments-title">
            <span className="kicker">SECURE CHECKOUT</span>
            <h1 id="make-payments-title">Make Payments</h1>
            {!checkoutSession ? (
              <>
                <p>There is no active service checkout session in this browser. Open the service request again or contact EDUKEN CONSULT if you already submitted a request.</p>
                {paymentMessage ? <p className="make-payments-message" role="status" aria-live="polite">{paymentMessage}</p> : null}
                <a className="primary make-payments-link" href="/">Back to EDUKEN CONSULT</a>
              </>
            ) : (
              <>
                <p>Review your service details before continuing to secure checkout. Never send your card PIN or banking password in a chat.</p>
                <dl className="make-payments-summary">
                  <div><dt>Service</dt><dd>{checkoutSession.serviceName}</dd></div>
                  <div><dt>Request reference</dt><dd>{checkoutSession.referenceNumber || 'Saved'}</dd></div>
                  {Number(checkoutSession.quantity || 1) > 1 ? <div><dt>Quantity</dt><dd>{Number(checkoutSession.quantity)}</dd></div> : null}
                  <div><dt>Amount due</dt><dd>₦{Number(checkoutSession.amount).toLocaleString('en-NG')}</dd></div>
                  <div><dt>Payment status</dt><dd>{checkoutSession.paymentStatus || 'Not paid'}</dd></div>
                </dl>
                {checkoutSession.paymentStatus !== 'Paid' ? (
                  <form className="service-request-form" onSubmit={submitGuestPayment}>
                    <label className="service-request-field" htmlFor="make-payments-email">
                      <span>Receipt email <b aria-hidden="true">*</b></span>
                      <input id="make-payments-email" type="email" autoComplete="email" required maxLength={200} value={paymentEmail} onChange={event => setPaymentEmail(event.target.value)} placeholder="Enter the email for your receipt" />
                    </label>
                    {usesIsolatedTestBackend ? (
                      <div className="service-request-field">
                        <span id="make-payments-provider-label">Choose an available test payment method</span>
                        <div className="payment-provider-picker" role="group" aria-labelledby="make-payments-provider-label">
                          <div className="payment-provider-option payment-provider-unavailable" aria-disabled="true">
                            <strong>Paystack — NOT AVAILABLE IN TEST PREVIEW</strong>
                            <small>Paystack is preserved for production; this isolated checkout uses Flutterwave test mode.</small>
                          </div>
                          <button type="button" className={`payment-provider-option ${paymentProvider === 'flutterwave' ? 'is-selected' : ''}`} aria-pressed={paymentProvider === 'flutterwave'} onClick={() => setPaymentProvider('flutterwave')} disabled={paymentSubmitting}>
                            <strong>Flutterwave Test</strong>
                            <small>Sandbox only — no real payment</small>
                          </button>
                        </div>
                        <p className="payment-provider-warning" role="status"><strong>TEST CHECKOUT ONLY</strong><span>This isolated preview cannot accept real payments or fulfil services.</span></p>
                      </div>
                    ) : (
                      <div className="service-request-field">
                        <span id="make-payments-provider-label">Choose a payment method</span>
                        <div className="payment-provider-picker" role="group" aria-labelledby="make-payments-provider-label">
                          <div className="payment-provider-option payment-provider-unavailable" aria-disabled="true">
                            <strong>Paystack — TEMPORARILY UNAVAILABLE</strong>
                            <small>Paystack is awaiting account approval. Please do not attempt payment through Paystack until EDUKEN announces that it is available.</small>
                          </div>
                          <button type="button" className={`payment-provider-option ${paymentProvider === 'flutterwave' ? 'is-selected' : ''}`} aria-pressed={paymentProvider === 'flutterwave'} onClick={() => setPaymentProvider('flutterwave')} disabled={paymentSubmitting}>
                            <strong>Flutterwave</strong>
                            <small>Available checkout</small>
                          </button>
                        </div>
                        <p className="payment-provider-warning" role="status"><strong>PAYSTACK TEMPORARILY UNAVAILABLE</strong><span>Use Flutterwave instead. Never retry or send money through Paystack while this notice is displayed.</span></p>
                      </div>
                    )}
                    <p className="make-payments-security">You’ll complete payment on the selected provider’s secure checkout page. The amount is checked against EDUKEN’s published service price on the server.</p>
                    <p className="make-payments-security">Email tip: If your receipt or payment notification does not appear in your Inbox, check your Spam or Junk folder. Email delivery does not determine payment status; EDUKEN confirms payment from verified payment records.</p>
                    {paymentMessage ? <p className="make-payments-message" role="status" aria-live="polite">{paymentMessage}</p> : null}
                    {auth.isGoogleSignedIn() ? <button type="button" className="secondary" disabled={paymentSubmitting} onClick={() => void submitWalletServicePayment()}>{paymentSubmitting ? 'Checking payment…' : 'Pay with EDUKEN Wallet'}</button> : null}
                    <button type="submit" className="primary" disabled={paymentSubmitting}>{paymentSubmitting ? 'Preparing checkout…' : 'Continue to ' + (paymentProvider === 'flutterwave' ? 'Flutterwave' : 'Paystack')}</button>
                  </form>
                ) : <p className="make-payments-success" role="status">{paymentMessage || 'Payment confirmed. Thank you.'}</p>}
                <button type="button" className="secondary make-payments-back" onClick={() => { window.history.pushState({}, document.title, '/'); setPaymentPage(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Back to EDUKEN CONSULT</button>
              </>
            )}
          </section>
        </main>
      </div>
    );
  }

  // Keep the admin route visually separate from the public customer website.
  // Surface OAuth and authorization failures here so the owner can act on them.
  if (window.location.pathname.replace(/\/+$/, '') === '/admin' && !adminView) {
    return (
      <main className="admin-login-page">
        {toast && (
          <div className="toast" role="alert" aria-live="assertive">
            <CheckCircle2 size={18} />
            <span>{toast}</span>
            <button type="button" aria-label="Dismiss notification" onClick={() => setToast('')}><X size={16} /></button>
          </div>
        )}
        <div className="login-backdrop">
          <section className="login-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-login-title">
            <span className="kicker">PRIVATE ADMIN ACCESS</span>
            <h2 id="admin-login-title">Admin sign in</h2>
            <p>This private sign-in page is for authorized EDUKEN CONSULT administrators only.</p>
            <button className="primary login-submit" type="button" onClick={() => void signIn()}><ArrowRight size={17} /> Continue with Google</button>
          </section>
        </div>
      </main>
    );
  }

  if (window.location.pathname.replace(/\/+$/, '') === '/my-eduken') {
    return (
      <div className="site my-eduken-page">
        {sharedPublicNavigation}
        <nav className="mobile-bottom-nav" aria-label="Quick student navigation">
          <a href="/" aria-label="Home"><Home size={20} /><span>Home</span></a>
          <a href="/cbt" aria-label="CBT Practice"><Monitor size={20} /><span>CBT</span></a>
          <a href="/my-eduken" className="is-active" aria-label="My EDUKEN" aria-current="page"><UserRound size={20} /><span>My EDUKEN</span></a>
          <a href="/services" aria-label="JAMB Services"><GraduationCap size={20} /><span>Services</span></a>
          <a href="/newsroom" aria-label="Updates"><Newspaper size={20} /><span>Updates</span></a>
        </nav>
        <Suspense fallback={<SectionLoading />}>
          <PlatformHub
            opportunities={content.opportunities}
            admissions={content.admissions}
            customerSignInRequest={customerSignInRequest}
          />
        </Suspense>
        <footer>
          <div className="footer-bottom"><span>© 2026 EDUKEN CONSULT. All rights reserved.</span><a href="/">Back to homepage</a></div>
        </footer>
      </div>
    );
  }

  if (window.location.pathname.replace(/\/+$/, '') === '/opportunities') {
    return (
      <div className="site opportunities-route">
        {sharedPublicNavigation}
        <Suspense fallback={<SectionLoading />}><OpportunitiesPage opportunities={content.opportunities} loading={loading} /></Suspense>
        <footer><div className="footer-bottom"><span>© 2026 EDUKEN CONSULT. All rights reserved.</span><a href="/">Back to homepage</a></div></footer>
      </div>
    );
  }

  if (window.location.pathname.replace(/\/+$/, '') === '/newsroom') {
    return (
      <div className="site newsroom-route">
        {sharedPublicNavigation}
        <Suspense fallback={<SectionLoading />}><NewsroomPage updates={content.updates} loading={loading} /></Suspense>
        <footer><div className="footer-bottom"><span>© 2026 EDUKEN CONSULT. All rights reserved.</span><a href="/">Back to homepage</a></div></footer>
      </div>
    );
  }

  if (window.location.pathname.replace(/\/+$/, '') === '/faqs') {
    return (
      <Suspense fallback={<SectionLoading />}>
        <FaqsPage faqs={content.faqs} loading={loading} />
      </Suspense>
    );
  }

  if (window.location.pathname.replace(/\/+$/, '') === '/admissions') {
    return (
      <div className="site admissions-route">
        {sharedPublicNavigation}
        <Suspense fallback={<SectionLoading />}>
          <AdmissionsPage admissions={content.admissions} loading={loading} />
        </Suspense>
        <footer><div className="footer-bottom"><span>© 2026 EDUKEN CONSULT. All rights reserved.</span><a href="/">Back to homepage</a></div></footer>
      </div>
    );
  }

  if (isContentCategoryPage) {
    return (
      <div className="site category-route">
        {sharedPublicNavigation}
        <ContentCategoryPage category={categoryPageSlug} opportunities={content.opportunities} admissions={content.admissions} updates={content.updates} loading={loading} />
      </div>
    );
  }

  if (/^\/verify\/certificate\/[A-Za-z0-9-]+\/?$/.test(window.location.pathname)) {
    return <Suspense fallback={<SectionLoading />}><CertificateVerificationPage /></Suspense>;
  }

  const cbtSubjectPath = window.location.pathname.endsWith('/') ? window.location.pathname.slice(0, -1) : window.location.pathname;
  if (cbtSubjectPath.startsWith('/cbt/')) {
    const slug = cbtSubjectPath.slice('/cbt/'.length);
    if (getCbtSubjectPage(slug)) {
      return (
        <div className="site cbt-subject-route">
          {sharedPublicNavigation}
          <CbtSubjectPage slug={slug} />
          <footer><div className="footer-bottom"><span>© 2026 EDUKEN CONSULT. All rights reserved.</span><a href="/cbt">Back to CBT practice</a></div></footer>
        </div>
      );
    }
  }

  if (window.location.pathname.replace(/\/+$/, '') === '/guides-resources') {
    return (
      <div className="site guides-resources-route">
        {sharedPublicNavigation}
        <Suspense fallback={<SectionLoading />}><GuidesResourcesPage /></Suspense>
        <footer><div className="footer-bottom"><span>© 2026 EDUKEN CONSULT. All rights reserved.</span><a href="/">Back to homepage</a></div></footer>
      </div>
    );
  }

  if (window.location.pathname.replace(/\/+$/, '') === '/my-library') return <AcademyLibrary />;
  if (window.location.pathname.replace(/\/+$/, '') === '/ebooks') return <EbookStore />;

  if (window.location.pathname.replace(/\/+$/, '') === '/cbt') {
    return (
      <div className="site cbt-route">
        <CbtPage />
      </div>
    );
  }

  if (window.location.pathname.replace(/\/+$/, '') === '/aggregate-calculator') {
    return (
      <div className="site aggregate-route">
        {sharedPublicNavigation}
        <Suspense fallback={<SectionLoading />}><AggregateCalculator /></Suspense>
      </div>
    );
  }

  return (
    <div className="site">
      {toast && (
        <div className="toast">
          <CheckCircle2 size={18} />
          {toast}
        </div>
      )}
      {usesIsolatedTestBackend && (
        <div role="status" style={{ background: '#fff3cd', color: '#664d03', border: '1px solid #ffecb5', padding: '12px 18px', textAlign: 'center', fontWeight: 700 }}>
          TEST PREVIEW ONLY — isolated data · external service and wallet checkouts are disabled · no real payments or fulfilment
        </div>
      )}
      {sharedPublicNavigation}

      {installOpen && !installed && (
        <div
          className="install-sheet"
          role="dialog"
          aria-label="Install EDUKEN CONSULT"
        >
          <span className="install-badge">E</span>
          <h3>Install EDUKEN CONSULT</h3>
          <p>
            Keep EDUKEN one tap away for faster access to admissions updates,
            scholarships, jobs and opportunities.
          </p>
          <ol>
            <li>
              On Chrome or Edge, tap the browser menu and choose{' '}
              <b>Install app</b> if shown.
            </li>
            <li>
              On iPhone or iPad, use <b>Share → Add to Home Screen</b>.
            </li>
          </ol>
          <div className="install-sheet-actions">
            <button className="secondary" onClick={() => setInstallOpen(false)}>
              Not now
            </button>
            <button className="primary" onClick={() => setInstallOpen(false)}>
              Got it
            </button>
          </div>
        </div>
      )}
      <main>
        {isServicesPage ? (
          <div className="services-page">
            <section className="services-page-hero">
              <span className="kicker">EDUKEN CONSULT · STUDENT SUPPORT</span>
              <h1>Educational support, made easier.</h1>
              <p>Explore the services currently listed by EDUKEN CONSULT. Review the details and requirements, then send a request through the existing secure service-request process.</p>
              <div className="services-page-actions">
                <a className="primary" href="#available-services">Explore services <ArrowRight size={17} /></a>
                <a className="secondary" href="/#contact">Ask for guidance</a>
              </div>
            </section>
            <section className="services-request-steps" aria-labelledby="services-request-steps-title">
              <h2 id="services-request-steps-title">How service requests work</h2>
              <div className="services-request-steps__grid">
                <article><span>01</span><h3>Choose a service</h3><p>Review the description, availability and any listed requirements.</p></article>
                <article><span>02</span><h3>Send your request</h3><p>Sign in with your Google account and complete the service request form.</p></article>
                <article><span>03</span><h3>Follow the response</h3><p>EDUKEN reviews your request. Secure checkout is shown only when an approved service price applies; unpriced enquiries are confirmed by the team.</p></article>
              </div>
            </section>
            <section className="services-page-section" id="available-services">
              <div className="section-head">
                <div><span className="kicker">AVAILABLE SERVICE CATEGORIES</span><h2>JAMB and examination services</h2></div>
                <p>Only services configured in the EDUKEN service catalogue appear here. Availability and prices are shown as currently recorded.</p>
              </div>
              <div className="services-page-grid">
                {content.services.filter(isPublicJambCatalogueService).map((service) => {
                  const price = Number(service.price);
                  const hasPrice = service.price !== null && service.price !== undefined && String(service.price).trim() !== '' && Number.isFinite(price) && price > 0;
                  const available = service.is_available !== false;
                  const requirements = jambServicePublicRequirements(service);
                  return (
                    <article className="services-page-card" id={`service-${service.name}`} key={service.id}>
                      <span className="services-page-card__category">{service.category || 'JAMB Services'}</span>
                      <h3>{service.name}</h3>
                      <p>{service.description || 'Contact EDUKEN to confirm the details of this service.'}</p>
                      <p className="services-page-requirements"><strong>Who can request:</strong> Candidates who need this service and meet any requirements listed below.</p>
                      {requirements ? <p className="services-page-requirements"><strong>Before you request:</strong> {requirements}</p> : <p className="services-page-requirements">No additional requirements are listed. EDUKEN will confirm any information needed after your enquiry.</p>}
                      <div className="services-page-card__meta">
                        <strong>{hasPrice ? '₦' + price.toLocaleString('en-NG') : 'Price not set'}</strong>
                        <span>{available ? 'Available' : 'Currently unavailable'}</span>
                      </div>
                      <button type="button" className="primary" disabled={!available} onClick={() => { if (!auth.isGoogleSignedIn()) { setServicesCustomerSignInMessage(''); setServicesCustomerSignInOpen(true); return; } setSelectedService(service); setServiceForm({}); }}>
                        {serviceActionLabel(service, available, hasPrice)} <ArrowRight size={15} />
                      </button>
                    </article>
                  );
                })}
              </div>
              {!loading && !contentLoadFailed && !content.services.some(isPublicJambCatalogueService) ? <p className="services-page-empty">No JAMB catalogue services are currently published. Please check back later or contact EDUKEN for guidance.</p> : null}
            </section>
            <section className="services-page-section">
              <div className="section-head">
                <div><span className="kicker">EDUCATIONAL GUIDANCE</span><h2>Other educational support</h2></div>
                <p>These services use the existing EDUKEN request form. Where a price is not listed, it will be confirmed by the team.</p>
              </div>
              <div className="services-page-grid">
                {content.services.filter(s => !s.is_catalog_item && !isJambCatalogueService(s)).map((service) => (
                  <article className="services-page-card" key={service.id || service.name}>
                    <span className="services-page-card__category">{service.category || 'EDUKEN Support'}</span>
                    <h3>{service.name}</h3>
                    <p>{service.description || 'Submit an enquiry to learn more about this service.'}</p>
                    <p className="services-page-requirements"><strong>Who can request:</strong> Students who need this type of support. Any service-specific conditions will be confirmed by EDUKEN.</p>
                    {service.requirements ? <p className="services-page-requirements"><strong>What you may need:</strong> {service.requirements}</p> : <p className="services-page-requirements">No additional requirements are listed. EDUKEN will confirm what is needed after your enquiry.</p>}
                    <div className="services-page-card__meta"><strong>{service.price !== null && service.price !== undefined && service.price !== '' && Number.isFinite(Number(service.price)) ? '₦' + Number(service.price).toLocaleString('en-NG') : 'Price confirmed after enquiry'}</strong></div>
                    <button type="button" className="primary" onClick={() => { if (!auth.isGoogleSignedIn()) { setServicesCustomerSignInMessage(''); setServicesCustomerSignInOpen(true); return; } setSelectedService(service); }}>
                      Request this service <ArrowRight size={15} />
                    </button>
                  </article>
                ))}
              </div>
              {!loading && !contentLoadFailed && !content.services.some(s => !s.is_catalog_item && !isJambCatalogueService(s)) ? <p className="services-page-empty">No additional services are currently published. Please contact EDUKEN if you need guidance.</p> : null}
            </section>
            <section className="services-page-help">
              <div><span className="kicker">NOT SURE WHERE TO START?</span><h2>Let's help you find the right next step.</h2><p>Send EDUKEN a consultation request if you need help choosing the right service or understanding the process.</p></div>
              <a className="primary" href="/#contact">Request a consultation <ArrowRight size={17} /></a>
            </section>
            <p className="services-page-safety">Service requests are not payments. Do not send your passwords, OTPs, bank-card details or sensitive identity documents through a service form.</p>
            {servicesCustomerSignInOpen && (
              <div role="presentation" onClick={event => { if (event.target === event.currentTarget) setServicesCustomerSignInOpen(false); }} style={{ position: 'fixed', inset: 0, zIndex: 1200, background: 'rgba(7, 20, 38, .72)', display: 'grid', placeItems: 'center', padding: 16 }}>
                <section className="login-dialog" role="dialog" aria-modal="true" aria-labelledby="services-customer-signin-title" style={{ width: '100%', maxWidth: 440 }}>
                  <button className="login-close" type="button" aria-label="Close customer sign-in" onClick={() => setServicesCustomerSignInOpen(false)}>×</button>
                  <span className="kicker">YOUR EDUKEN ACCOUNT</span>
                  <h2 id="services-customer-signin-title">Sign in to EDUKEN</h2>
                  <p>Use the same Google account across EDUKEN CONSULT and CBT. Your student username and learning progress stay connected to this account.</p>
                  <button className="customer-google-signin" type="button" onClick={async () => {
                    setServicesCustomerSignInMessage('');
                    try {
                      await auth.signIn({ scope: 'openid email profile offline_access' });
                      setServicesCustomerSignInOpen(false);
                    } catch (error) {
                      setServicesCustomerSignInMessage(error instanceof Error ? error.message : 'Google sign-in could not be started. Please try again.');
                    }
                  }}>
                    <span className="customer-google-mark" aria-hidden="true">G</span>
                    Continue with Google
                  </button>
                  {servicesCustomerSignInMessage ? <p className="make-payments-message" role="alert">{servicesCustomerSignInMessage}</p> : null}
                </section>
              </div>
            )}
          </div>
        ) : (
        <>
        <section id="home" className="hero">
          <div className="hero-copy">
            <div className="eyebrow">
              <span className="eyebrow-text">TRUSTED UPDATES • STUDENT-FOCUSED • OFFICIAL SOURCES WHERE AVAILABLE</span>
            </div>
            <h1>
              Welcome to
              <br />
              <em>EDUKEN CONSULT.</em>
            </h1>
            <p>
              Your trusted destination for educational updates, opportunities,
              preparation and student support.
            </p>
            <div className="hero-actions">
              <a className="primary" href="#opportunities">
                Explore Opportunities <ArrowRight size={18} />
              </a>
              <a href="/cbt" className="secondary cbt-hero-cta"><Monitor size={18} /> Try EDUKEN CBT</a>
              <a className="secondary aggregate-hero-cta" href="/aggregate-calculator">
                <Calculator size={18} /> Calculate Aggregate
              </a>
              <a
                className="secondary"
                href={WA}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle size={18} /> Talk to a Consultant
              </a>
            </div>
            <div className="hero-proof">
              <span>
                <ShieldCheck size={17} /> Information-first
              </span>
              <span>
                <Users size={17} /> Built for students
              </span>
            </div>
          </div>
          <div className="hero-art" aria-hidden="true">
            <svg viewBox="0 0 240 220" role="presentation" focusable="false">
              <circle cx="126" cy="111" r="91" fill="#b9dfc5" opacity=".18" />
              <circle cx="178" cy="55" r="25" fill="#d9efdf" opacity=".2" />
              <path d="M23 174c17-20 18-39 12-57 22 9 33 27 28 48-4 15-18 24-40 9Z" fill="#8fc99e"/>
              <path d="M37 177c7-20 9-36 0-55" fill="none" stroke="#e5f3e8" strokeWidth="3" strokeLinecap="round"/>
              <path d="M205 164c-5-21 1-39 18-52 4 23-1 42-18 52Z" fill="#8fc99e"/>
              <path d="M207 164c2-17 7-31 16-44" fill="none" stroke="#e5f3e8" strokeWidth="3" strokeLinecap="round"/>
              <g transform="translate(57 112)">
                <path d="M0 8 55 0l49 8v64l-49-8L0 72Z" fill="#fff"/>
                <path d="M55 0v64M0 8l55 10 49-10" fill="none" stroke="#17613f" strokeWidth="4" strokeLinejoin="round"/>
                <path d="M9 19 47 26M9 31l34 6M64 26l29-6M64 38l29-6" stroke="#9acbaa" strokeWidth="3" strokeLinecap="round"/>
                <path d="M-4 74 55 84l53-10" fill="none" stroke="#d8eddd" strokeWidth="5" strokeLinecap="round"/>
              </g>
              <g transform="translate(89 38)">
                <path d="M0 14 47 0l47 14-47 15Z" fill="#f6c928"/>
                <path d="M17 20v25c18 13 42 13 60 0V20L47 30Z" fill="#fff"/>
                <path d="M94 14v28" stroke="#f6c928" strokeWidth="5" strokeLinecap="round"/>
                <circle cx="94" cy="47" r="6" fill="#f6c928"/>
                <path d="M47 0v29" stroke="#d7a900" strokeWidth="2"/>
              </g>
              <g transform="translate(126 143)">
                <rect x="0" y="0" width="66" height="43" rx="6" fill="#dceef2" stroke="#fff" strokeWidth="3"/>
                <rect x="6" y="6" width="54" height="29" rx="3" fill="#17613f"/>
                <path d="M-7 46h80l-8 8H1Z" fill="#f6c928"/>
                <path d="m22 20 7 7 14-15" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
              </g>
              <g transform="translate(25 48)">
                <rect width="39" height="49" rx="5" fill="#f6c928" transform="rotate(-9 19 24)"/>
                <path d="M9 15h21M8 23h20M7 31h13" stroke="#17613f" strokeWidth="3" strokeLinecap="round"/>
                <path d="m27 2 8 4-7 5" fill="none" stroke="#fff" strokeWidth="2"/>
              </g>
              <path d="m194 92 6 7 12-16" fill="none" stroke="#f6c928" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <div className="hero-visual">
            <div className="orb orb-one" />
            <div className="orb orb-two" />
            <div className="visual-card main-card">
              <div className="card-top">
                <span className="mini-logo">🌍</span>
                <span>EDUKEN OPPORTUNITY HUB</span>
                <span className="live-dot" />
              </div>
              <div className="visual-title">
                Find your next
                <br />
                <strong>opportunity.</strong>
              </div>
              <div className="visual-grid">
                <span>🎓 Admissions</span>
                <span>🌍 Scholarships</span>
                <span>💼 Jobs</span>
                <span>💻 Remote</span>
              </div>
              <div className="progress">
                <span />
              </div>
              <small>Education + Knowledge + Opportunity</small>
            </div>
            <div className="floating-card float-one">
              <CheckCircle2 size={19} />
              <div>
                <b>Verified</b>
                <small>Updates</small>
              </div>
            </div>
            <div className="floating-card float-two">
              <Sparkles size={18} />
              <div>
                <b>Opportunities</b>
                <small>Worth exploring</small>
              </div>
            </div>
          </div>
        </section>

        <section className="section discovery-section" id="discover">
          <div className="section-head">
            <div>
              <span className="kicker">EXPLORE EDUKEN</span>
              <h2>What can we help you with?</h2>
            </div>
            <p>Find the right place to start. Your educational updates, opportunities and student support are all within reach.</p>
          </div>
          <div className="discovery-grid">
            {[
              { title: 'CBT Practice', description: 'Prepare with EDUKEN practice and mock examinations.', href: '/cbt', icon: Monitor, tone: 'green' },
              { title: 'Aggregate Score Calculator', description: 'Estimate your admission aggregate using the available school scoring models.', href: '/aggregate-calculator', icon: Calculator, tone: 'mint' },
              { title: 'JAMB Services', description: 'Explore available examination-related assistance.', href: '#jamb-services', icon: GraduationCap, tone: 'mint' },
              { title: 'Admission Guidance', description: 'Find admission information and school updates.', href: '/admissions', icon: BookOpen, tone: 'green' },
              { title: 'Scholarships & Grants', description: 'Discover funding and educational opportunities.', href: '/scholarships', icon: Sparkles, tone: 'mint' },
              { title: 'Educational News', description: 'Read important education and examination updates.', href: '/education-news', icon: Newspaper, tone: 'green' },
              { title: 'School Updates', description: 'Keep up with institutions and admission notices.', href: '/school-updates', icon: GraduationCap, tone: 'mint' },
              { title: 'Internships & Jobs', description: 'Explore work experience and career opportunities.', href: '/jobs-internships', icon: BriefcaseBusiness, tone: 'green' },
              { title: 'Educational Consultation', description: 'Get guidance when you need personal support.', href: '#contact', icon: MessageCircle, tone: 'mint' },
              { title: 'Student Assistant', description: 'Get step-by-step help using EDUKEN CONSULT.', href: '#student-guide', icon: Sparkles, tone: 'green' },
              { title: 'Skills & Training', description: 'Find learning programmes and skills opportunities.', href: '/opportunities', icon: Laptop, tone: 'green' },
              { title: 'More Services', description: 'Explore other approved EDUKEN services.', href: '/services', icon: Plus, tone: 'mint' },
            ].map(card => {
              const Icon = card.icon;
              return (
                <a
                  className={card.title === 'More Services' ? 'discovery-card discovery-card--wide' : 'discovery-card'}
                  href={card.href}
                  key={card.title}
                  onClick={() => { if (card.title === 'Student Assistant') window.dispatchEvent(new CustomEvent('eduken-open-student-guide')); if ('filter' in card && card.filter) setOppFilter(card.filter); if ('updateFilter' in card && card.updateFilter) setUpdateFilter(card.updateFilter); }}
                >
                  <span className={'discovery-card__icon discovery-card__icon--' + card.tone}><Icon size={21} strokeWidth={2} /></span>
                  <span className="discovery-card__copy">
                    <strong>{card.title}</strong>
                    <small>{card.description}</small>
                  </span>
                  <ArrowRight className="discovery-card__arrow" size={17} />
                </a>
              );
            })}
          </div>
        </section>



        {featuredOpps.length > 0 && (
          <section className="section spotlight-section" id="featured">
            <div className="section-head">
              <div>
                <span className="kicker">⭐ FEATURED OPPORTUNITIES</span>
                <h2>Worth a closer look.</h2>
              </div>
              <p>
                Curated from opportunities actually published in the EDUKEN
                database.
              </p>
            </div>
            <div className="spotlight-grid">
              {featuredOpps.map(o => (
                <article className="spotlight-card" key={o.id}>
                  <div className="spotlight-top">
                    <span className="tag">{o.category || 'Opportunity'}</span>
                    <span className={'opportunity-status opportunity-status--' + opportunityStatus(o).toLowerCase().replace(/\s+/g, '-')}>{opportunityStatus(o)}</span>
                    {o.verified ? (
                      <span className="verified-pill"><ShieldCheck size={18} strokeWidth={3} aria-hidden="true" /><span>Verified by EDUKEN</span></span>
                    ) : o.sourceUrl ? (
                      <span className="source-pill">Source available</span>
                    ) : null}
                  </div>
                  <h3>{o.title}</h3>
                  <p>
                    {o.description ||
                      'Open the opportunity for eligibility, benefits and application instructions.'}
                  </p>
                  <div className="spotlight-meta">
                    <span>Deadline: {o.deadline || 'See details'}</span>
                    <button onClick={() => openOpportunity(o)}>
                      View details <ArrowRight size={14} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {closingSoon.length > 0 && (
          <section className="section closing-section">
            <div className="section-head">
              <div>
                <span className="kicker">⏳ CLOSING SOON</span>
                <h2>Deadlines worth watching.</h2>
              </div>
              <p>
                Upcoming opportunities with a published deadline in the next 14
                days.
              </p>
            </div>
            <div className="spotlight-grid">
              {closingSoon.map(o => (
                <article className="spotlight-card closing-card" key={o.id}>
                  <div className="spotlight-top">
                    <span className="tag">{o.category || 'Opportunity'}</span>
                    <span className="deadline-pill">⏳ {o.deadline}</span>
                  </div>
                  <h3>{o.title}</h3>
                  <p>
                    {o.description ||
                      'Review the official requirements before applying.'}
                  </p>
                  <div className="spotlight-meta">
                    <span className={o.verified ? 'verified-pill spotlight-verified' : 'spotlight-source-note'}>
                      {o.verified
                        ? '✓ Verified by EDUKEN'
                        : o.sourceUrl
                          ? 'Source available'
                          : 'Verify with provider'}
                    </span>
                    <button className="spotlight-apply-button" onClick={() => openOpportunity(o)}>
                      Review &amp; Apply <ArrowRight size={15} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {visibleUpdates.length > 0 && (
          <section className="section newsroom-preview">
            <div className="section-head">
              <div>
                <span className="kicker">📰 LATEST UPDATES</span>
                <h2>What changed recently.</h2>
              </div>
              <p>
                Admission, scholarship, examination and education updates
                published by EDUKEN.
              </p>
            </div>
            <div className="newsroom-grid">
              {visibleUpdates.slice(0, 3).map(x => (
                <article className="newsroom-card" key={x.id}>
                  <div className="newsroom-top">
                    <span className="tag">{x.category || 'Update'}</span>
                    {x.verified ? (
                      <span className="verified-pill"><ShieldCheck size={18} strokeWidth={3} aria-hidden="true" /><span>Verified by EDUKEN</span></span>
                    ) : null}
                  </div>
                  <small>{formatPublicDate(x.date) || 'EDUKEN Update'}</small>
                  <h3>{x.title}</h3>
                  <RichContent text={x.body || 'Open the update for the full information.'} title={x.title} className="rich-content update-rich-content" />
                  {x.sourceUrl ? (
                    <a className="rich-content__cta" href={x.sourceUrl} target="_blank" rel="noopener noreferrer">
                      Official Source <ArrowRight size={14} />
                    </a>
                  ) : (
                    <a className="rich-content__cta" href="#updates">
                      EXPLORE EDUKEN UPDATES <ArrowRight size={14} />
                    </a>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}

        <section className="section journey-section">
          <div className="section-head">
            <div>
              <span className="kicker">HOW EDUKEN WORKS</span>
              <h2>Discover. Verify. Save. Apply. Track.</h2>
            </div>
            <p>
              A simple student journey built around useful information rather
              than endless features.
            </p>
          </div>
          <div className="journey-grid">
            <div>
              <b>01</b>
              <h3>Discover</h3>
              <p>
                Find admissions, scholarships, jobs, internships and other
                opportunities.
              </p>
            </div>
            <div>
              <b>02</b>
              <h3>Verify</h3>
              <p>
                Check requirements, deadlines and official sources before
                acting.
              </p>
            </div>
            <div>
              <b>03</b>
              <h3>Save</h3>
              <p>
                Keep opportunities you want to revisit in your student
                workspace.
              </p>
            </div>
            <div>
              <b>04</b>
              <h3>Apply</h3>
              <p>
                Follow the correct application instructions from the provider.
              </p>
            </div>
            <div>
              <b>05</b>
              <h3>Track</h3>
              <p>
                Keep your applications and deadlines organized in one place.
              </p>
            </div>
          </div>
        </section>

        <section className="section dark-section" id="opportunities">
          <div className="section-head light">
            <div>
              <span className="kicker">🌍 EDUKEN OPPORTUNITY HUB</span>
              <h2>Discover what could change your next chapter.</h2>
            </div>
            <p>
              Curated categories for scholarships, jobs, internships, grants,
              fellowships, competitions, mentorship, study abroad and remote
              work.
            </p>
          </div>
          <div className="toolbar">
            <div className="search">
              <Search size={18} />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search opportunities, schools, courses, updates..."
                aria-label="Search all EDUKEN content"
              />
              {search && (
                <button type="button" className="search-clear" onClick={() => setSearch('')} aria-label="Clear search">
                  <X size={16} />
                </button>
              )}
            </div>
            <div className="filters">
              {[
                'All',
                'Scholarships',
                'Jobs',
                'Internships',
                'Grants',
                'Fellowships',
                'Remote',
                'Competitions',
              ].map(f => (
                <button
                  className={oppFilter === f ? 'active' : ''}
                  key={f}
                  onClick={() => setOppFilter(f)}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
          {search.trim() && (
            <div className="global-search-results" role="region" aria-live="polite" aria-label="Search results">
              <div className="global-search-heading">
                <b>Search results</b>
                <span>{loading ? 'Searching published content…' : `${globalSearchResults.length} result(s) found`}</span>
              </div>
              {!loading && globalSearchResults.length === 0 && (
                <p className="search-empty">No matching published opportunities, admissions or updates were found. Try another keyword.</p>
              )}
              {globalSearchResults.map(result => (
                <button
                  type="button"
                  className="global-search-result"
                  key={result.type + ':' + result.id}
                  onClick={() => {
                    if (result.type === 'Opportunity') {
                      openOpportunity(result.item);
                    } else if (result.type === 'Admission') {
                      window.location.hash = 'admissions';
                      setSearch('');
                      setMenu(false);
                    } else {
                      window.location.hash = 'updates';
                      setSearch('');
                      setMenu(false);
                    }
                  }}
                >
                  <span className="search-result-type">{result.type}</span>
                  <span className="search-result-copy">
                    <b>{result.title}</b>
                    <small>{result.detail}</small>
                  </span>
                  <ArrowRight size={16} />
                </button>
              ))}
            </div>
          )}
          <div className="opp-grid">
            {loading ? (
              <p>Loading live opportunities...</p>
            ) : (
              filteredOpps.map(o => (
                <article className="opp-card" key={o.id}>
                  <div className="opp-topline">
                    <span className="tag">{o.category || 'Opportunity'}</span>
                    <span className={'opportunity-status opportunity-status--' + opportunityStatus(o).toLowerCase().replace(/\s+/g, '-')}>{opportunityStatus(o)}</span>
                    {o.verified ? (
                      <span className="verified-pill"><ShieldCheck size={18} strokeWidth={3} aria-hidden="true" /><span>Verified by EDUKEN</span></span>
                    ) : o.sourceUrl ? (
                      <span className="source-pill">Source available</span>
                    ) : null}
                  </div>
                  <h3>{o.title}</h3>
                  <p>{o.description}</p>
                  <div className="opp-foot">
                    <span>Deadline: {o.deadline || 'See details'}</span>
                    <button onClick={() => openOpportunity(o)}>
                      Read Full Article <ArrowRight size={14} />
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>

        {closedOpps.length > 0 ? (
          <section className="section closed-opportunities" aria-labelledby="closed-opportunities-title">
            <div className="section-head">
              <div><span className="kicker">PAST DEADLINES</span><h2 id="closed-opportunities-title">Recently closed opportunities</h2></div>
              <p>These published opportunities have passed their listed deadlines. They are shown for reference only and are not presented as open applications.</p>
            </div>
            <div className="closed-opportunities-grid">
              {closedOpps.map(item => (
                <article className="closed-opportunity-card" key={item.id}>
                  <div><span className="tag">{item.category || 'Opportunity'}</span><span className="opportunity-status opportunity-status--closed">Closed</span></div>
                  <h3>{item.title}</h3>
                  <p>{item.description || 'The listed application deadline has passed.'}</p>
                  <small>Deadline: {item.deadline || 'Passed'}</small>
                  {(item.link || item.sourceUrl) ? (
                    <a className="rich-content__cta" href={item.link || item.sourceUrl} target="_blank" rel="noopener noreferrer">VIEW ORIGINAL NOTICE <ArrowRight size={14} /></a>
                  ) : null}
                </article>
              ))}
            </div>
          </section>
        ) : null}

        <section className="section" id="admissions">
          <div className="section-head">
            <div>
              <span className="kicker">🎓 ADMISSION HUB</span>
              <h2>Navigate admissions with clarity.</h2>
            </div>
            <p>
              Searchable, structured admission information managed through the
              secure EDUKEN dashboard.
            </p>
          </div>
          <div className="admission-grid">
            {loading ? (
              <p>Loading live admissions...</p>
            ) : filteredAdmissions.length === 0 ? (
              <p className="empty-state">No matching published admission records yet. Please check back soon.</p>
            ) : (
              filteredAdmissions.map(a => (
                <article className="admission-card" id={'admission-' + a.id} key={a.id}>
                  <div className="admission-top">
                    <span>{a.type || 'Admission'}</span>
                    {a.verified ? <span className="verified-pill"><ShieldCheck size={16} strokeWidth={3} aria-hidden="true" /><span>Verified by EDUKEN</span></span> : null}
                  </div>
                  <h3>{a.school}</h3>
                  <p>{a.course}</p>
                  <div className="line" />
                  <small>Deadline: {a.deadline}</small>
                  <button
                    className="rich-content__cta"
                    onClick={() =>
                      (a.link || a.sourceUrl)
                        ? window.open(a.link || a.sourceUrl, '_blank', 'noopener,noreferrer')
                        : showToast(
                            a.details ||
                              'Detailed admission information will appear when an update is published.'
                          )
                    }
                  >
                    {a.link?.startsWith('mailto:') ? 'SEND EMAIL' : a.link ? 'CLICK HERE TO APPLY' : a.sourceUrl ? 'VIEW OFFICIAL NOTICE' : 'READ ADMISSION DETAILS'} <ArrowRight size={14} />
                  </button>
                </article>
              ))
            )}
          </div>
        </section>

        <section className="section jamb-catalogue-section" id="jamb-services">
          <div className="section-head">
            <div className="jamb-section-heading">
              <img
                className="jamb-section-logo"
                src="https://centres.jamb.gov.ng/assets/images/icon/jamblogo.png"
                alt="Official Joint Admissions and Matriculation Board (JAMB) logo"
                loading="eager"
                decoding="async"
              />
              <div>
                <span className="kicker">EDUKEN SERVICE PORTAL</span>
                <h2>JAMB Services</h2>
              </div>
            </div>
            <p>Choose a service, review its requirements and check availability before requesting assistance.</p>
          </div>
          <div className="jamb-service-grid">
            {content.services.filter(isPublicJambCatalogueService).map((service, index) => {
              const price = Number(service.price);
              const hasPrice = service.price !== null && service.price !== undefined && String(service.price).trim() !== '' && Number.isFinite(price) && price > 0;
              const available = service.is_available !== false;
              const publicRequirements = jambServicePublicRequirements(service);
              return (
                <article className={`jamb-service-card ${available ? 'is-available' : 'is-unavailable'}`} id={`service-${service.name}`} key={service.id}>
                  <div className="jamb-service-card__topline">
                    <span className="jamb-service-card__category">{service.category || 'JAMB Services'}</span>
                    <span className={`jamb-service-status ${available ? 'is-available' : 'is-unavailable'}`} aria-label={available ? 'Available' : 'Unavailable'}>
                      <span className="jamb-service-status__dot" aria-hidden="true" />
                      {available ? 'Available' : 'Unavailable'}
                    </span>
                  </div>
                  <div className="jamb-service-card__title-row">
                    <span className="jamb-service-card__number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                    <img
                className="jamb-service-card__logo"
                src="https://centres.jamb.gov.ng/assets/images/icon/jamblogo.png"
                alt="Official Joint Admissions and Matriculation Board (JAMB) logo"
                loading="lazy"
                decoding="async"
              />
                    <h3>{service.name}</h3>
                  </div>
                  {service.description ? <p className="jamb-service-card__description">{service.description}</p> : null}
                  {publicRequirements ? (
                    <div className="jamb-service-requirements">
                      <div className="jamb-service-requirements__label"><ShieldCheck size={16} strokeWidth={2.5} /> Before you request</div>
                      <p>{publicRequirements}</p>
                    </div>
                  ) : null}
                  <div className="jamb-service-card__footer">
                    <div className="jamb-service-price">
                      <span className="jamb-service-price__label">Service price</span>
                      <strong>{hasPrice ? '₦' + price.toLocaleString('en-NG') : 'Price not set'}</strong>
                      {hasPrice ? <span className="jamb-service-price__unit">per candidate</span> : null}
                    </div>
                    <button type="button" className="primary jamb-service-request" disabled={!available} onClick={() => { if (!auth.isGoogleSignedIn()) { setCustomerSignInRequest(current => current + 1); return; } setSelectedService(service); setServiceForm({}); }}>
                      {serviceActionLabel(service, available, hasPrice)}
                      {available ? <ArrowRight size={16} aria-hidden="true" /> : null}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
          {!loading && !contentLoadFailed && !content.services.some(isPublicJambCatalogueService) ? <div className="admin-empty jamb-catalogue-empty">The JAMB catalogue has not been set up yet. Open Admin → Services and choose “Add JAMB service templates”.</div> : null}
          <p className="jamb-catalogue-safety">This form collects a service request only; it does not take payment. Never send your NIN, OTP, JAMB password, email password or bank-card details through this form.</p>
        </section>

        <section className="section pale" id="general-services">
          <div className="section-head">
            <div>
              <span className="kicker">OUR SERVICES</span>
              <h2>Practical support when you need it.</h2>
            </div>
            <p>
              From choosing an application route to navigating educational
              opportunities, get structured guidance without the noise.
            </p>
          </div>
          <div className="general-service-grid">
            {content.services.filter(s => !s.is_catalog_item && !isJambCatalogueService(s)).map((s, i) => (
              <article className="general-service-card" key={s.id || s.name}>
                <div className="general-service-card__topline">
                  <span className="general-service-card__number">{String(i + 1).padStart(2, '0')}</span>
                  {s.category ? <span className="general-service-card__category">{s.category}</span> : null}
                </div>
                <h3>{s.name}</h3>
                {s.description ? <p>{s.description}</p> : null}
                <div className="general-service-card__footer">
                  <strong>{s.price !== null && s.price !== undefined && s.price !== '' && Number.isFinite(Number(s.price)) ? '₦' + Number(s.price).toLocaleString('en-NG') : 'Contact for price'}</strong>
                  <button type="button" className="primary" onClick={() => { if (!auth.isGoogleSignedIn()) { setCustomerSignInRequest(current => current + 1); return; } setSelectedService(s); }}>Request this service <ArrowRight size={15} /></button>
                </div>
              </article>
            ))}
          </div>
          {!loading && !contentLoadFailed && !content.services.some(s => !s.is_catalog_item && !isJambCatalogueService(s)) ? <p className="services-page-empty">No additional services are currently published. Contact EDUKEN for guidance about your enquiry.</p> : null}
        </section>

        <section className="consult-section" id="contact">
          <div>
            <span className="kicker">NEED PERSONAL GUIDANCE?</span>
            <h2>
              Let's figure out
              <br />
              <em>your next move.</em>
            </h2>
            <p>
              Not sure which school, course, application route or opportunity is
              right for you? Send a request and connect with EDUKEN CONSULT.
            </p>
            <a
              className="secondary light-btn"
              href={WA}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle size={18} /> Chat on WhatsApp
            </a>
          </div>
          <form onSubmit={submitConsultation}>
            <div className="form-row">
              <input name="name" required placeholder="Full Name" />
              <input name="whatsapp" required placeholder="WhatsApp Number" />
            </div>
            <div className="form-row">
              <input name="email" type="email" placeholder="Email" />
              <input name="state" placeholder="State" />
            </div>
            <div className="form-row">
              <input
                name="educationLevel"
                placeholder="Current Education Level"
              />
              <input name="interest" placeholder="Area of Interest" />
            </div>
            <input
              name="schoolCourse"
              placeholder="School / Course of Interest"
            />
            <textarea
              name="message"
              required
              placeholder="Tell us what you need help with..."
            />
            <button className="primary" type="submit">
              Request Consultation <ArrowRight size={17} />
            </button>
          </form>
        </section>

        <section className="section" id="updates">
          <div className="section-head">
            <div>
              <span className="kicker">📰 EDUKEN NEWSROOM</span>
              <h2>Stay informed. Stay ahead.</h2>
            </div>
            <p>
              Important updates explained clearly, with source context where
              available.
            </p>
          </div>
          <div className="filters update-filters" role="group" aria-label="Filter educational updates">
            {['All updates', 'JAMB & Examinations', 'Admissions', 'Scholarships', 'Universities & Institutions', 'Jobs & Internships', 'Educational News'].map(filter => (
              <button
                type="button"
                key={filter}
                className={updateFilter === filter ? 'active' : ''}
                aria-pressed={updateFilter === filter}
                onClick={() => setUpdateFilter(filter)}
              >
                {filter}
              </button>
            ))}
          </div>
          <div className="update-grid">
            {visibleUpdates.map((x, i) => (
              <article className="update-card" key={x.id}>
                <div className={'update-image u' + (i % 3)}>
                  <span>{x.category || 'Update'}</span>
                </div>
                <small>EDUKEN UPDATE • {x.date || 'Recent'}</small>
                <h3>{x.title}</h3>
                <RichContent text={x.body || 'Open this update for more information.'} title={x.title} className="rich-content update-rich-content" />
                {x.verified ? (
                  <span className="verified-pill inline-pill">
                    <CheckCircle2 size={14} aria-hidden="true" /> Verified by EDUKEN
                  </span>
                ) : x.sourceUrl ? (
                  <span className="source-pill inline-pill">
                    Source available
                  </span>
                ) : null}
                {x.sourceUrl ? (
                  <a className="rich-content__cta" href={x.sourceUrl} target="_blank" rel="noopener noreferrer">
                    VIEW OFFICIAL SOURCE <ArrowRight size={14} />
                  </a>
                ) : (
                  <a className="rich-content__cta" href="#updates">
                    Browse updates <ArrowRight size={14} />
                  </a>
                )}
              </article>
            ))}
          </div>
          {!loading && visibleUpdates.length === 0 ? <p className="search-empty">No published updates match this category yet. Check another category or return later.</p> : null}
        </section>

        <section className="trust-section" id="about">
          <div className="trust-copy">
            <span className="kicker">WHY EDUKEN</span>
            <h2>Information you can actually use.</h2>
            <p>
              EDUKEN CONSULT exists to bridge the gap between students and
              useful educational information, admissions guidance and legitimate
              opportunities.
            </p>
            <div className="trust-points">
              <span>
                <CheckCircle2 /> Verified Information
              </span>
              <span>
                <CheckCircle2 /> Student-Focused
              </span>
              <span>
                <CheckCircle2 /> Timely Updates
              </span>
              <span>
                <CheckCircle2 /> Professional Guidance
              </span>
            </div>
          </div>
          <div className="stats">
            <div>
              <strong>01</strong>
              <span>Trusted plug</span>
            </div>
            <div>
              <strong>∞</strong>
              <span>Opportunities to discover</span>
            </div>
            <div>
              <strong>24/7</strong>
              <span>Information access</span>
            </div>
            <div>
              <strong>E+K</strong>
              <span>Education + Knowledge</span>
            </div>
          </div>
        </section>

        <section id="faq" className="faq section">
          <div className="section-head">
            <div>
              <span className="kicker">FAQ</span>
              <h2>Questions, answered.</h2>
            </div>
          </div>
          {content.faqs.map((q, i) => (
            <div className="faq-row" key={q.id}>
              <button onClick={() => setOpenFaq(openFaq === i ? null : i)}>
                <span>{q.question}</span>
                <ChevronDown className={openFaq === i ? 'rot' : ''} />
              </button>
              {openFaq === i && <p>{q.answer}</p>}
            </div>
          ))}
        </section>

        <section className="final-cta">
          <div>
            <span className="kicker">MAKE YOUR NEXT MOVE</span>
            <h2>
              Your next opportunity
              <br />
              could be one click away.
            </h2>
            <p>
              Stay informed. Make smarter decisions. Move forward with EDUKEN
              CONSULT.
            </p>
          </div>
          <div className="final-actions">
            <a className="primary" href="#opportunities">
              Explore Opportunities <ArrowRight size={18} />
            </a>
            <a className="primary" href={WA} target="_blank" rel="noreferrer">
              Contact EDUKEN
            </a>
          </div>
        </section>

        <section className="section pale" id="email-alerts" aria-labelledby="email-alerts-title" style={{ paddingTop: 40, paddingBottom: 40 }}>
          <div className="section-head">
            <div>
              <span className="kicker">FREE EMAIL ALERTS</span>
              <h2 id="email-alerts-title">Get important opportunities in your inbox.</h2>
            </div>
            <p>Choose the topics you care about. No account or password required. We only activate alerts after you confirm your email.</p>
          </div>
          <form onSubmit={submitEmailAlerts} style={{ display: 'grid', gap: 16, maxWidth: 760 }}>
            <label htmlFor="email-alert-address" style={{ display: 'grid', gap: 6, fontWeight: 600 }}>
              Email address
              <input id="email-alert-address" type="email" name="email" autoComplete="email" required maxLength={254} value={alertEmail} onChange={e => setAlertEmail(e.target.value)} placeholder="you@example.com" />
            </label>
            <fieldset style={{ border: '1px solid var(--border, #d9e2dc)', borderRadius: 14, padding: 16, display: 'grid', gap: 12 }}>
              <legend style={{ padding: '0 6px', fontWeight: 700 }}>Select at least one category</legend>
              {EMAIL_ALERT_TOPICS.map(([value, label]) => (
                <label key={value} style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 500 }}>
                  <input
                    type="checkbox"
                    checked={alertTopics.includes(value)}
                    onChange={e => setAlertTopics(current => e.target.checked ? [...current, value] : current.filter(topic => topic !== value))}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </fieldset>
            <button className="primary" type="submit" disabled={alertSubmitting || !alertTopics.length}>
              {alertSubmitting ? 'Sending confirmation…' : 'Subscribe to free email alerts'} <ArrowRight size={17} />
            </button>
            <p aria-live="polite" role="status" style={{ margin: 0 }}>{alertMessage}</p>
            <small>Confirm within 30 minutes. Unsubscribe links are provided. Your email is not shown publicly.</small>
          </form>
        </section>

        <section className="whatsapp-cta" aria-label="EDUKEN WhatsApp Channel">
          <div>
            <span className="kicker">STAY CONNECTED</span>
            <h2>Never Miss an EDUKEN Update</h2>
            <p>
              Get educational updates, admissions news, scholarships, jobs,
              internships and important opportunities directly on WhatsApp.
            </p>
          </div>
          <a
            className="primary whatsapp-channel-btn"
            href={channel}
            target="_blank"
            rel="noreferrer"
          >
            📢 Join EDUKEN WhatsApp Channel <ArrowRight size={17} />
          </a>
        </section>
        </>
        )}
      </main>

      <nav className="mobile-bottom-nav" aria-label="Quick navigation">
        <a href="/" className="mobile-bottom-nav__item">
          <Home size={19} aria-hidden="true" /><span>Home</span>
        </a>
        <a href="/services" className="mobile-bottom-nav__item">
          <BriefcaseBusiness size={19} aria-hidden="true" /><span>Services</span>
        </a>
        <a href="/cbt" className="mobile-bottom-nav__item mobile-bottom-nav__item--primary">
          <Monitor size={21} aria-hidden="true" /><span>CBT</span>
        </a>
        <a href="/#updates" className="mobile-bottom-nav__item">
          <BookOpen size={19} aria-hidden="true" /><span>Updates</span>
        </a>
        <a href="/my-eduken" className="mobile-bottom-nav__item">
          <UserRound size={19} aria-hidden="true" /><span>Dashboard</span>
        </a>
      </nav>

      {pendingEmailAction && (
        <div role="presentation" style={{ position: 'fixed', inset: 0, zIndex: 1100, background: 'rgba(12,24,18,.72)', display: 'grid', placeItems: 'center', padding: 16 }}>
          <section role="dialog" aria-modal="true" aria-labelledby="email-alert-action-title" style={{ width: '100%', maxWidth: 480, background: '#fff', color: '#17251d', borderRadius: 18, padding: 22 }}>
            <span className="kicker">EDUKEN EMAIL ALERTS</span>
            <h2 id="email-alert-action-title">{pendingEmailAction.type === 'verify' ? 'Confirm your email alerts?' : 'Unsubscribe from email alerts?'}</h2>
            <p>{pendingEmailAction.type === 'verify'
              ? 'Confirm only if you requested EDUKEN email alerts. This will activate email notifications for your selected topics.'
              : 'Please confirm if you want to stop receiving EDUKEN email alerts. Opening this page alone will not unsubscribe you.'}</p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="primary" disabled={emailActionSubmitting} onClick={() => void confirmEmailAlertAction()}>
                {emailActionSubmitting ? 'Processing…' : pendingEmailAction.type === 'verify' ? 'Confirm email alerts' : 'Yes, unsubscribe'}
              </button>
              <button type="button" className="secondary" disabled={emailActionSubmitting} onClick={() => setPendingEmailAction(null)}>Cancel</button>
            </div>
          </section>
        </div>
      )}
      {loginOpen && (
        <div className="login-backdrop" role="presentation" onClick={event => { if (event.target === event.currentTarget) setLoginOpen(false); }}>
          <section className="login-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-login-title">
            <button className="login-close" type="button" aria-label="Close sign-in" onClick={() => setLoginOpen(false)}>×</button>
            <span className="kicker">PRIVATE ADMIN ACCESS</span>
            <h2 id="admin-login-title">Admin sign in</h2>
            <p>This private sign-in page is for authorized EDUKEN CONSULT administrators only.</p>
            <button className="primary login-submit" type="button" onClick={() => void signIn()}><ArrowRight size={17} /> Continue with Google</button>
          </section>
        </div>
      )}
      {customerSignInOpen && (
        <div role="presentation" onClick={event => { if (event.target === event.currentTarget) setCustomerSignInOpen(false); }} style={{ position: 'fixed', inset: 0, zIndex: 1200, background: 'rgba(7, 20, 38, .72)', display: 'grid', placeItems: 'center', padding: 16 }}>
          <section className="login-dialog" role="dialog" aria-modal="true" aria-labelledby="customer-signin-title" style={{ width: '100%', maxWidth: 440 }}>
            <button className="login-close" type="button" aria-label="Close customer sign-in" onClick={() => setCustomerSignInOpen(false)}>×</button>
            <span className="kicker">YOUR EDUKEN ACCOUNT</span>
            <h2 id="customer-signin-title">Sign in to EDUKEN</h2>
            <p>Use the same Google account across EDUKEN CONSULT and CBT. Your student username and learning progress stay connected to this account.</p>
            <button className="customer-google-signin" type="button" onClick={async () => {
              setCustomerSignInMessage('');
              try {
                await auth.signIn({ scope: 'openid email profile offline_access' });
                setCustomerSignInOpen(false);
              } catch (error) {
                setCustomerSignInMessage(error instanceof Error ? error.message : 'Google sign-in could not be started. Please try again.');
              }
            }}>
              <span className="customer-google-mark" aria-hidden="true">G</span>
              Continue with Google
            </button>
            {customerSignInMessage ? <p className="make-payments-message" role="alert">{customerSignInMessage}</p> : null}
          </section>
        </div>
      )}
      {selectedService && (
        <div role="presentation" onClick={e => { if (e.target === e.currentTarget && !serviceSubmitting) setSelectedService(null); }} style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(12,24,18,.72)', display: 'grid', placeItems: 'center', padding: 16, overflowY: 'auto' }}>
          <section role="dialog" aria-modal="true" aria-labelledby="service-request-title" style={{ width: '100%', maxWidth: 520, maxHeight: '90vh', overflowY: 'auto', background: '#fff', color: '#17251d', borderRadius: 18, padding: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <div><span className="kicker">SERVICE REQUEST</span><h2 id="service-request-title">{selectedService.name}</h2><p>Price: {selectedService.price !== null && selectedService.price !== undefined && String(selectedService.price).trim() !== '' ? '₦' + Number(selectedService.price).toLocaleString('en-NG') : 'To be confirmed'}. Submit your details to continue to secure checkout for priced services. If a price needs confirmation, EDUKEN will contact you before payment.</p></div>
              <button type="button" aria-label="Close service request" disabled={serviceSubmitting} onClick={() => setSelectedService(null)}><X size={20} /></button>
            </div>
            <form className="service-request-form" onSubmit={submitServiceRequest}>
              <label className="service-request-field" htmlFor="service-request-customer-name">
                <span>Full name <b aria-hidden="true">*</b></span>
                <input id="service-request-customer-name" name="customerName" required maxLength={120} autoComplete="name" placeholder="Enter your full name" />
              </label>
              <label className="service-request-field" htmlFor="service-request-whatsapp">
                <span>WhatsApp number <b aria-hidden="true">*</b></span>
                <input id="service-request-whatsapp" name="whatsapp" required maxLength={40} autoComplete="tel" inputMode="tel" placeholder="Enter your WhatsApp number" />
              </label>
              <label className="service-request-field" htmlFor="service-request-email">
                <span>Email address <small>(optional)</small></span>
                <input id="service-request-email" name="email" type="email" maxLength={200} autoComplete="email" placeholder="Enter your email address" />
              </label>
              {isJambCatalogueService(selectedService) ? (
                <div className="service-request-field candidate-quantity-field">
                  <span id="candidate-count-label">Number of candidates <b aria-hidden="true">*</b></span>
                  <div className="candidate-quantity-control">
                    <button type="button" className="candidate-quantity-button" aria-label="Decrease number of candidates" disabled={Number(serviceForm.candidateCount || 1) <= 1} onClick={() => setServiceForm(current => ({ ...current, candidateCount: String(Math.max(1, Number(current.candidateCount || 1) - 1)) }))}>−</button>
                    <input name="candidateCount" type="number" inputMode="numeric" min="1" max="100" step="1" required value={serviceForm.candidateCount || '1'} onChange={e => {
                      const raw = e.target.value;
                      if (raw === '') { setServiceForm(current => ({ ...current, candidateCount: '' })); return; }
                      const parsed = Number(raw);
                      if (Number.isFinite(parsed)) setServiceForm(current => ({ ...current, candidateCount: String(Math.max(1, Math.min(100, Math.floor(parsed)))) }));
                    }} aria-label="Number of candidates" aria-labelledby="candidate-count-label" />
                    <button type="button" className="candidate-quantity-button" aria-label="Increase number of candidates" disabled={Number(serviceForm.candidateCount || 1) >= 100} onClick={() => setServiceForm(current => ({ ...current, candidateCount: String(Math.min(100, Number(current.candidateCount || 1) + 1)) }))}>+</button>
                  </div>
                  <span className="candidate-quantity-hint">Enter a number or use − / + (1–100 candidates).</span>
                  <span className="candidate-quantity-total">Estimated total: {Number.isFinite(Number(selectedService.price)) && Number(selectedService.price) > 0 && Number(serviceForm.candidateCount || 1) >= 1 ? '₦' + (Number(selectedService.price) * Math.min(100, Math.floor(Number(serviceForm.candidateCount || 1)))).toLocaleString('en-NG') : 'To be confirmed'}</span>
                </div>
              ) : null}
              {jambServiceFieldsFor(selectedService).map(field => (
                <label key={field.name} className="service-request-field">
                  <span style={{ fontWeight: 600 }}>{field.label} *</span>
                  {field.options ? (
                    <select name={'serviceField_' + field.name} required defaultValue="" aria-label={field.label}>
                      <option value="" disabled>Select {field.label.toLowerCase()}</option>
                      {field.options.map(option => <option key={option} value={option}>{option}</option>)}
                    </select>
                  ) : (
                    <input name={'serviceField_' + field.name} type={field.type || 'text'} min={field.type === 'number' ? 2000 : undefined} max={field.type === 'number' ? 2026 : undefined} required maxLength={160} placeholder={field.placeholder || field.label} aria-label={field.label} />
                  )}
                </label>
              ))}
              {selectedService.requirements ? <p style={{ margin: 0, fontSize: 13, whiteSpace: 'pre-line', color: '#526158' }}><b>Before you submit</b>{'\n'}{selectedService.requirements}</p> : null}
              <label className="service-request-field" htmlFor="service-request-details">
                <span>Additional notes <small>{jambServiceFieldsFor(selectedService).length ? "(optional)" : "(required)"}</small></span>
                <textarea id="service-request-details" name="details" maxLength={4000} rows={4} placeholder="Tell us what you need help with…" required={!jambServiceFieldsFor(selectedService).length} />
              </label>
              <p>Please do not submit passwords, bank details or sensitive identity documents.</p>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button type="submit" className="primary" disabled={serviceSubmitting}>{serviceSubmitting ? 'Processing…' : isJambCatalogueService(selectedService) && /e-pin/i.test(String(selectedService.name || '')) ? 'Continue to secure checkout' : 'Send service request'}</button>
                <button type="button" className="secondary" disabled={serviceSubmitting} onClick={() => setSelectedService(null)}>Cancel</button>
              </div>
            </form>
          </section>
        </div>
      )}
      <footer>
        <div className="footer-main">
          <div>
            <a className="brand" href="#home">
              <img
                className="brand-logo"
                src="./icons/icon.svg"
                alt="EDUKEN CONSULT"
              />
              <span>
                EDUKEN <b>CONSULT</b>
              </span>
            </a>
            <p>
              Your Trusted Plug for Educational Updates, Admissions &
              Opportunities.
            </p>
          </div>
          <div>
            <b>Explore</b>
            <a href="#admissions">Admissions</a>
            <a href="#opportunities">Opportunities</a>
            <a href="#updates">Updates</a>
          </div>
          <div>
            <b>Services</b>
            <a href="#general-services">Consultation</a>
            <a href="#general-services">Admission Guidance</a>
            <a href="#general-services">Mentorship</a>
          </div>
          <div>
            <b>Stay Connected</b>
            <a href={channel} target="_blank" rel="noreferrer">
              📢 WhatsApp Channel
            </a>
            <a href={WA} target="_blank" rel="noreferrer">
              08129811733
            </a>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 EDUKEN CONSULT. All rights reserved.</span>
          <span>Privacy Policy • Terms of Service</span>
        </div>
      </footer>
      <a className="wa-float" href={WA} target="_blank" rel="noreferrer">
        <MessageCircle size={22} />
      </a>
    </div>
  );
}

export default App;
