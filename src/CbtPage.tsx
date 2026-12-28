import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Award, BookOpen, Calculator, CheckCircle2, Clock3, Crown, Flag, GraduationCap, Menu, RotateCcw, ShieldCheck, Target, X } from 'lucide-react';
import './cbt.css';
import { api } from './lib/api';
import StudentArena from './StudentArena';
import CbtIdentityGate from './CbtIdentityGate';
import WoundsToWingsReader from './WoundsToWingsReader';
import { CBT_SUBJECT_PAGES } from './lib/cbt-subject-pages';

type Question = { id: string | number; subject: string; prompt: string; options: string[]; answer: number; explanation: string };

const QUESTIONS: Question[] = [
  { id: 1, subject: 'Use of English', prompt: 'Choose the word nearest in meaning to “diligent”.', options: ['Careless', 'Hardworking', 'Impatient', 'Uncertain'], answer: 1, explanation: 'Diligent means careful and hardworking.' },
  { id: 2, subject: 'Use of English', prompt: 'Choose the correctly punctuated sentence.', options: ['However I stayed at home.', 'However, I stayed at home.', 'However I, stayed at home.', 'However; I stayed, at home.'], answer: 1, explanation: 'A conjunctive adverb at the beginning of a sentence is commonly followed by a comma.' },
  { id: 3, subject: 'Mathematics', prompt: 'If 3x − 5 = 16, what is x?', options: ['5', '6', '7', '8'], answer: 2, explanation: 'Add 5 to both sides: 3x = 21. Divide by 3, so x = 7.' },
  { id: 4, subject: 'Mathematics', prompt: 'Find 15% of 240.', options: ['24', '30', '36', '40'], answer: 2, explanation: '0.15 × 240 = 36.' },
  { id: 5, subject: 'Biology', prompt: 'Which cell structure is primarily responsible for aerobic respiration?', options: ['Ribosome', 'Mitochondrion', 'Golgi apparatus', 'Cell wall'], answer: 1, explanation: 'Mitochondria are the main site of aerobic respiration in eukaryotic cells.' },
  { id: 6, subject: 'Biology', prompt: 'The basic structural and functional unit of life is the…', options: ['Tissue', 'Organ', 'Cell', 'System'], answer: 2, explanation: 'The cell is the basic structural and functional unit of living organisms.' },
  { id: 7, subject: 'Chemistry', prompt: 'What is the chemical symbol for sodium?', options: ['So', 'S', 'Na', 'N'], answer: 2, explanation: 'Sodium has the chemical symbol Na, from the Latin name natrium.' },
  { id: 8, subject: 'Chemistry', prompt: 'A solution with a pH of 3 is best described as…', options: ['Acidic', 'Neutral', 'Alkaline', 'A metal'], answer: 0, explanation: 'A pH below 7 indicates an acidic solution.' },
  { id: 9, subject: 'Physics', prompt: 'What is the SI unit of force?', options: ['Joule', 'Watt', 'Newton', 'Pascal'], answer: 2, explanation: 'Force is measured in newtons (N).' },
  { id: 10, subject: 'Physics', prompt: 'A car travels 100 metres in 5 seconds. What is its average speed?', options: ['10 m/s', '20 m/s', '25 m/s', '50 m/s'], answer: 1, explanation: 'Average speed = distance ÷ time = 100 ÷ 5 = 20 m/s.' },
  { id: 11, subject: 'Government', prompt: 'The principle of separation of powers is commonly associated with…', options: ['Montesquieu', 'Karl Marx', 'Adam Smith', 'Thomas Hobbes'], answer: 0, explanation: 'Montesquieu is strongly associated with the modern formulation of separation of powers.' },
  { id: 12, subject: 'Government', prompt: 'In a democracy, political authority ultimately derives from…', options: ['The military', 'The electorate', 'The judiciary alone', 'Traditional rulers alone'], answer: 1, explanation: 'Democratic authority is grounded in the people, expressed through constitutional processes such as elections.' },
  { id: 13, subject: 'Economics', prompt: 'The basic economic problem arises mainly because resources are…', options: ['Unlimited', 'Scarce relative to wants', 'Always free', 'Never useful'], answer: 1, explanation: 'Scarcity means available resources are limited relative to human wants.' },
  { id: 14, subject: 'Economics', prompt: 'The next best alternative forgone when a choice is made is called…', options: ['Fixed cost', 'Profit', 'Opportunity cost', 'Revenue'], answer: 2, explanation: 'Opportunity cost is the value of the next best alternative forgone.' },
  { id: 15, subject: 'Literature in English', prompt: 'A comparison using “like” or “as” is known as…', options: ['Metaphor', 'Simile', 'Irony', 'Onomatopoeia'], answer: 1, explanation: 'A simile compares two things using words such as “like” or “as”.' },
  { id: 16, subject: 'Literature in English', prompt: 'The main character in a literary work is usually called the…', options: ['Antagonist', 'Narrator', 'Protagonist', 'Audience'], answer: 2, explanation: 'The protagonist is the central character in a story or drama.' },
];

const SUBJECTS = [
  { name: 'Use of English', label: 'Use of English', short: 'ENG', detail: 'Comprehension, vocabulary and grammar', icon: 'A' },
  { name: 'Mathematics', label: 'Mathematics', short: 'MTH', detail: 'Numbers, algebra and problem solving', icon: '÷' },
  { name: 'Biology', label: 'Biology', short: 'BIO', detail: 'Cells, organisms and life processes', icon: '◉' },
  { name: 'Chemistry', label: 'Chemistry', short: 'CHM', detail: 'Matter, reactions and calculations', icon: '⚗' },
  { name: 'Physics', label: 'Physics', short: 'PHY', detail: 'Motion, energy and measurement', icon: '∿' },
  { name: 'Government', label: 'Government', short: 'GOV', detail: 'Political systems and institutions', icon: '§' },
  { name: 'Economics', label: 'Economics', short: 'ECO', detail: 'Scarcity, markets and choices', icon: '₦' },
  { name: 'Literature in English', label: 'Literature in English', short: 'LIT', detail: 'Literary forms and techniques', icon: '✦' },
  { name: 'Christian Religious Studies', label: 'Christian Religious Studies (CRS)', short: 'CRS', detail: 'Biblical knowledge, Christian beliefs and teachings', icon: '✝' },
  { name: 'Commerce', label: 'Commerce', short: 'COM', detail: 'Trade, business, finance and marketing', icon: '▤' },
  { name: 'Principles of Accounts', label: 'Financial Accounting (Principles of Accounts)', short: 'POA', detail: 'Bookkeeping, financial statements and accounting principles', icon: '₦' },
];

type Attempt = { date: string; mode: string; activityType: 'standard' | 'daily'; subject: string; score: number; total: number };

export default function CbtPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [publishedQuestions, setPublishedQuestions] = useState<Question[] | null>(null);
  const [questionLoadError, setQuestionLoadError] = useState(false);
  const requestedSubject = new URLSearchParams(window.location.search).get('subject')?.trim().toLowerCase();
  const initialSubject = SUBJECTS.find((subject) => subject.name.toLowerCase() === requestedSubject)?.name || 'Use of English';
  const [selectedSubject, setSelectedSubject] = useState(initialSubject);
  const [mode, setMode] = useState<'practice' | 'mock'>('practice');
  const [activityType, setActivityType] = useState<'standard' | 'daily'>('standard');
  const [practiceQuestionCount, setPracticeQuestionCount] = useState(40);
  const [dailyPracticeQuestionCount, setDailyPracticeQuestionCount] = useState(10);
  const [mockQuestionCount, setMockQuestionCount] = useState(40);
  const [mockSubjects, setMockSubjects] = useState<string[]>(['Biology', 'Chemistry', 'Physics']);
  const [started, setStarted] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flagged, setFlagged] = useState<Array<string | number>>([]);
  const [sessionQuestions, setSessionQuestions] = useState<Question[]>([]);
  const [attemptToken, setAttemptToken] = useState<string | null>(null);
  const [serverResult, setServerResult] = useState<any>(null);
  const [localFallbackSession, setLocalFallbackSession] = useState(false);
  const [starting, setStarting] = useState(false);
  const startLockRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [startError, setStartError] = useState('');
  const [studentUsername, setStudentUsername] = useState('');
  const handleIdentityReady = useCallback((profile: { username: string } | null) => {
    setStudentUsername(profile?.username || '');
  }, []);
  const [submitError, setSubmitError] = useState('');
  const finishRef = useRef<() => void>(() => {});
  const autoSubmitRetriesRef = useRef(0);
  const autoSubmitRetryTimerRef = useRef<number | null>(null);
  // Use an absolute deadline so background tabs or a throttled mobile browser cannot pause exam time.
  const deadlineRef = useRef<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [calcDisplay, setCalcDisplay] = useState('0');
  const [calcStored, setCalcStored] = useState<number | null>(null);
  const [calcOperator, setCalcOperator] = useState<string | null>(null);
  const [calcReset, setCalcReset] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('unclear_question');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSending, setReportSending] = useState(false);
  const [reportMessage, setReportMessage] = useState('');
  const [reportError, setReportError] = useState('');

  const submitQuestionReport = async () => {
    if (!question || !studentUsername || localFallbackSession || reportSending) return;
    setReportSending(true); setReportError(''); setReportMessage('');
    try {
      await api.edgeFunction('eduken-cbt-reports', 'POST', {
        question_id: String(question.id), subject: question.subject, question_text: question.prompt,
        options: question.options, selected_option: answers[String(question.id)] ?? null,
        reason: reportReason, details: reportDetails, student_username: studentUsername,
        attempt_token: attemptToken,
      });
      setReportMessage('Thank you. Your report has been sent to the EDUKEN review team.');
      setReportDetails('');
    } catch (error) {
      setReportError(error instanceof Error ? error.message : 'Your report could not be sent. Please try again.');
    } finally { setReportSending(false); }
  };

  const calculatorNumber = () => Number(calcDisplay);
  const calculatorDigit = (digit: string) => {
    if (calcReset || calcDisplay === '0' || calcDisplay === 'Error') {
      setCalcDisplay(digit);
    } else if (calcDisplay.length < 16) {
      setCalcDisplay(calcDisplay + digit);
    }
    setCalcReset(false);
  };
  const calculatorDecimal = () => {
    if (calcReset || calcDisplay === 'Error') {
      setCalcDisplay('0.');
      setCalcReset(false);
    } else if (!calcDisplay.includes('.')) {
      setCalcDisplay(calcDisplay + '.');
    }
  };
  const calculatorClear = () => {
    setCalcDisplay('0');
    setCalcStored(null);
    setCalcOperator(null);
    setCalcReset(false);
  };
  const calculatorBackspace = () => {
    if (calcReset || calcDisplay === 'Error' || calcDisplay.length <= 1 || (calcDisplay.length === 2 && calcDisplay.startsWith('-'))) {
      setCalcDisplay('0');
    } else {
      setCalcDisplay(calcDisplay.slice(0, -1));
    }
    setCalcReset(false);
  };
  const calculatorFormat = (value: number) => {
    if (!Number.isFinite(value)) return 'Error';
    return String(Number(value.toPrecision(10)));
  };
  const calculatorApplyOperator = (operator: string) => {
    const currentValue = calculatorNumber();
    if (!Number.isFinite(currentValue)) return;
    if (calcStored !== null && calcOperator && !calcReset) {
      const result = calcOperator === '+' ? calcStored + currentValue
        : calcOperator === '−' ? calcStored - currentValue
        : calcOperator === '×' ? calcStored * currentValue
        : currentValue === 0 ? NaN : calcStored / currentValue;
      const formatted = calculatorFormat(result);
      setCalcDisplay(formatted);
      setCalcStored(formatted === 'Error' ? null : Number(formatted));
    } else {
      setCalcStored(currentValue);
    }
    setCalcOperator(operator);
    setCalcReset(true);
  };
  const calculatorEquals = () => {
    if (calcStored === null || !calcOperator) return;
    const currentValue = calculatorNumber();
    const result = calcOperator === '+' ? calcStored + currentValue
      : calcOperator === '−' ? calcStored - currentValue
      : calcOperator === '×' ? calcStored * currentValue
      : currentValue === 0 ? NaN : calcStored / currentValue;
    setCalcDisplay(calculatorFormat(result));
    setCalcStored(null);
    setCalcOperator(null);
    setCalcReset(true);
  };
  const calculatorUnary = (operation: 'sqrt' | 'square' | 'percent' | 'sign') => {
    const value = calculatorNumber();
    const result = operation === 'sqrt' ? (value < 0 ? NaN : Math.sqrt(value))
      : operation === 'square' ? value * value
      : operation === 'percent' ? value / 100
      : value * -1;
    setCalcDisplay(calculatorFormat(result));
    setCalcReset(true);
  };

  useEffect(() => {
    let active = true;
    api.get('/api/cbt/questions')
      .then((result) => {
        if (!active) return;
        const rows = Array.isArray(result.data?.items) ? result.data.items : [];
        const mapped: Question[] = rows.map((row: any, index: number) => ({
          id: String(row.id || index + 1),
          subject: String(row.subject || ''),
          prompt: String(row.question_text || ''),
          options: ['A', 'B', 'C', 'D'].map(key => String(row.options?.[key] || '')),
          answer: -1,
          explanation: '',
        })).filter((question: Question) => question.subject && question.prompt && question.options.every(Boolean));
        if (mapped.length === 0) {
          // An empty published bank is not a usable server-backed student experience.
          // Keep original questions available as clearly labelled local practice until
          // an administrator publishes reviewed questions.
          setPublishedQuestions(QUESTIONS);
          setQuestionLoadError(true);
          return;
        }
        setPublishedQuestions(mapped);
      })
      .catch(() => {
        if (!active) return;
        // Keep the original sample set available when the question API cannot be reached.
        setPublishedQuestions(QUESTIONS);
        setQuestionLoadError(true);
      });
    return () => { active = false; };
  }, []);

  const questionPool = publishedQuestions ?? [];
  // The list endpoint is paginated; the server start endpoint is authoritative for subject availability.
  const canStartSelectedSubject = questionLoadError
    ? questionPool.filter(question => question.subject === selectedSubject).length >= practiceQuestionCount
    : questionPool.length > 0;
  const canStartDailyPractice = questionLoadError
    ? questionPool.filter(question => question.subject === selectedSubject).length >= dailyPracticeQuestionCount
    : questionPool.length > 0;
  const poolForSelection = useMemo(
    () => mode === 'mock' ? questionPool : questionPool.filter(question => question.subject === selectedSubject),
    [mode, selectedSubject, questionPool]
  );
  const activeQuestions = sessionQuestions.length ? sessionQuestions : poolForSelection;
  const question = activeQuestions[current];
  const calculatorAllowed = Boolean(question && ['Mathematics', 'Physics', 'Chemistry', 'Economics'].includes(question.subject));
  const correctCount = serverResult ? Number(serverResult.score || 0) : activeQuestions.filter(item => item.answer >= 0 && answers[String(item.id)] === item.answer).length;
  const answeredCount = activeQuestions.filter(item => answers[String(item.id)] !== undefined).length;
  const percent = serverResult ? Number(serverResult.percent || 0) : activeQuestions.length ? Math.round((correctCount / activeQuestions.length) * 100) : 0;

  useEffect(() => {
    if (!calculatorAllowed) setCalculatorOpen(false);
  }, [calculatorAllowed]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('eduken-cbt-attempts-v1');
      if (saved) setAttempts(JSON.parse(saved).slice(0, 5));
    } catch { /* Practice remains available if local storage is blocked. */ }
    let active = true;
    api.get('/api/cbt/attempts').then((result) => {
      if (!active || !Array.isArray(result.data?.items)) return;
      const remote: Attempt[] = result.data.items.map((item: any) => ({
        date: String(item.submitted_at || ''),
        mode: String(item.mode || 'practice'),
        activityType: item.activity_type === 'daily' ? 'daily' : 'standard',
        subject: String(item.subject || ''),
        score: Number(item.score || 0),
        total: Number(item.total || 0),
      }));
      setAttempts(previous => {
        const combined = [...remote, ...previous].filter((item, index, all) =>
          all.findIndex(other => other.date === item.date && other.mode === item.mode && other.subject === item.subject && other.score === item.score && other.total === item.total) === index
        );
        return combined.slice(0, 10);
      });
    }).catch(() => { /* Signed-out practice keeps browser-local history. */ });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!started || submitted) return;
    let timer: number | undefined;
    const updateRemaining = () => {
      const deadline = deadlineRef.current;
      if (deadline === null) return;
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(previous => previous === remaining ? previous : remaining);
      if (remaining === 0 && timer !== undefined) window.clearInterval(timer);
    };
    // The deadline is absolute, so a one-second tick keeps the display accurate without
    // waking React four times per second on lower-memory Android devices.
    timer = window.setInterval(updateRemaining, 1000);
    document.addEventListener('visibilitychange', updateRemaining);
    updateRemaining();
    return () => {
      if (timer !== undefined) window.clearInterval(timer);
      document.removeEventListener('visibilitychange', updateRemaining);
    };
  }, [started, submitted]);

  useEffect(() => {
    if (started && !submitted && secondsLeft === 0) finishRef.current();
  }, [secondsLeft, started, submitted]);

  useEffect(() => () => {
    if (autoSubmitRetryTimerRef.current !== null) window.clearTimeout(autoSubmitRetryTimerRef.current);
  }, []);

  useEffect(() => {
    if (!submitted || activeQuestions.length === 0) return;
    const result: Attempt = {
      date: String(serverResult?.submittedAt || new Date().toISOString()),
      mode,
      activityType,
      subject: mode === 'mock' ? 'Mixed mock' : selectedSubject,
      score: correctCount,
      total: activeQuestions.length,
    };
    setAttempts(previous => {
      const next = [result, ...previous].slice(0, 10);
      try { window.localStorage.setItem('eduken-cbt-attempts-v1', JSON.stringify(next)); } catch { /* Optional history. */ }
      return next;
    });
    // The server already persisted and graded authenticated/guest attempt sessions. Browser history remains a convenience.
  // Save exactly once for each submitted session.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submitted]);

  const begin = async (nextMode: 'practice' | 'mock', subject = selectedSubject, requestedCount = (nextMode === 'mock' ? mockQuestionCount : practiceQuestionCount), nextActivityType: 'standard' | 'daily' = 'standard') => {
    // Ignore rapid repeat taps while the first start request is still in flight.
    if (startLockRef.current) return;
    startLockRef.current = true;
    if (!studentUsername) { setStartError('Sign in with Google and choose your one free EDUKEN username before starting any CBT activity.'); startLockRef.current = false; return; }
    setStarting(true);
    setStartError('');
    setSubmitError('');
    autoSubmitRetriesRef.current = 0;
    if (autoSubmitRetryTimerRef.current !== null) {
      window.clearTimeout(autoSubmitRetryTimerRef.current);
      autoSubmitRetryTimerRef.current = null;
    }
    setMode(nextMode);
    setActivityType(nextActivityType);
    setSelectedSubject(subject);
    setAnswers({});
    setFlagged([]);
    setCurrent(0);
    setSubmitted(false);
    setStarted(false);
    setSessionQuestions([]);
    setAttemptToken(null);
    setServerResult(null);
    setLocalFallbackSession(false);

    let nextQuestions: Question[] = [];
    let durationSeconds = requestedCount * 40;
    let serverDeadline: number | null = null;
    if (questionLoadError) {
      nextQuestions = (nextMode === 'mock' ? QUESTIONS.filter(question => ['Use of English', ...mockSubjects].includes(question.subject)) : QUESTIONS.filter(question => question.subject === subject)).slice(0, requestedCount);
      if (nextQuestions.length < requestedCount) {
        setStartError(`Only ${nextQuestions.length} local sample questions are available for this selection; ${requestedCount} were requested. Please try again when enough reviewed questions are available.`);
        startLockRef.current = false;
        setStarting(false);
        return;
      }
      setLocalFallbackSession(true);
    } else {
      try {
        const response = await api.post('/api/cbt/start', { mode: nextMode, activityType: nextActivityType, subject, questionCount: requestedCount, subjectCombination: nextMode === 'mock' ? mockSubjects : undefined });
        const data = response.data || {};
        if (!Array.isArray(data.questions) || !data.questions.length || typeof data.attemptToken !== 'string') {
          throw new Error('No published questions are available for this selection yet.');
        }
        nextQuestions = data.questions.map((row: any, index: number) => ({
          id: String(row.id || index + 1),
          subject: String(row.subject || subject),
          prompt: String(row.prompt || ''),
          options: Array.isArray(row.options) ? row.options.map((option: unknown) => String(option)) : [],
          answer: -1,
          explanation: '',
        })).filter((item: Question) => item.prompt && item.options.length === 4 && item.options.every(Boolean));
        if (!nextQuestions.length) throw new Error('The question set could not be prepared. Please try again.');
        if (nextQuestions.length !== requestedCount) {
          throw new Error(`The question service returned ${nextQuestions.length} questions, but ${requestedCount} were requested. Please try again or choose a count the question bank can supply.`);
        }
        setAttemptToken(data.attemptToken);
        durationSeconds = Number(data.durationSeconds) || durationSeconds;
        const serverExpiry = Date.parse(String(data.expiresAt || ''));
        // Server expiry includes the 15-second submission grace; align the visible timer to the actual exam duration.
        if (Number.isFinite(serverExpiry)) serverDeadline = serverExpiry - 15_000;
      } catch (e) {
        setStartError(e instanceof Error ? e.message : 'Could not start practice. Please try again.');
        startLockRef.current = false;
        setStarting(false);
        return;
      }
    }

    if (!nextQuestions.length) {
      setStartError('No starter questions are available for this subject yet.');
      startLockRef.current = false;
      setStarting(false);
      return;
    }
    // Shuffle question order once per attempt; keep each question's option order and answer mapping intact.
    for (let i = nextQuestions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [nextQuestions[i], nextQuestions[j]] = [nextQuestions[j], nextQuestions[i]];
    }
    setSessionQuestions(nextQuestions);
    deadlineRef.current = serverDeadline ?? (Date.now() + durationSeconds * 1000);
    setSecondsLeft(durationSeconds);
    setStarted(true);
    startLockRef.current = false;
    setStarting(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const finish = async () => {
    if (submitting || submitted) return;
    if (!attemptToken || localFallbackSession) {
      setSubmitted(true);
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      const submittedAnswers = Object.fromEntries(activeQuestions.map(item => [
        String(item.id),
        answers[String(item.id)] === undefined ? null : answers[String(item.id)],
      ]));
      const response = await api.post('/api/cbt/submit', { attemptToken, answers: submittedAnswers });
      const data = response.data || {};
      if (!Array.isArray(data.review) || data.review.length !== activeQuestions.length || Number(data.total) !== activeQuestions.length) {
        throw new Error(`The result returned does not match the ${activeQuestions.length} questions in this session. Please retry submission.`);
      }
      const reviewedQuestions: Question[] = data.review.map((item: any) => ({
        id: String(item.id),
        subject: String(item.subject || ''),
        prompt: String(item.prompt || ''),
        options: Array.isArray(item.options) ? item.options.map((option: unknown) => String(option)) : [],
        answer: ['A', 'B', 'C', 'D'].indexOf(String(item.correctOption || '').toUpperCase()),
        explanation: String(item.explanation || ''),
      }));
      setSessionQuestions(reviewedQuestions);
      setServerResult({
        score: Number(data.score || 0),
        total: Number(data.total || reviewedQuestions.length),
        percent: Number(data.percent || 0),
        submittedAt: String(data.submittedAt || new Date().toISOString()),
      });
      setSubmitted(true);
      autoSubmitRetriesRef.current = 0;
      if (autoSubmitRetryTimerRef.current !== null) {
        window.clearTimeout(autoSubmitRetryTimerRef.current);
        autoSubmitRetryTimerRef.current = null;
      }
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Could not submit practice. Please try again.');
      // When the exam clock has expired, retry transient failures automatically. The server
      // treats repeated submissions idempotently, so a lost response is safe to retry.
      if (secondsLeft === 0 && attemptToken && autoSubmitRetriesRef.current < 3 && autoSubmitRetryTimerRef.current === null) {
        autoSubmitRetriesRef.current += 1;
        autoSubmitRetryTimerRef.current = window.setTimeout(() => {
          autoSubmitRetryTimerRef.current = null;
          finishRef.current();
        }, 1500);
      }
    } finally {
      setSubmitting(false);
    }
  };
  const requestFinish = () => {
    if (submitting || submitted) return;
    const unanswered = activeQuestions.length - answeredCount;
    if (unanswered > 0 && !window.confirm(
      unanswered === 1
        ? 'You have 1 unanswered question. Submit this practice anyway?'
        : `You have ${unanswered} unanswered questions. Submit this practice anyway?`
    )) return;
    void finish();
  };
  finishRef.current = () => { void finish(); };
  const formatTime = (value: number) => value >= 3600
    ? String(Math.floor(value / 3600)).padStart(2, '0') + ':' + String(Math.floor((value % 3600) / 60)).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0')
    : String(Math.floor(value / 60)).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0');
  const estimatedDuration = (count: number) => formatTime(count * 40);

  if (started && question && !submitted) {
    return (
      <div className="cbt-page">
        <header className="cbt-topbar">
          <a className="cbt-brand" href="/"><span className="cbt-brand-mark">E</span><span>EDUKEN <b>CBT</b></span></a>
          <div className="cbt-timer-wrap"><div className={secondsLeft <= 300 ? 'cbt-timer urgent' : 'cbt-timer'}><Clock3 size={17} /> {formatTime(secondsLeft)}</div>{secondsLeft <= 300 && <span className="cbt-time-warning" role="status" aria-live="polite">{secondsLeft <= 60 ? '1 minute or less remaining' : '5 minutes or less remaining'}</span>}</div>
        </header>
        <main className="cbt-exam-wrap">
          <div className="cbt-exam-heading">
            <div><span className="cbt-eyebrow">{mode === 'mock' ? 'MIXED MOCK TEST' : 'SUBJECT PRACTICE'}</span><h1>{mode === 'mock' ? 'JAMB-style practice mock' : selectedSubject}</h1><p>Independent practice by EDUKEN CONSULT. Not affiliated with JAMB.</p></div>
            <div className="cbt-exam-tools">{calculatorAllowed && <button className="cbt-calculator-trigger" onClick={() => setCalculatorOpen(true)}><Calculator size={16} /> Calculator</button>}<button className="cbt-quiet-button" onClick={() => { if (window.confirm('Leave this practice session? Your current answers will be lost.')) { setStarted(false); setSubmitted(false); } }}><ArrowLeft size={16} /> Exit</button></div>
          </div>
          <div className="cbt-exam-progress"><span style={{ width: ((current + 1) / activeQuestions.length * 100) + '%' }} /></div>
          <div className="cbt-exam-grid">
            <section className="cbt-question-card">
              <div className="cbt-question-meta"><span>Question {current + 1} of {activeQuestions.length}</span><div className="cbt-question-meta-actions"><button className={flagged.includes(question.id) ? 'cbt-flag active' : 'cbt-flag'} onClick={() => setFlagged(old => old.includes(question.id) ? old.filter(id => id !== question.id) : [...old, question.id])}><Flag size={15} /> {flagged.includes(question.id) ? 'Flagged' : 'Review later'}</button>{!localFallbackSession ? <button className="cbt-report-trigger" onClick={() => { setReportOpen(true); setReportMessage(''); setReportError(''); }} aria-label="Report a problem with this question">Report issue</button> : null}</div></div>
              <h2>{question.prompt}</h2>
              <div className="cbt-options">
                {question.options.map((option, index) => <button key={option} className={answers[String(question.id)] === index ? 'cbt-option selected' : 'cbt-option'} onClick={() => setAnswers(old => ({ ...old, [String(question.id)]: index }))}><span>{String.fromCharCode(65 + index)}</span><b>{option}</b>{answers[question.id] === index ? <CheckCircle2 size={18} /> : null}</button>)}
              </div>
              <div className="cbt-question-actions">
                <button className="cbt-secondary-button" disabled={current === 0} onClick={() => setCurrent(value => value - 1)}>Previous</button>
                {current < activeQuestions.length - 1 ? <button className="cbt-primary-button" onClick={() => setCurrent(value => value + 1)}>Next question <ArrowRight size={16} /></button> : <button className="cbt-primary-button" onClick={requestFinish} disabled={submitting}>{submitting ? 'Submitting…' : 'Submit practice'} <CheckCircle2 size={16} /></button>}
              </div>
            </section>
            <aside className="cbt-question-nav">
              <h3>Question navigator</h3><p>{answeredCount} answered · {flagged.length} flagged</p>
              <div className="cbt-number-grid">{activeQuestions.map((item, index) => <button key={item.id} aria-label={'Go to question ' + (index + 1)} className={index === current ? 'current' : answers[String(item.id)] !== undefined ? 'answered' : flagged.includes(item.id) ? 'flagged' : ''} onClick={() => setCurrent(index)}>{index + 1}</button>)}</div>
              <div className="cbt-legend"><span><i className="answered" /> Answered</span><span><i className="flagged" /> Flagged</span><span><i className="current" /> Current</span></div>
              <button className="cbt-submit-wide" onClick={requestFinish} disabled={submitting}>{submitting ? 'Submitting…' : 'Finish and see results'}</button>
              <small>{localFallbackSession ? 'Local starter samples are not server-graded and do not count toward your saved progress or leaderboard.' : studentUsername ? 'Your submission is linked to your EDUKEN student identity and eligible attempts may count toward your progress and leaderboard.' : 'Your result is attached to your EDUKEN student identity.'}</small>
              {submitError && <p className="cbt-disclaimer" role="alert">{submitError}</p>}
            </aside>
          </div>
          {reportOpen && (
            <div className="cbt-calculator-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !reportSending) setReportOpen(false); }}>
              <section className="cbt-report-dialog" role="dialog" aria-modal="true" aria-labelledby="cbt-report-title">
                <div className="cbt-report-heading"><div><span className="cbt-eyebrow">HELP US IMPROVE</span><h2 id="cbt-report-title">Report this question</h2></div><button className="cbt-quiet-button" onClick={() => setReportOpen(false)} disabled={reportSending}><X size={18}/></button></div>
                <p className="cbt-report-question">{question.subject}: {question.prompt}</p>
                <label htmlFor="cbt-report-reason">What is wrong?</label>
                <select id="cbt-report-reason" value={reportReason} onChange={event => setReportReason(event.target.value)}>
                  <option value="incorrect_answer">The marked correct answer seems wrong</option>
                  <option value="unclear_question">The question is unclear or confusing</option>
                  <option value="wrong_options">The answer options contain an error</option>
                  <option value="duplicate_question">This question appears duplicated</option>
                  <option value="formatting_issue">There is a spelling or formatting issue</option>
                  <option value="other">Something else</option>
                </select>
                <label htmlFor="cbt-report-details">Additional details (optional)</label>
                <textarea id="cbt-report-details" rows={3} maxLength={1200} value={reportDetails} onChange={event => setReportDetails(event.target.value)} placeholder="Tell us what you noticed…" />
                {reportError ? <p className="cbt-report-error" role="alert">{reportError}</p> : null}
                {reportMessage ? <p className="cbt-report-success" role="status">{reportMessage}</p> : null}
                <div className="cbt-report-actions"><button className="cbt-secondary-button" onClick={() => setReportOpen(false)} disabled={reportSending}>Close</button><button className="cbt-primary-button" onClick={() => void submitQuestionReport()} disabled={reportSending || Boolean(reportMessage)}>{reportSending ? 'Sending…' : reportMessage ? 'Report received' : 'Send report'}</button></div>
                <small>Reports are private and reviewed by EDUKEN. Maximum 10 reports per account per day.</small>
              </section>
            </div>
          )}
          {calculatorOpen && (
            <div className="cbt-calculator-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setCalculatorOpen(false); }}>
              <section className="cbt-calculator" role="dialog" aria-modal="true" aria-label="Practice calculator">
                <header><div><Calculator size={18} /><div><strong>Calculator</strong><small>For calculation practice</small></div></div><button aria-label="Close calculator" onClick={() => setCalculatorOpen(false)}><X size={19} /></button></header>
                <div className="cbt-calculator-display" aria-live="polite">{calcDisplay}</div>
                <div className="cbt-calculator-keys">
                  <button className="utility" onClick={() => calculatorUnary('sqrt')}>√</button>
                  <button className="utility" onClick={() => calculatorUnary('square')}>x²</button>
                  <button className="utility" onClick={() => calculatorUnary('percent')}>%</button>
                  <button className="utility" onClick={calculatorBackspace}>⌫</button>
                  <button className="utility" onClick={calculatorClear}>AC</button>
                  {['7','8','9','÷','4','5','6','×','1','2','3','−','±','0','.','+'].map(key => (
                    <button key={key} className={['÷','×','−','+'].includes(key) ? 'operator' : ''} onClick={() => {
                      if (/^\d$/.test(key)) calculatorDigit(key);
                      else if (key === '.') calculatorDecimal();
                      else if (key === '±') calculatorUnary('sign');
                      else calculatorApplyOperator(key);
                    }}>{key}</button>
                  ))}
                  <button className="equals" onClick={calculatorEquals}>=</button>
                </div>
                <p>Use only when permitted by the practice test instructions.</p>
              </section>
            </div>
          )}
        </main>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="cbt-page">
        <header id="cbt-top" className="cbt-topbar"><a className="cbt-brand" href="/"><span className="cbt-brand-mark">E</span><span>EDUKEN <b>CBT</b></span></a><span className="cbt-session-identity">@{studentUsername}</span><a className="cbt-back-link" href="/"><ArrowLeft size={16} /> EDUKEN home</a></header>
        <main className="cbt-results-wrap">
          <section className="cbt-result-hero"><span className="cbt-session-identity cbt-result-identity">@{studentUsername}</span><div className="cbt-result-icon"><Target size={28} /></div><span className="cbt-eyebrow">{activityType === 'daily' ? 'DAILY PRACTICE COMPLETE' : 'PRACTICE COMPLETE'}</span><h1>{percent >= 70 ? 'Good work. Keep building.' : 'Every attempt is progress.'}</h1><p>{mode === 'mock' ? 'Mixed JAMB-style mock' : `${activityType === 'daily' ? 'Daily Free Practice · ' : ''}${selectedSubject}`} · {activeQuestions.length} questions</p><div className="cbt-score-ring"><strong>{percent}%</strong><span>Score</span></div><div className="cbt-result-stats"><div><strong>{correctCount}</strong><span>Correct</span></div><div><strong>{activeQuestions.length - correctCount}</strong><span>Incorrect / skipped</span></div><div><strong>{answeredCount}</strong><span>Attempted</span></div></div><button className="cbt-primary-button" onClick={() => void begin(mode, selectedSubject, mode === 'mock' ? ([40, 60, 100, 180].includes(mockQuestionCount) ? mockQuestionCount : 40) : activityType === 'daily' ? dailyPracticeQuestionCount : practiceQuestionCount, activityType)}><RotateCcw size={16} /> Try again</button><button className="cbt-secondary-button" onClick={() => { setStarted(false); setSubmitted(false); setSessionQuestions([]); setAttemptToken(null); setServerResult(null); setLocalFallbackSession(false); setActivityType('standard'); setStartError(''); }}>Choose another practice</button></section>
          <section className="cbt-review-card"><div className="cbt-review-heading"><div><span className="cbt-eyebrow">LEARN FROM YOUR ANSWERS</span><h2>Answer review</h2></div><span>{correctCount}/{activeQuestions.length} correct</span></div>{activeQuestions.map((item, index) => <article className="cbt-review-item" key={item.id}><div className="cbt-review-question"><span className={answers[item.id] === item.answer ? 'correct' : 'incorrect'}>{answers[item.id] === item.answer ? '✓' : '!'}</span><div><b>{index + 1}. {item.prompt}</b><p>Your answer: {answers[item.id] === undefined ? 'Not answered' : item.options[answers[item.id]]}</p><p>Correct answer: <strong>{item.options[item.answer]}</strong></p><small>{item.explanation}</small></div></div></article>)}</section>
        </main>
      </div>
    );
  }

  return (
    <div className="cbt-page">
      <header className="cbt-topbar"><a className="cbt-brand" href="/"><span className="cbt-brand-mark">E</span><span>EDUKEN <b>CBT</b></span></a><nav className="cbt-top-links"><a href="#subjects">Subjects</a><a href="#how-it-works">How it works</a><a href="#student-certificates-access">My certificates</a><a href="/my-library#premium-membership">Premium</a><a href="/">Main website</a></nav><button className="cbt-mobile-menu-toggle" type="button" aria-expanded={mobileMenuOpen} aria-label={mobileMenuOpen ? 'Close CBT menu' : 'Open CBT menu'} onClick={() => setMobileMenuOpen(value => !value)}>{mobileMenuOpen ? <X size={18}/> : <Menu size={18}/>}<span>Menu</span></button>{mobileMenuOpen && <nav className="cbt-mobile-menu" aria-label="CBT mobile menu"><a href="#subjects" onClick={() => setMobileMenuOpen(false)}>Subjects</a><a href="#how-it-works" onClick={() => setMobileMenuOpen(false)}>How it works</a><a href="#student-certificates-access" onClick={() => setMobileMenuOpen(false)}>My certificates</a><details className="cbt-premium-menu"><summary><Crown size={16}/> Premium benefits</summary><ul><li>Unlimited full 180-question JAMB mocks and subject practice</li><li>Detailed explanations and Premium question collections</li><li>Extended CBT history, bookmarks and revisit tools</li><li>Weak-topic recommendations, weekly challenges and revision materials</li><li>Special assessment exercises</li><li>One eligible complimentary ebook per active paid period</li></ul><a href="/my-library#premium-membership" onClick={() => setMobileMenuOpen(false)}>View Premium plans</a></details><a href="/" onClick={() => setMobileMenuOpen(false)}>Main website</a></nav>}</header>
      <main>
        <section className="cbt-hero">
          <div className="cbt-hero-copy"><span className="cbt-eyebrow"><span /> JAMB PREPARATION STARTS HERE</span><h1>Prepare with purpose.<br /><em>Practise with confidence.</em></h1><p>Build your confidence with focused subject practice, timed mock tests and clear explanations — designed for Nigerian students preparing for entrance examinations.</p><CbtIdentityGate onReady={handleIdentityReady} /><div className="cbt-hero-actions"><button className="cbt-primary-button" disabled={starting || !studentUsername || !canStartSelectedSubject} onClick={() => void begin('practice', selectedSubject, practiceQuestionCount)}><BookOpen size={17} /> {starting ? 'Starting…' : 'Start free practice'}</button><button className="cbt-secondary-button" disabled={starting || !studentUsername || !questionPool.length || (questionLoadError && questionPool.length < mockQuestionCount)} onClick={() => void begin('mock', 'Use of English', ([40, 60, 100, 180].includes(mockQuestionCount) ? mockQuestionCount : 40))}><Clock3 size={17} /> {starting ? 'Starting…' : 'Try a timed mock'}</button><a className="student-certificates-shortcut" href="#student-certificates-access"><Award size={19} /><span><strong>My Certificates & Achievements</strong><small>Save your name, view awards and download certificates</small></span><ArrowRight size={17} /></a></div>{startError && <p className="cbt-disclaimer" role="alert">{startError}</p>}<div className="cbt-trust-row"><span><ShieldCheck size={16} /> Free starter practice</span><span><CheckCircle2 size={16} /> Instant results</span></div></div>
          <div className="cbt-hero-visual"><div className="cbt-visual-orbit" /><div className="cbt-preview-panel"><div className="cbt-preview-top"><span>EDUKEN CBT</span><span className="cbt-live-pill">PRACTICE</span></div><div className="cbt-preview-title">Your next step<br /><b>starts here.</b></div><div className="cbt-preview-metrics"><div><BookOpen size={18} /><b>Subject practice</b><small>Learn topic by topic</small></div><div><Target size={18} /><b>Timed mock tests</b><small>Build exam confidence</small></div></div><div className="cbt-preview-footer"><span><CheckCircle2 size={15} /> Answer explanations</span><span>Built for mobile</span></div></div><div className="cbt-floating-note"><GraduationCap size={19} /><span><b>Stay consistent</b><small>One practice at a time</small></span></div></div>
        </section>
        <WoundsToWingsReader />
        <section className="cbt-subject-section" id="subjects"><div className="cbt-section-heading"><div><span className="cbt-eyebrow">CHOOSE YOUR SUBJECT</span><h2>Start where you need it most.</h2></div><p>Choose a subject to practise, or take a mixed mock to check your current understanding.</p></div>{questionLoadError && <p className="cbt-disclaimer" role="status">The published question bank is currently unavailable. The small local starter set does not meet the 40-question minimum, so practice and mocks are temporarily disabled until enough reviewed questions are available.</p>}{publishedQuestions !== null && !questionLoadError && questionPool.length === 0 && <p className="cbt-disclaimer" role="status">No questions have been published yet. Your admin can add and approve questions in the CBT Question Bank.</p>}<div className="cbt-practice-count"><label htmlFor="cbt-practice-count">Questions per subject practice</label><select id="cbt-practice-count" className="cbt-count-select" value={[40, 50].includes(practiceQuestionCount) ? practiceQuestionCount : 40} onChange={event => setPracticeQuestionCount(Number(event.target.value))}><option value={40}>40 questions — {estimatedDuration(40)}</option><option value={50}>50 questions — {estimatedDuration(50)}</option></select></div><div className="cbt-subject-picker"><div className="cbt-subject-picker-copy"><label htmlFor="cbt-subject-select">Choose a subject to practise</label><p>{SUBJECTS.find(subject => subject.name === selectedSubject)?.detail || "Choose a subject to begin focused practice."}</p></div><select id="cbt-subject-select" className="cbt-count-select cbt-subject-select" value={selectedSubject} onChange={event => setSelectedSubject(event.target.value)}>{SUBJECTS.map(subject => <option key={subject.name} value={subject.name}>{subject.label || subject.name}</option>)}</select><button className="cbt-primary-button" disabled={starting || !studentUsername || !canStartSelectedSubject} onClick={() => void begin("practice", selectedSubject, practiceQuestionCount)}><BookOpen size={16} /> {starting ? "Starting…" : "Practise selected subject"} <ArrowRight size={15} /></button></div><div className="cbt-daily-practice cbt-mock-banner"><div><span className="cbt-eyebrow">A QUICK DAILY ROUTINE</span><h3>Daily Free Practice</h3><p>Build consistency with a short set of reviewed questions. This is separate from your regular 40- or 50-question subject practice.</p><label className="cbt-count-label" htmlFor="cbt-daily-practice-count">Questions in today's practice</label><select id="cbt-daily-practice-count" className="cbt-count-select" value={dailyPracticeQuestionCount} onChange={event => setDailyPracticeQuestionCount(Number(event.target.value))}><option value={10}>10 questions — {estimatedDuration(10)}</option><option value={15}>15 questions — {estimatedDuration(15)}</option><option value={20}>20 questions — {estimatedDuration(20)}</option></select></div><button className="cbt-primary-button" disabled={starting || !studentUsername || !canStartDailyPractice} onClick={() => void begin('practice', selectedSubject, dailyPracticeQuestionCount, 'daily')}>Start Daily Free Practice <ArrowRight size={16} /></button></div><div className="cbt-mock-banner"><div><span className="cbt-eyebrow">READY FOR A CHALLENGE?</span><h3>Build your mixed mock.</h3><p>Use of English is included automatically. Select exactly three additional subjects.</p><div className="cbt-mock-subjects cbt-mock-subject-selects" aria-label="Choose three additional subjects">{[0, 1, 2].map(index => <label className="cbt-mock-subject-field" key={index} htmlFor={`cbt-mock-subject-${index + 1}`}><span>Subject {index + 1}</span><select id={`cbt-mock-subject-${index + 1}`} className="cbt-count-select" value={mockSubjects[index] || ''} onChange={event => setMockSubjects(previous => previous.map((value, position) => position === index ? event.target.value : value))}><option value="" disabled>Select a subject</option>{SUBJECTS.filter(subject => subject.name !== 'Use of English').map(subject => <option key={subject.name} value={subject.name} disabled={mockSubjects.some((selected, position) => position !== index && selected === subject.name)}>{subject.name}</option>)}</select></label>)}</div><label className="cbt-count-label" htmlFor="cbt-mock-count">Questions per mock</label><select id="cbt-mock-count" className="cbt-count-select" value={[40, 60, 100, 180].includes(mockQuestionCount) ? mockQuestionCount : 40} onChange={event => setMockQuestionCount(Number(event.target.value))}><option value={40}>40 questions — {estimatedDuration(40)}</option><option value={60}>60 questions — {estimatedDuration(60)}</option><option value={100}>100 questions — {estimatedDuration(100)}</option><option value={180}>180 questions — {estimatedDuration(180)} · Full UTME mock</option></select></div><button className="cbt-primary-button" disabled={!studentUsername || !questionPool.length || (questionLoadError && questionPool.length < mockQuestionCount) || mockSubjects.length !== 3 || starting} onClick={() => begin('mock', 'Use of English', [40, 60, 100, 180].includes(mockQuestionCount) ? mockQuestionCount : 40)}>Start mixed mock <ArrowRight size={16} /></button></div></section>
        <StudentArena />
        <section className="cbt-how-section" id="how-it-works"><div className="cbt-section-heading"><div><span className="cbt-eyebrow">A SIMPLE ROUTINE</span><h2>Practise. Review. Improve.</h2></div></div><div className="cbt-steps"><article><span>01</span><h3>Sign in and set your username</h3><p>Sign in with Google once, then choose one free, unique username that EDUKEN reuses automatically across your CBT activities.</p></article><article><span>02</span><h3>Choose your practice</h3><p>Focus on a subject or build a mixed mock using your selected subjects.</p></article><article><span>03</span><h3>Practise and improve</h3><p>Answer questions, review your results and track progress under your username.</p></article></div><div className="cbt-disclaimer"><ShieldCheck size={18} /><p>EDUKEN CBT is an independent practice resource and is not affiliated with or endorsed by JAMB. Questions shown from the question bank are published only after admin review. If the service is unavailable in preview, original starter samples may be shown; this is not a complete past-question bank or a prediction of the official examination.</p></div></section>
        {!started && (
          <section className="cbt-subject-directory" aria-labelledby="cbt-subject-directory-title">
            <div className="cbt-subject-directory-heading">
              <span className="cbt-eyebrow">SUBJECT GUIDES</span>
              <h2 id="cbt-subject-directory-title">Explore CBT practice by subject.</h2>
              <p>Open a focused guide to see the practice topics available for each subject and start a session with that subject selected.</p>
            </div>
            <div className="cbt-subject-directory-grid">
              {CBT_SUBJECT_PAGES.map((subject) => (
                <a href={`/cbt/${subject.slug}`} key={subject.slug}>
                  <span>{subject.displayName}</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </a>
              ))}
            </div>
          </section>
        )}
      </main>
      <footer className="cbt-footer"><a className="cbt-brand" href="/"><span className="cbt-brand-mark">E</span><span>EDUKEN <b>CONSULT</b></span></a><span>Learn with purpose. Prepare with confidence.</span><a href="/">Return to EDUKEN CONSULT <ArrowRight size={15} /></a></footer>
    </div>
  );
}
