import React, { useEffect, useMemo, useState } from 'react';
import { api, auth, usesIsolatedTestBackend } from './lib/api';
import { formatNigeriaDate } from './lib/date-format';
import { FileText, Download, RefreshCw } from 'lucide-react';
import {
  Bell,
  Bookmark,
  Check,
  CreditCard,
  Search,
  Sparkles,
  Target,
  UserRound,
  X,
} from 'lucide-react';

type OneSignalClient = {
  init: (options: Record<string, unknown>) => Promise<void>;
  login: (externalId: string) => Promise<void>;
  logout: () => Promise<void>;
  Notifications: { requestPermission: () => Promise<boolean>; permissionNative: string };
  User: { PushSubscription: { optIn: () => Promise<void>; optOut: () => Promise<void>; optedIn: boolean } };
};
let oneSignalClientPromise: Promise<OneSignalClient> | null = null;
let oneSignalClientInstance: OneSignalClient | null = null;
const getOneSignalClient = () => {
  if (!oneSignalClientPromise) {
    oneSignalClientPromise = new Promise<OneSignalClient>((resolve, reject) => {
      const w = window as any;
      w.OneSignalDeferred = w.OneSignalDeferred || [];
      w.OneSignalDeferred.push(async (OneSignal: OneSignalClient) => {
        try {
          const hostname = window.location.hostname.toLowerCase();
          const appId =
            hostname === 'eduken-consult-preview.timmyjoe385.workers.dev'
              ? 'f4d75482-cc32-4f88-8f7d-f917ce59715e'
              : hostname === 'eduken-consult.timmyjoe385.workers.dev'
                ? '1103f6e1-a4c2-4c83-847f-81b58e84b745'
                : '';
          if (!appId) {
            throw new Error('Browser notifications are not configured for this EDUKEN domain.');
          }
          await OneSignal.init({ appId });
          oneSignalClientInstance = OneSignal;
          resolve(OneSignal);
        } catch (error) {
          reject(error);
        }
      });
    });
  }
  return oneSignalClientPromise;
};
type Item = Record<string, any> & { id: string };
const TOPICS = [
  'Scholarships',
  'Jobs',
  'Internships',
  'Admissions',
  'Grants',
  'Fellowships',
  'Competitions',
  'Remote Jobs',
];
const makeOpportunitySlug = (item: Item) =>
  item.slug ||
  String(item.title || item.id || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const STATUSES = [
  'Planning to Apply',
  'Application Started',
  'Submitted',
  'Awaiting Result',
  'Accepted',
  'Rejected',
  'Closed',
];

const deadlineState = (value: unknown) => {
  if (!value) return { label: 'Deadline not specified', tone: 'neutral' };
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime()))
    return { label: 'Deadline not specified', tone: 'neutral' };
  const diff = date.getTime() - Date.now();
  if (diff <= 0) return { label: 'Application closed', tone: 'closed' };
  const hours = Math.ceil(diff / 36e5);
  const days = Math.ceil(diff / 864e5);
  if (hours <= 24) return { label: '🔥 Closes today', tone: 'urgent' };
  if (days <= 3) return { label: '⚠️ ' + days + ' days left', tone: 'urgent' };
  if (days <= 7) return { label: '⏳ ' + days + ' days left', tone: 'soon' };
  return { label: '⏳ ' + days + ' days left', tone: 'open' };
};

function formatWalletTransferCountdown(expiresAt: string | null, now: number): string | null {
  if (!expiresAt) return null;
  const expiresAtMs = new Date(expiresAt).getTime();
  if (!Number.isFinite(expiresAtMs)) return null;
  const remainingSeconds = Math.max(0, Math.floor((expiresAtMs - now) / 1000));
  if (remainingSeconds <= 0) return 'Expired';
  const hours = Math.floor(remainingSeconds / 3600);
  const minutes = Math.floor((remainingSeconds % 3600) / 60);
  const seconds = remainingSeconds % 60;
  return [hours, minutes, seconds].map(value => String(value).padStart(2, '0')).join(':');
}

function renderAiInline(text: string): React.ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).filter(Boolean).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }
    return <React.Fragment key={index}>{part}</React.Fragment>;
  });
}

function AiFormattedAnswer({ text }: { text: string }) {
  const lines = text.replace(/\r/g, '').split('\n');
  return (
    <div className="ai-formatted-answer">
      {lines.map((rawLine, index) => {
        const line = rawLine.trim();
        if (!line) return <div key={index} style={{ height: 8 }} />;
        const heading = line.match(/^#{1,4}\s+(.+)$/);
        if (heading) {
          const HeadingTag = line.startsWith('# ') ? 'h3' : line.startsWith('## ') ? 'h4' : 'h5';
          return <HeadingTag key={index} style={{ margin: '14px 0 6px', lineHeight: 1.35 }}>{renderAiInline(heading[1])}</HeadingTag>;
        }
        const bullet = line.match(/^(?:[-*+] )(.+)$/);
        if (bullet) {
          return <div key={index} style={{ display: 'flex', gap: 8, margin: '5px 0', paddingLeft: 4 }}><span aria-hidden="true">•</span><span>{renderAiInline(bullet[1])}</span></div>;
        }
        const numbered = line.match(/^\d+[.)]\s+(.+)$/);
        if (numbered) {
          const number = line.match(/^\d+/)?.[0] || '';
          return <div key={index} style={{ display: 'flex', gap: 8, margin: '5px 0', paddingLeft: 4 }}><span>{number}.</span><span>{renderAiInline(numbered[1])}</span></div>;
        }
        return <p key={index} style={{ margin: '6px 0', lineHeight: 1.65 }}>{renderAiInline(line)}</p>;
      })}
    </div>
  );
}

export default function PlatformHub({
  opportunities,
  admissions,
  customerSignInRequest = 0,
}: {
  opportunities: Item[];
  admissions: Item[];
  customerSignInRequest?: number;
}) {
  const [user, setUser] = useState<any>(null);
  const [saved, setSaved] = useState<Item[]>([]);
  const [tracker, setTracker] = useState<Item[]>([]);
  const [alerts, setAlerts] = useState<Item[]>([]);
  const [topics, setTopics] = useState<string[]>([]);
  const [notificationFilter, setNotificationFilter] = useState('all');
  const [open, setOpen] = useState('');
  const [query, setQuery] = useState('');
  const [course, setCourse] = useState('');
  const [location, setLocation] = useState('');
  const [jamb, setJamb] = useState('');
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiAnswer, setAiAnswer] = useState('');
  const [aiSources, setAiSources] = useState<{ title: string; url: string; description?: string }[]>([]);
  const [aiResearchStatus, setAiResearchStatus] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [deliverables, setDeliverables] = useState<Item[]>([]);
  const [deliverablesLoading, setDeliverablesLoading] = useState(false);
  const [deliverablesMessage, setDeliverablesMessage] = useState('');
  const [wallet, setWallet] = useState<any>(null);
  const [walletTransactions, setWalletTransactions] = useState<Item[]>([]);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletAmount, setWalletAmount] = useState('1000');
  const [walletDepositKey, setWalletDepositKey] = useState('');
  const [walletAction, setWalletAction] = useState(false);
  const [walletMessage, setWalletMessage] = useState('');
  const [walletTransferKey, setWalletTransferKey] = useState('');
  const [walletTransferInfo, setWalletTransferInfo] = useState<{ accountNumber: string; bankName: string; accountName: string | null; amount: number; expiresAt: string | null; reference: string } | null>(null);
  const [walletTransferNow, setWalletTransferNow] = useState(Date.now());
  useEffect(() => {
    if (!walletTransferInfo?.expiresAt) return;
    const expiresAtMs = new Date(walletTransferInfo.expiresAt).getTime();
    if (!Number.isFinite(expiresAtMs)) return;
    const updateCountdown = () => {
      const now = Date.now();
      setWalletTransferNow(now);
      if (now >= expiresAtMs) {
        setWalletTransferInfo(null);
        setWalletTransferKey('');
        setWalletMessage('These bank-transfer details have expired. Request fresh details before making a transfer.');
      }
    };
    updateCountdown();
    const timer = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(timer);
  }, [walletTransferInfo?.expiresAt]);
  const walletTransferCountdown = formatWalletTransferCountdown(walletTransferInfo?.expiresAt ?? null, walletTransferNow);
  const [customerSignInOpen, setCustomerSignInOpen] = useState(false);
  const [customerSignInMessage, setCustomerSignInMessage] = useState('');
  const [studentUsername, setStudentUsername] = useState('');
  const [browserPushBusy, setBrowserPushBusy] = useState(false);
  const [browserPushReady, setBrowserPushReady] = useState(false);
  const [browserPushMessage, setBrowserPushMessage] = useState('');
  const [browserPushPromptVisible, setBrowserPushPromptVisible] = useState(false);

  const refreshWallet = async () => {
    if (!auth.isGoogleSignedIn()) {
      setWallet(null);
      setWalletTransactions([]);
      return;
    }
    setWalletLoading(true);
    let pendingWalletMessage = '';
    const pendingWalletDepositKey = 'eduken_pending_wallet_deposit_reference';
    let pendingReference = '';
    try { pendingReference = window.sessionStorage.getItem(pendingWalletDepositKey) || ''; } catch { pendingReference = ''; }
    if (pendingReference && !/^EDK-PAY-[A-Z0-9]{18}$/.test(pendingReference)) {
      try { window.sessionStorage.removeItem(pendingWalletDepositKey); } catch { /* ignore unavailable session storage */ }
      pendingReference = '';
    }
    if (pendingReference) {
      try {
        const verification = await api.post('/api/wallet/deposit/verify', { reference: pendingReference });
        if (verification.data?.paid) {
          try { window.sessionStorage.removeItem(pendingWalletDepositKey); } catch { /* preserve the visible result */ }
          pendingWalletMessage = 'Wallet deposit verified successfully. Your balance has been refreshed.';
        } else if (verification.data?.status === 'Failed') {
          try { window.sessionStorage.removeItem(pendingWalletDepositKey); } catch { /* preserve the visible result */ }
          pendingWalletMessage = 'The payment provider did not complete this deposit. No wallet credit was added. You can start a new deposit attempt.';
        } else {
          pendingWalletMessage = 'This deposit is not confirmed yet. Do not pay again immediately. Saved reference: ' + pendingReference;
        }
      } catch {
        pendingWalletMessage = 'We could not verify the saved wallet deposit yet. Your reference remains saved for another check: ' + pendingReference;
      }
    }
    try {
      const result = await api.get('/api/wallet');
      setWallet(result.data.wallet || null);
      setWalletTransactions(result.data.transactions || []);
      setWalletMessage(pendingWalletMessage);
    } catch {
      setWallet(null);
      setWalletTransactions([]);
      setWalletMessage(pendingWalletMessage || 'Wallet service is not available yet. It will appear after the wallet release is enabled.');
    } finally {
      setWalletLoading(false);
    }
  };

  const startWalletDeposit = async (event?: React.FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    if (walletAction) return;
    if (usesIsolatedTestBackend) {
      setWalletMessage('Preview safety is enabled: external wallet checkout is disabled here. No payment has been started.');
      return;
    }
    const amount = Number(walletAmount);
    if (!Number.isInteger(amount) || amount < 100 || amount > 500000) {
      setWalletMessage('Enter a whole-naira amount between ₦100 and ₦500,000.');
      return;
    }
    const idempotencyKey = walletDepositKey || ('wallet-deposit:' + crypto.randomUUID());
    setWalletDepositKey(idempotencyKey);
    setWalletAction(true);
    setWalletMessage('Preparing secure Flutterwave checkout…');
    try {
      const result = await api.post('/api/wallet/deposit/initialize-flutterwave', { amount, idempotencyKey });
      const authorizationUrl = String(result.data?.authorizationUrl || '');
      if (!/^https:\/\/(?:checkout\.flutterwave\.com|checkout-v2\.dev-flutterwave\.com)\/[A-Za-z0-9/_-]+(?:\?[^\s]*)?$/.test(authorizationUrl)) {
        throw new Error('Flutterwave did not return a trusted checkout URL. Do not retry immediately; refresh your wallet or contact support.');
      }
      const reference = String(result.data?.reference || '');
      if (!/^EDK-PAY-[A-Z0-9]{18}$/.test(reference)) {
        throw new Error('Flutterwave checkout reference could not be confirmed. Do not retry immediately; contact support.');
      }
      try { window.sessionStorage.setItem('eduken_pending_wallet_deposit_reference', reference); } catch { /* callback verification can be resumed from the account */ }
      window.location.assign(authorizationUrl);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not start the wallet deposit.';
      setWalletMessage(message);
      if (message.includes('You can safely start a new attempt')) setWalletDepositKey('');
    } finally {
      setWalletAction(false);
    }
  };

  const startWalletTransfer = async () => {
    if (walletAction) return;
    const amount = Number(walletAmount);
    if (!Number.isInteger(amount) || amount < 100 || amount > 500000) {
      setWalletMessage('Enter a whole-naira amount between ₦100 and ₦500,000.');
      return;
    }
    const idempotencyKey = walletTransferKey || ('wallet-transfer:' + crypto.randomUUID());
    setWalletTransferKey(idempotencyKey);
    setWalletAction(true);
    setWalletMessage('Preparing secure bank-transfer details…');
    setWalletTransferInfo(null);
    try {
      const result = await api.post('/api/wallet/deposit/initialize-flutterwave-transfer', { amount, idempotencyKey });
      const account = result.data?.transferAccount;
      const accountNumber = String(account?.accountNumber || '');
      const bankName = String(account?.bankName || '');
      const transferAmount = Number(account?.amount);
      const reference = String(result.data?.reference || '');
      if (!/^\d{8,20}$/.test(accountNumber) || !bankName || !Number.isFinite(transferAmount) || transferAmount <= 0 || !/^EDK-PAY-[A-Z0-9]{18}$/.test(reference)) {
        throw new Error('Bank-transfer details could not be confirmed. Do not transfer; contact EDUKEN support.');
      }
      setWalletTransferInfo({ accountNumber, bankName, accountName: typeof account.accountName === 'string' && account.accountName.trim() ? account.accountName.trim() : null, amount: transferAmount, expiresAt: typeof account.expiresAt === 'string' ? account.expiresAt : null, reference });
      try { window.sessionStorage.setItem('eduken_pending_wallet_deposit_reference', reference); } catch { /* account details remain visible for this session */ }
      setWalletMessage('Transfer the exact amount shown below before the account expires. Your wallet is credited only after Flutterwave confirms payment.');
    } catch (error) {
      setWalletMessage(error instanceof Error ? error.message : 'Could not prepare bank-transfer details.');
    } finally {
      setWalletAction(false);
    }
  };
  const refreshDeliverables = async () => {
    if (!auth.isGoogleSignedIn()) {
      setDeliverables([]);
      setDeliverablesMessage('Sign in to view documents EDUKEN has published for your service requests.');
      return;
    }
    // Clear the previous account's documents before fetching the current account's list.
    // If the request fails, do not leave stale documents visible in the UI.
    setDeliverablesLoading(true);
    setDeliverables([]);
    setDeliverablesMessage('');
    try {
      const result = await api.get('/api/service-deliverables');
      setDeliverables(result.data.items || []);
      setDeliverablesMessage((result.data.items || []).length ? '' : 'No documents have been published to your account yet.');
    } catch (error) {
      setDeliverables([]);
      setDeliverablesMessage(error instanceof Error ? error.message : 'Documents are temporarily unavailable.');
    } finally {
      setDeliverablesLoading(false);
    }
  };

  const downloadDeliverable = async (item: Item) => {
    if (!auth.isGoogleSignedIn()) {
      setCustomerSignInMessage('');
      setCustomerSignInOpen(true);
      return;
    }
    try {
      const result = await api.post('/api/service-deliverables/' + encodeURIComponent(item.id) + '/download', {});
      const downloadUrl = String(result.data?.url || '');
      if (!downloadUrl.startsWith('https://')) throw new Error('A secure download link was not returned.');
      window.location.assign(downloadUrl);
    } catch (error) {
      setDeliverablesMessage(error instanceof Error ? error.message : 'Could not prepare this download.');
    }
  };

  const refreshNotifications = async () => {
    if (!auth.isGoogleSignedIn()) {
      setAlerts([]);
      return;
    }
    try {
      const notices = await api.get('/api/user/notifications');
      setAlerts(notices.data.items || []);
    } catch {
      // Keep the existing inbox visible if a transient refresh fails.
    }
  };

  const toggleTopic = async (topic: string) => {
    // The cached profile can briefly be empty while secondary dashboard reads
    // are loading. The persisted Google session is the source of truth here.
    if (!auth.isGoogleSignedIn()) {
      await signIn();
      return;
    }
    try {
      const active = topics.includes(topic);
      await api.post('/api/user/topics/' + (active ? 'unsubscribe' : 'subscribe'), { topic });
      await refresh();
    } catch (error) {
      setBrowserPushMessage(error instanceof Error ? error.message : 'Could not update this alert topic. Please try again.');
    }
  };

  const refresh = async () => {
    if (!auth.isGoogleSignedIn()) {
      setUser(null);
      setSaved([]);
      setTracker([]);
      setAlerts([]);
      setTopics([]);
      setStudentUsername('');
      setWallet(null);
      setWalletTransactions([]);
      return;
    }

    // Establish the signed-in account independently. A failed optional panel
    // (notifications, tracker, saved items or CBT profile) must never make a
    // valid Google session look signed out and trigger another sign-in loop.
    try {
      const me = await api.get('/api/me');
      const verifiedApiUser = me.data.user || null;
      const cachedAuthUser = auth.getUser();
      // /api/me intentionally returns a compact user shape with userId,
      // whereas the dashboard and OneSignal use Supabase's id property.
      // Preserve the verified Supabase identity and normalize both shapes.
      setUser(cachedAuthUser
        ? { ...cachedAuthUser, id: cachedAuthUser.id || verifiedApiUser?.userId, email: cachedAuthUser.email || verifiedApiUser?.email }
        : verifiedApiUser
          ? { ...verifiedApiUser, id: verifiedApiUser.userId }
          : null);
    } catch {
      // A valid persisted Google session must remain usable when the optional
      // /api/me profile request is temporarily unavailable. Clearing user here
      // hides the OneSignal prompt and signed-in dashboard affordances.
      const cachedAuthUser = auth.getUser();
      if (cachedAuthUser && auth.isGoogleSignedIn() && cachedAuthUser.id) {
        setUser({ ...cachedAuthUser, id: cachedAuthUser.id });
      } else {
        setUser(null);
        setStudentUsername('');
        return;
      }
    }

    const [saves, apps, notices, topicData, studentProfile] = await Promise.allSettled([
      api.get('/api/user/saved'),
      api.get('/api/user/tracker'),
      api.get('/api/user/notifications'),
      api.get('/api/user/topics'),
      api.get('/api/cbt/student-profile'),
    ]);
    if (saves.status === 'fulfilled') setSaved(saves.value.data.items || []);
    if (apps.status === 'fulfilled') setTracker(apps.value.data.items || []);
    if (notices.status === 'fulfilled') setAlerts(notices.value.data.items || []);
    if (topicData.status === 'fulfilled') setTopics(topicData.value.data.topics || []);
    if (studentProfile.status === 'fulfilled') setStudentUsername(studentProfile.value.data?.profile?.username || '');
    void refreshWallet();
    api.post('/api/user/reminders/check', {}).catch(() => undefined);
  };

  useEffect(() => {
    void refresh();
    void refreshDeliverables();
    const onAuthChanged = () => { void refresh(); void refreshDeliverables(); };
    const onWalletUpdated = () => { setWalletDepositKey(''); void refreshWallet(); };
    const onFocus = () => { void refreshNotifications(); };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refreshNotifications();
    };
    window.addEventListener('eduken-auth-changed', onAuthChanged);    window.addEventListener('eduken-wallet-updated', onWalletUpdated);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('eduken-auth-changed', onAuthChanged);
      window.removeEventListener('eduken-wallet-updated', onWalletUpdated);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setBrowserPushPromptVisible(false);
      setBrowserPushReady(false);
      if (oneSignalClientPromise) {
        void oneSignalClientPromise.then(OneSignal => OneSignal.logout()).catch(() => {
          console.warn('EDUKEN browser push identity could not be cleared.');
        });
      }
      return;
    }
    const permission = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
    let dismissedThisVisit = false;
    try {
      dismissedThisVisit = window.sessionStorage.getItem('eduken_push_prompt_dismissed') === '1';
    } catch {
      // The in-memory state still allows the student to dismiss this visit.
    }
    setBrowserPushPromptVisible(permission === 'default' && window.isSecureContext && !dismissedThisVisit);
    if (window.isSecureContext && permission !== 'denied') {
      // Pre-initialize OneSignal before the student taps Allow. The native
      // permission request can then run directly inside the click gesture.
      void getOneSignalClient().then(async OneSignal => {
        setBrowserPushReady(true);
        if (permission === 'granted') {
          await OneSignal.login(String(user.id));
          await OneSignal.User.PushSubscription.optIn();
        }
      }).catch(() => {
        console.warn('EDUKEN browser push could not initialize.');
      });
    }
  }, [user?.id]);

  const enableBrowserPush = async () => {
    // React's dashboard profile state can lag behind the persisted Supabase
    // session. Use the same durable Google-session check as topic management.
    const signedInUser = auth.getUser() || user;
    if (!auth.isGoogleSignedIn() || !signedInUser?.id) {
      await signIn();
      return;
    }
    const OneSignal = oneSignalClientInstance;
    if (!OneSignal) {
      setBrowserPushMessage('Notifications are still preparing. Please try Allow again in a moment.');
      return;
    }
    // Do not await initialization or login before this call: browsers require
    // the native permission prompt to be opened directly by the Allow click.
    setBrowserPushBusy(true);
    setBrowserPushMessage('Opening your browser notification permission…');
    try {
      const permissionRequest = OneSignal.Notifications.requestPermission();
      const granted = await permissionRequest;
      if (!granted && OneSignal.Notifications.permissionNative !== 'granted') {
        setBrowserPushPromptVisible(false);
        setBrowserPushMessage('Permission was not granted. You can change this later in your browser site settings.');
        return;
      }
      await OneSignal.login(String(signedInUser.id));
      await OneSignal.User.PushSubscription.optIn();
      setBrowserPushPromptVisible(false);
      setBrowserPushMessage('Browser push is enabled on this device. EDUKEN can now send important alerts here.');
    } catch (error) {
      setBrowserPushMessage(error instanceof Error ? error.message : 'Browser push could not be enabled on this device.');
    } finally {
      setBrowserPushBusy(false);
    }
  };

  useEffect(() => {
    if (customerSignInRequest > 0) {
      setCustomerSignInMessage('');
      setCustomerSignInOpen(true);
    }
  }, [customerSignInRequest]);

  const signIn = async () => {
    try {
      await auth.signIn({ scope: 'openid email profile offline_access' });
      await refresh();
    } catch (error) {
      setCustomerSignInMessage(error instanceof Error ? error.message : 'Google sign-in could not be started. Please try again.');
    }
  };

  const save = async (item: Item) => {
    if (!user) {
      await signIn();
      return;
    }
    if (saved.some(x => x.opportunityId === item.id))
      await api.delete('/api/user/saved/' + item.id);
    else
      await api.post('/api/user/saved', {
        opportunityId: item.id,
        title: item.title,
        slug: makeOpportunitySlug(item),
      });
    await refresh();
  };

  const track = async (item: Item) => {
    if (!user) {
      await signIn();
      return;
    }
    if (!tracker.some(x => x.opportunityId === item.id)) {
      await api.post('/api/user/tracker', {
        opportunityId: item.id,
        title: item.title,
        slug: makeOpportunitySlug(item),
        status: STATUSES[0],
        deadline: item.deadline || '',
        notes: '',
      });
      await refresh();
    }
    setOpen('tracker');
  };

  const markRead = async (id?: string) => {
    if (!auth.isGoogleSignedIn()) { await signIn(); return; }
    await api.post('/api/user/notifications/read', id ? { id } : { all: true });
    await refresh();
  };

  const updateTracker = async (item: Item, status: string, notes: string) => {
    if (!auth.isGoogleSignedIn()) { await signIn(); return; }
    await api.put('/api/user/tracker/' + item.id, { status, notes });
    await refresh();
  };

  const askAi = async () => {
    if (!auth.isGoogleSignedIn()) { await signIn(); return; }
    if (!aiQuestion.trim()) return;
    setAiLoading(true);
    setAiSources([]);
    setAiResearchStatus(null);
    try {
      const res = await fetch('/api/ai-assistant', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: aiQuestion }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI request failed');
      setAiAnswer(data.answer || 'I could not find a confident answer.');
      setAiSources(Array.isArray(data.sources) ? data.sources.filter((source: any) => source?.url) : []);
      setAiResearchStatus(typeof data.researchStatus === 'string' ? data.researchStatus : null);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown AI assistant error';
      setAiAnswer(`EDUKEN AI error: ${message}. Please try again shortly.`);
      setAiSources([]);
      setAiResearchStatus(null);
    } finally {
      setAiLoading(false);
    }
  };

  const matches = useMemo(() => {
    const q = query.toLowerCase();
    return opportunities.filter(x =>
      ((x.title || '') + ' ' + (x.description || '') + ' ' + (x.category || ''))
        .toLowerCase()
        .includes(q)
    );
  }, [opportunities, query]);

  const schoolMatches = useMemo(
    () =>
      admissions
        .filter(x => {
          const text = (
            (x.school || '') +
            ' ' +
            (x.course || '') +
            ' ' +
            (x.details || '')
          ).toLowerCase();
          return (
            (!course || text.includes(course.toLowerCase())) &&
            (!location || text.includes(location.toLowerCase()))
          );
        })
        .slice(0, 8),
    [admissions, course, location]
  );

  return (
    <section className="platform-hub section" id="eduken-platform">
      <div className="section-head">
        <div>
          <span className="kicker">🚀 MY EDUKEN</span>
          <h2>Your student workspace.</h2>
        </div>
        <p>
          Save opportunities, track applications, manage alerts and research
          admissions from one mobile-first platform.
        </p>
        <button
          type="button"
          className="primary"
          aria-label={alerts.some(item => !item.read) ? `Open EDUKEN Alerts, ${alerts.filter(item => !item.read).length} unread` : 'Open EDUKEN Alerts'}
          title="Open EDUKEN Alerts"
          onClick={() => {
            if (!auth.isGoogleSignedIn()) { void signIn(); return; }
            setOpen('alerts');
            void refreshNotifications();
          }}
          style={{ position: 'absolute', top: 12, right: 12, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, padding: '0 14px', borderRadius: 999, zIndex: 2 }}
        >
          <Bell size={18} />
          <span>EDUKEN Alerts</span>
          {alerts.some(item => !item.read) ? (
            <span aria-label={`${alerts.filter(item => !item.read).length} unread alerts`} style={{ position: 'absolute', top: -5, right: -5, minWidth: 19, height: 19, padding: '0 5px', borderRadius: 999, background: '#b42318', color: '#fff', fontSize: 11, fontWeight: 700, lineHeight: '19px', textAlign: 'center' }}>
              {alerts.filter(item => !item.read).length > 99 ? '99+' : alerts.filter(item => !item.read).length}
            </span>
          ) : null}        </button>
        {user ? (
          <p className="student-account-identity" id="student-account-identity">
            Signed in to EDUKEN as <strong>{studentUsername ? '@' + studentUsername : 'Google account'}</strong>
            {!studentUsername ? <> · <a href="/cbt">Create your student username</a></> : null}
          </p>
        ) : null}
      </div>
      {user && browserPushPromptVisible ? (
        <div role="dialog" aria-modal="false" aria-label="Allow EDUKEN notifications" style={{ position: 'fixed', top: 'calc(env(safe-area-inset-top, 0px) + 76px)', left: 12, right: 12, zIndex: 1300, width: 'auto', maxWidth: 760, margin: '0 auto', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '13px 16px', border: '1px solid #cfe1d4', borderRadius: 14, background: '#f1f8f3', boxShadow: '0 12px 32px rgba(16, 48, 31, .18)' }}>
          <div style={{ flex: '1 1 220px' }}>
            <strong style={{ display: 'block', color: '#174c32', marginBottom: 4 }}>📲 Allow EDUKEN to send you notifications?</strong>
            <span style={{ display: 'block', color: '#52675a', fontSize: 13, lineHeight: 1.5 }}>Get important admission updates, scholarships and opportunities, even when the website is closed.</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="secondary" onClick={() => {
              setBrowserPushPromptVisible(false);
              try { window.sessionStorage.setItem('eduken_push_prompt_dismissed', '1'); } catch { /* keep the prompt dismissed in this page session */ }
            }}>Not now</button>
            <button className="primary" type="button" disabled={browserPushBusy || !browserPushReady} onClick={() => void enableBrowserPush()}>
              {browserPushBusy ? 'Please wait…' : browserPushReady ? 'Allow' : 'Preparing…'}
            </button>
          </div>
        </div>
      ) : null}
      {user && browserPushMessage ? <p role="status" aria-live="polite" style={{ margin: '8px 12px 14px', color: '#52675a', fontSize: 13 }}>{browserPushMessage}</p> : null}
      <nav className="student-dashboard-categories" aria-label="Student dashboard categories">
        <a className="student-category-card" href="/cbt">
          <span className="student-category-icon">🎯</span><span><strong>My Learning</strong><small>CBT practice, scores and progress</small></span><span aria-hidden="true">›</span>
        </a>
        <div className="student-category-card">
          <span className="student-category-icon">🎓</span><span><strong>Admissions</strong><small>Find schools and calculate your aggregate</small><span className="student-category-links"><a href="/admissions">Admission guidance</a><a href="/aggregate-calculator">Aggregate calculator</a></span></span>
        </div>
        <div className="student-category-card">
          <span className="student-category-icon">🌱</span><span><strong>My Opportunities</strong><small>Save and follow scholarships, jobs and grants</small><span className="student-category-links"><button type="button" onClick={() => setOpen('saved')}>Saved ({saved.length})</button><button type="button" onClick={() => setOpen('tracker')}>Application tracker ({tracker.length})</button></span></span>
        </div>
        <div className="student-category-card">
          <span className="student-category-icon">👤</span><span><strong>My Account</strong><small>Student username and service wallet</small><span className="student-category-links"><a href="#student-account-identity">Account details</a><button type="button" onClick={() => { if (!auth.isGoogleSignedIn()) { setCustomerSignInOpen(true); return; } setWalletMessage(''); setOpen('wallet'); void refreshWallet(); }}>Wallet</button></span></span>
        </div>
        <a className="student-category-card" href="#student-deliverables-title">
          <span className="student-category-icon">📄</span><span><strong>My Requests & Documents</strong><small>Service requests, results and published files</small></span><span aria-hidden="true">›</span>
        </a>
        <div className="student-category-card">
          <span className="student-category-icon">🔔</span><span><strong>EDUKEN Alerts {alerts.some(item => !item.read) ? <small>({alerts.filter(item => !item.read).length} unread)</small> : null}</strong><small>Your automatic student notification inbox</small><span className="student-category-links"><button type="button" onClick={() => { if (!auth.isGoogleSignedIn()) { void signIn(); return; } setOpen('alerts'); void refreshNotifications(); }}>Open notification centre</button></span></span>
        </div>
      </nav>
      <div className="platform-grid">
        <div className="platform-card">
          <div className="platform-icon">
            <Search size={20} />
          </div>
          <h3>EDUKEN Search</h3>
          <p>Search live opportunities, admissions and updates.</p>
          <div className="platform-input">
            <Search size={15} />
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Scholarship, job, school..."
            />
          </div>
          {query && (
            <div className="platform-results">
              {matches.slice(0, 5).map(item => (
                <button
                  key={item.id}
                  onClick={() =>
                    (window.location.hash =
                      'opportunity/' + encodeURIComponent(makeOpportunitySlug(item)))
                  }
                >
                  <span>{item.category || 'Opportunity'}</span>
                  <b>{item.title}</b>
                </button>
              ))}
              {!matches.length && <small>No matching opportunity.</small>}
            </div>
          )}
        </div>
        <div className="platform-card">
          <div className="platform-icon">
            <Bookmark size={20} />
          </div>
          <h3>Saved Opportunities</h3>
          <p>Keep opportunities you want to revisit.</p>
          {user ? (
            <button className="primary" onClick={() => setOpen('saved')}>
              Open Saved ({saved.length})
            </button>
          ) : (
            <button className="secondary" onClick={signIn}>
              <UserRound size={15} /> Sign in to save
            </button>
          )}
        </div>
        <div className="platform-card">
          <div className="platform-icon">
            <CreditCard size={20} />
          </div>
          <h3>EDUKEN Wallet</h3>
          <p>Keep optional service credit and pay for eligible EDUKEN services without starting a new checkout each time.</p>
          {user ? (
            <>
              <p className="wallet-card-balance">{walletLoading ? 'Loading balance…' : wallet ? 'Balance: ₦' + Number(wallet.balance || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : 'Wallet status unavailable'}</p>
              <button className="primary" onClick={() => { setWalletMessage(''); setOpen('wallet'); void refreshWallet(); }}>Open Wallet</button>
            </>
          ) : (
            <button className="secondary" onClick={() => { setCustomerSignInMessage(''); setCustomerSignInOpen(true); }}><UserRound size={15} /> Sign in to get a wallet</button>
          )}
          {walletMessage && !wallet && user ? <small role="status">{walletMessage}</small> : null}
        </div>
        <div className="platform-card">
          <div className="platform-icon">
            <Target size={20} />
          </div>
          <h3>Application Tracker</h3>
          <p>Track applications from planning through results.</p>
          {user ? (
            <button className="primary" onClick={() => setOpen('tracker')}>
              My Tracker ({tracker.length})
            </button>
          ) : (
            <button className="secondary" onClick={signIn}>
              Sign in to track
            </button>
          )}
        </div>
        <div className="platform-card">
          <div className="platform-icon">
            <Bell size={20} />
          </div>
          <h3>Smart Alerts</h3>
          <p>
            Your EDUKEN inbox is automatic for every registered student. Open the notification centre to review updates and achievements.
          </p>
          <button className="secondary" onClick={() => { if (!auth.isGoogleSignedIn()) { void signIn(); return; } setOpen('alerts'); void refreshNotifications(); }}>
            <Bell size={15} /> Manage alerts
          </button>
        </div>
      </div>

      <div className="platform-wide student-deliverables" aria-labelledby="student-deliverables-title">
        <div className="student-deliverables-heading">
          <span className="kicker"><FileText size={15} /> MY SERVICE DOCUMENTS</span>
          <h3 id="student-deliverables-title">Results and deliverables</h3>
          <p>Download documents that EDUKEN has securely published to your account. Only your own published files are shown.</p>
        </div>
        <div className="student-deliverables-actions">
          <button className="secondary" type="button" onClick={() => void refreshDeliverables()} disabled={deliverablesLoading}>
            <RefreshCw size={15} /> {deliverablesLoading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
        {deliverablesMessage ? <p role="status" aria-live="polite">{deliverablesMessage}</p> : null}
        {deliverablesLoading && !deliverables.length ? <p>Loading your documents…</p> : null}
        {deliverables.map(item => (
          <article className="student-deliverable-row" key={item.id}>
            <div className="student-deliverable-icon"><FileText size={20} /></div>
            <div className="student-deliverable-copy">
              <strong>{item.title}</strong>
              {item.description ? <p>{item.description}</p> : null}
              <small>
                {item.service_requests?.reference_number ? 'Request ' + item.service_requests.reference_number : 'Service request'}
                {item.service_requests?.services?.name ? ' · ' + item.service_requests.services.name : ''}
                {item.published_at ? ' · Published ' + formatNigeriaDate(item.published_at, 'date') : ''}
              </small>
              <small>{item.original_filename} · {Math.max(1, Math.ceil(Number(item.file_size_bytes || 0) / 1024))} KB</small>
            </div>
            <button className="secondary" type="button" onClick={() => void downloadDeliverable(item)} aria-label={'Download ' + item.title}>
              <Download size={15} /> Download
            </button>
          </article>
        ))}
      </div>

      <div className="platform-wide finder-box">
        <div>
          <span className="kicker">🎓 ADMISSION FINDER</span>
          <h3>Research schools and courses.</h3>
          <p>Guidance only — never a guaranteed admission predictor.</p>
        </div>
        <div className="finder-inputs">
          <input
            placeholder="Course / keyword"
            value={course}
            onChange={e => setCourse(e.target.value)}
          />
          <input
            placeholder="Location / state"
            value={location}
            onChange={e => setLocation(e.target.value)}
          />
          <input
            placeholder="JAMB score"
            value={jamb}
            onChange={e => setJamb(e.target.value)}
          />
        </div>
        <div className="finder-results">
          {schoolMatches.length ? (
            schoolMatches.map(x => (
              <div key={x.id}>
                <b>{x.school}</b>
                <span>
                  {x.course || 'Admission information'}
                  {jamb ? ' • JAMB: ' + jamb : ''}
                </span>
              </div>
            ))
          ) : (
            <small>No matching published admission records yet.</small>
          )}
        </div>
      </div>

      <div className="platform-wide ai-panel">
        <div>
          <span className="kicker">ASK EDUKEN</span>
          <h3>Need help understanding what is published?</h3>
          <p>
            Use the AI Assistant as a guide to EDUKEN's current content. It does
            not guarantee admission or invent facts.
          </p>
        </div>
        <div className="platform-input">
          <input
            value={aiQuestion}
            onChange={e => setAiQuestion(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && askAi()}
            placeholder="Ask about an EDUKEN update..."
          />
          <button className="primary" onClick={askAi}>
            {aiLoading ? '…' : 'Ask EDUKEN'}
          </button>
        </div>
        {aiAnswer && (          <div className="ai-answer">
            {aiResearchStatus && aiResearchStatus !== 'completed' && aiResearchStatus !== 'not_needed' && (
              <div role="status" style={{ padding: '10px 12px', marginBottom: 12, borderRadius: 8, background: '#fff4df', color: '#744b00', fontSize: 13, lineHeight: 1.5 }}>
                ⚠️ Live web research could not be completed for this answer. Current deadlines, availability and requirements may not be verified; check the official source before acting.
              </div>
            )}
            {aiResearchStatus === 'completed' && (
              <div role="status" style={{ padding: '8px 12px', marginBottom: 12, borderRadius: 8, background: '#e8f7ee', color: '#17633a', fontSize: 13 }}>
                ✓ Live web research completed. Relevant sources are listed below.
              </div>
            )}
            <AiFormattedAnswer text={aiAnswer} />
            {aiSources.length > 0 && (
              <div className="ai-sources" style={{ marginTop: 14 }}>
                <strong>Sources checked</strong>
                <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
                  {[...new Set(aiSources.map((source) => {
                    try {
                      return new URL(source.url).hostname.replace(/^www\./, '');
                    } catch {
                      return '';
                    }
                  }).filter(Boolean))].slice(0, 5).map((sourceName) => (
                    <li key={sourceName} style={{ marginBottom: 6 }}>{sourceName}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {customerSignInOpen && (
        <div role="presentation" onClick={event => { if (event.target === event.currentTarget) setCustomerSignInOpen(false); }} style={{ position: 'fixed', inset: 0, zIndex: 1200, background: 'rgba(7, 20, 38, .72)', display: 'grid', placeItems: 'center', padding: 16 }}>
          <section className="login-dialog" role="dialog" aria-modal="true" aria-labelledby="customer-signin-title" style={{ width: '100%', maxWidth: 440 }}>
            <button className="login-close" type="button" aria-label="Close customer sign-in" onClick={() => setCustomerSignInOpen(false)}>×</button>
            <span className="kicker">YOUR EDUKEN ACCOUNT</span>
            <h2 id="customer-signin-title">Sign in to EDUKEN</h2>
            <p>Use the same Google account across EDUKEN CONSULT and CBT. Your student username and learning progress stay connected to this account.</p>
            <button
              className="customer-google-signin"
              type="button"
              onClick={() => { setCustomerSignInMessage(''); void signIn(); }}
            >
              <span className="customer-google-mark" aria-hidden="true">G</span>
              Continue with Google
            </button>
            {customerSignInMessage ? <p className="make-payments-message" role="alert">{customerSignInMessage}</p> : null}
          </section>
        </div>
      )}

      {open === 'wallet' && (
        <Drawer title="EDUKEN Wallet" close={() => setOpen('')}>
          <div className="drawer-list">
            <div className="platform-wide">
              <span className="kicker">AVAILABLE BALANCE</span>
              <h2>₦{Number(wallet?.balance || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</h2>
              <p>Wallet funds are currently intended for eligible EDUKEN services only. Withdrawals are not enabled.</p>
            </div>
            <form className="service-request-form" onSubmit={startWalletDeposit}>
              <label className="service-request-field" htmlFor="wallet-deposit-amount">
                <span>Add funds (NGN)</span>
                <input id="wallet-deposit-amount" type="number" min="100" max="500000" step="1" required disabled={walletAction || Boolean(walletDepositKey) || Boolean(walletTransferKey)} value={walletAmount} onChange={event => setWalletAmount(event.target.value)} />
              </label>
              <p className="make-payments-security">Deposits are credited only after EDUKEN verifies a successful Flutterwave payment. Do not share your card PIN or banking password.</p>
              {walletDepositKey ? <small>Keep this checkout attempt unchanged until payment is confirmed. If initialization is uncertain, contact support before retrying.</small> : null}
              {walletTransferKey && !walletTransferInfo ? <small>Keep this bank-transfer attempt unchanged while details are being checked. Do not start another attempt.</small> : null}
              {walletMessage ? <p className="make-payments-message" role="status" aria-live="polite">{walletMessage}</p> : null}
              {walletTransferInfo ? (
                <div className="platform-wide" style={{ marginTop: 12, padding: 14, border: '1px solid #cbded2', borderRadius: 12 }}>
                  <strong>Flutterwave bank transfer</strong>
                  <p>Bank: <b>{walletTransferInfo.bankName}</b></p>
                  <p>Account name: <b>{walletTransferInfo.accountName || 'EDUKEN WALLET TOPUP (confirm this name in your banking app before transferring)'}</b></p>
                  <p>Account number: <b>{walletTransferInfo.accountNumber}</b></p>
                  <p>Transfer exactly: <b>₦{walletTransferInfo.amount.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b></p>
                  {walletTransferInfo.expiresAt ? (
                    <div role="timer" aria-live="off" style={{ margin: '12px 0', padding: '10px 12px', borderRadius: 10, background: walletTransferCountdown === 'Expired' ? '#fff0f0' : '#eef8f1', color: walletTransferCountdown === 'Expired' ? '#9b1c1c' : '#14532d' }}>
                      <span style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>Time remaining</span>
                      <strong style={{ fontSize: 24, fontVariantNumeric: 'tabular-nums' }}>{walletTransferCountdown ?? 'Checking expiry…'}</strong>
                      <small style={{ display: 'block', marginTop: 4 }}>Expires: {formatNigeriaDate(walletTransferInfo.expiresAt)}</small>
                    </div>
                  ) : <p><b>Expiry time was not supplied by the bank. Confirm validity before transferring.</b></p>}
                  <p>Reference: <b>{walletTransferInfo.reference}</b></p>                  <small>Do not transfer after expiry. Your wallet balance updates only after verified confirmation; bank transfers may take a few minutes.</small>
                </div>
              ) : null}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {walletTransferInfo ? (
                  <button
                    className="primary"
                    type="button"
                    disabled={walletAction}
                    onClick={() => {
                      setWalletTransferInfo(null);
                      setWalletTransferKey('');
                      setWalletMessage('Switching to Flutterwave card checkout. Do not transfer to the previous bank details.');
                      void startWalletDeposit();
                    }}
                  >
                    {walletAction ? 'Preparing…' : 'Switch to card payment'}
                  </button>
                ) : null}
                <button className="primary" type="submit" disabled={walletAction || Boolean(walletTransferKey)}>{walletAction ? 'Preparing…' : 'Pay with Flutterwave checkout'}</button>
                <button className="primary" type="button" disabled={walletAction || Boolean(walletDepositKey) || Boolean(walletTransferKey)} onClick={() => void startWalletTransfer()}>{walletAction ? 'Preparing…' : 'Get bank-transfer details'}</button>
              </div>
            </form>
            <div>
              <h4>Recent transactions</h4>
              {walletLoading ? <p>Loading wallet history…</p> : walletTransactions.length ? (
                walletTransactions.map(transaction => {
                  const isCredit = transaction.transaction_type === 'deposit' || transaction.transaction_type === 'refund';
                  const label = transaction.transaction_type === 'deposit' ? 'Wallet deposit' : transaction.transaction_type === 'refund' ? 'Refund' : 'Service payment';
                  return (
                    <div className="drawer-item" key={transaction.id}>
                      <div>
                        <b>{label}</b>
                        <small>{transaction.description || formatNigeriaDate(transaction.created_at)}</small>
                        <small>{formatNigeriaDate(transaction.created_at)}</small>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <b>{isCredit ? '+' : '−'}₦{Number(transaction.amount || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b>
                        <small>Balance: ₦{Number(transaction.balance_after || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</small>
                      </div>
                    </div>
                  );
                })
              ) : <div className="empty">No wallet transactions yet.</div>}
            </div>
          </div>
        </Drawer>
      )}

      {open === 'saved' && (
        <Drawer title="Saved Opportunities" close={() => setOpen('')}>
          <div className="drawer-list">
            {saved.length ? (
              saved.map(x => (
                <div className="drawer-item" key={x.id}>
                  <div>
                    <b>{x.title}</b>
                    <small>Saved opportunity</small>
                  </div>
                  <a
                    className="secondary"
                    href={
                      '#opportunity/' +
                      encodeURIComponent(x.slug || x.opportunityId)
                    }
                  >
                    Open
                  </a>
                  <button
                    className="icon-button"
                    onClick={() =>
                      save({
                        id: x.opportunityId,
                        title: x.title,
                        slug: x.slug,
                      })
                    }
                  >
                    <X size={15} />
                  </button>
                </div>
              ))
            ) : (
              <div className="empty">No saved opportunities yet.</div>
            )}
          </div>
        </Drawer>
      )}

      {open === 'tracker' && (
        <Drawer title="Application Tracker" close={() => setOpen('')}>
          <div className="drawer-list">
            {tracker.length ? (
              tracker.map(x => (
                <div className="tracker-row" key={x.id}>
                  <b>{x.title}</b>
                  <small>
                    {x.deadline
                      ? 'Deadline: ' + x.deadline
                      : 'Deadline not specified'}
                  </small>
                  <select
                    value={x.status}
                    onChange={e =>
                      updateTracker(x, e.target.value, x.notes || '')
                    }
                  >
                    {STATUSES.map(s => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                  <textarea
                    defaultValue={x.notes || ''}
                    placeholder="Notes"
                    onBlur={e => updateTracker(x, x.status, e.target.value)}
                  />
                </div>
              ))
            ) : (
              <div className="empty">No applications tracked yet.</div>
            )}
          </div>
        </Drawer>
      )}

      {open === 'alerts' && (
        <Drawer title="EDUKEN Alerts" variant="alerts" close={() => setOpen('')}>
          <div className="eduken-alerts-hero">
            <div className="eduken-alerts-hero-icon"><Bell size={22} /></div>
            <div>
              <span className="eduken-alerts-eyebrow">YOUR STUDENT UPDATE CENTRE</span>
              <h2>Stay informed. Stay ahead.</h2>
              <p>Important announcements, admission updates and your EDUKEN achievements — all in one place.</p>
            </div>
            <div className="eduken-alerts-count"><strong>{alerts.filter(item => !item.read).length}</strong><span>unread</span></div>
          </div>
          <div className="eduken-alerts-toolbar">
            <div><h3>Your notifications</h3><p>Updates selected for your EDUKEN account</p></div>
            <button type="button" className="eduken-alerts-mark" onClick={() => void markRead()} disabled={!alerts.some(item => !item.read)}><Check size={14} /> Mark all read</button>
          </div>
          <div className="eduken-alerts-filters" aria-label="Filter notifications">
            {['all', 'admissions', 'scholarships', 'jobs', 'updates', 'achievements'].map(filter => (
              <button key={filter} type="button" className={notificationFilter === filter ? 'active' : ''} aria-pressed={notificationFilter === filter} onClick={() => setNotificationFilter(filter)}>
                {filter === 'all' ? 'All updates' : filter === 'achievements' ? '🏆 Achievements' : filter[0].toUpperCase() + filter.slice(1)}
              </button>
            ))}
          </div>
          <div className="eduken-alerts-feed" aria-live="polite">
            {alerts.filter(item => {
              if (notificationFilter === 'all') return true;
              const category = String(item.category || '').toLowerCase();
              if (notificationFilter === 'achievements') return /achievement|certificate|cbt|award/.test(category + ' ' + String(item.title || ''));
              if (notificationFilter === 'scholarships') return /scholarship|grant|fellowship/.test(category);
              if (notificationFilter === 'jobs') return /job|internship|career/.test(category);
              if (notificationFilter === 'updates') return /update|news|announcement/.test(category);
              return category.includes(notificationFilter);
            }).length ? alerts.filter(item => {
              if (notificationFilter === 'all') return true;
              const category = String(item.category || '').toLowerCase();
              if (notificationFilter === 'achievements') return /achievement|certificate|cbt|award/.test(category + ' ' + String(item.title || ''));
              if (notificationFilter === 'scholarships') return /scholarship|grant|fellowship/.test(category);
              if (notificationFilter === 'jobs') return /job|internship|career/.test(category);
              if (notificationFilter === 'updates') return /update|news|announcement/.test(category);
              return category.includes(notificationFilter);
            }).map(item => (
              <button type="button" className={'eduken-alert-card ' + (item.read ? 'is-read' : 'is-unread')} key={item.id} onClick={() => {
                void markRead(item.id).then(() => {
                  const destination = typeof item.url === 'string' && item.url.startsWith('/') && !item.url.startsWith('//') ? item.url : '';
                  if (destination) window.location.assign(destination);
                });
              }}>
                <span className="eduken-alert-card-icon">{/achievement|certificate|award|cbt/i.test(String(item.category || '') + ' ' + String(item.title || '')) ? '🏆' : /admission/i.test(String(item.category || '')) ? '🎓' : /scholarship|grant|fellowship/i.test(String(item.category || '')) ? '🎁' : /job|internship/i.test(String(item.category || '')) ? '💼' : '📢'}</span>
                <span className="eduken-alert-card-copy">
                  <span className="eduken-alert-card-meta">{String(item.category || 'EDUKEN UPDATE').replace(/[_-]+/g, ' ').toUpperCase()}</span>
                  <strong>{item.title}</strong><span className="eduken-alert-card-body">{item.body}</span>
                  {item.created_at ? <small>{formatNigeriaDate(item.created_at)}</small> : null}
                </span>
                {!item.read ? <span className="eduken-alert-new">NEW</span> : null}
              </button>
            )) : <div className="eduken-alerts-empty"><span>🔔</span><strong>You're all caught up</strong><p>No notifications in this category right now. New EDUKEN updates will appear here.</p></div>}
          </div>
          <details className="eduken-alerts-settings">
            <summary><span>⚙️ Notification settings</span><small>Phone alerts and topic preferences</small></summary>
            <div className="eduken-alerts-settings-content">
              <p className="eduken-alerts-push-card">Browser notifications are requested from the single Allow prompt at the top of the page. Your EDUKEN inbox works automatically either way.</p>
              <h4>Topics you follow</h4>
              {TOPICS.map(topic => {
                const enabled = topics.includes(topic);
                return <button type="button" role="switch" aria-checked={enabled} aria-label={topic + ' notifications'} className={'topic-row topic-switch-row ' + (enabled ? 'active' : '')} key={topic} onClick={() => void toggleTopic(topic)}>
                  <span className="topic-switch-label">{topic}</span><span className="topic-switch-state"><span className="topic-switch-track" aria-hidden="true"><span className="topic-switch-thumb" /></span><b>{enabled ? 'ON' : 'OFF'}</b></span>
                </button>;
              })}
            </div>
          </details>
        </Drawer>
      )}
    </section>
  );
}

function Drawer({
  title,
  close,
  children,
  variant,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
  variant?: 'alerts';
}) {
  return (
    <div className="drawer-backdrop" onClick={close}>
      <aside className={variant === 'alerts' ? 'drawer eduken-alerts-drawer' : 'drawer'} onClick={e => e.stopPropagation()}>
        <header>
          <div>
            <span className="kicker">EDUKEN CONSULT</span>
            <h3>{title}</h3>
          </div>
          <button className="icon-button" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </aside>
    </div>
  );
}