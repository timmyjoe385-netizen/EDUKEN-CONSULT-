import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Crown } from 'lucide-react';
import { academyApi, api, auth } from './lib/api';
import StudentProgress from './StudentProgress';
import StudentCertificates from './StudentCertificates';

type StudentProfile = { username: string; created_at: string };
type WeeklyChampion = {
  category: 'top-performer' | 'most-improved' | 'most-consistent';
  username: string;
  score: number;
  total: number;
  percentage: number;
  detail: string;
  attempts_count: number;
};
type WeeklyAward = {
  username_snapshot: string;
  week_start: string;
  week_end: string;
  award_rank: number;
  score: number;
  total: number;
  percentage: number;
  published_at: string;
};
type LeaderboardRow = {
  rank: number;
  username: string;
  score: number;
  total: number;
  percentage: number;
  duration_seconds: number | null;
  submitted_at: string;
};

const SUBJECTS = [
  'Use of English', 'Mathematics', 'Biology', 'Chemistry',
  'Physics', 'Economics', 'Government', 'Literature in English',
];

function getNigeriaWeekLabel() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const localDate = new Date(Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day)));
  const mondayOffset = (localDate.getUTCDay() + 6) % 7;
  const start = new Date(localDate);
  start.setUTCDate(start.getUTCDate() - mondayOffset);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  const format = (date: Date) => new Intl.DateTimeFormat('en-NG', {
    timeZone: 'UTC', day: 'numeric', month: 'short',
  }).format(date);
  return format(start) + ' – ' + format(end) + ' ' + end.getUTCFullYear();
}

export default function StudentArena() {
  const [signedIn, setSignedIn] = useState(() => auth.isGoogleSignedIn());
  const [accountId, setAccountId] = useState(() => auth.getUser()?.id || null);
  const [membership, setMembership] = useState<any>(null);
  const [membershipLoaded, setMembershipLoaded] = useState(false);
  const accountIdRef = useRef(accountId);

  useEffect(() => {
    const syncAccount = () => {
      const nextAccountId = auth.getUser()?.id || null;
      setSignedIn(auth.isGoogleSignedIn());
      if (accountIdRef.current !== nextAccountId) {
        accountIdRef.current = nextAccountId;
        setProfile(null);
        setLoadingProfile(Boolean(nextAccountId) && auth.isGoogleSignedIn());
        setMessage('');
        setRows([]);
        setParticipantCount(0);
        setPage(0);
        setLeaderboardError('');
        leaderboardRequestId.current += 1;
        setAccountId(nextAccountId);
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'eduken_auth_session') syncAccount();
    };
    window.addEventListener('eduken-auth-changed', syncAccount);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('eduken-auth-changed', syncAccount);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  useEffect(() => {
    let active = true;
    if (!signedIn) {
      setMembership(null);
      setMembershipLoaded(true);
      return () => { active = false; };
    }
    setMembershipLoaded(false);
    academyApi.membership()
      .then(result => {
        if (active) setMembership(result?.membership || null);
      })
      .catch(() => {
        if (active) setMembership({ lookup_error: true });
      })
      .finally(() => {
        if (active) setMembershipLoaded(true);
      });
    return () => { active = false; };
  }, [signedIn, accountId]);

  const membershipStatus = (() => {
    if (!signedIn) return { label: 'Sign in to view membership', detail: 'Your Premium options are always available below.', action: 'Explore plans' };
    if (!membershipLoaded) return { label: 'Checking membership…', detail: 'We are checking your current EDUKEN membership.', action: 'View plans' };
    if (membership?.lookup_error) return { label: 'Membership status unavailable', detail: 'Your membership could not be verified. Please check your library; we will not assume you are on a Free plan.', action: 'Check membership' };
    const now = Date.now();
    const paidActive = membership?.plan === 'premium' && membership?.status === 'active'
      && membership?.current_period_end && new Date(membership.current_period_end).getTime() > now;
    const trialActive = membership?.status === 'trialing' && membership?.trial_ends_at
      && new Date(membership.trial_ends_at).getTime() > now;
    if (paidActive) return { label: 'Premium Active', detail: 'Your paid Premium membership is active until ' + new Date(membership.current_period_end).toLocaleDateString('en-NG') + '.', action: 'Manage membership' };
    if (trialActive) return { label: 'Premium Trial Active', detail: 'Your Premium trial is active until ' + new Date(membership.trial_ends_at).toLocaleDateString('en-NG') + '.', action: 'View membership' };
    if (membership?.plan === 'premium' && membership?.status === 'cancelled') return { label: 'Premium cancelled', detail: 'Your Premium membership is marked as cancelled. Choose a plan to restore Premium access.', action: 'Renew Premium' };
    if (membership?.plan === 'premium' && (membership?.status === 'expired' || (membership?.current_period_end && new Date(membership.current_period_end).getTime() <= now))) return { label: 'Premium period ended', detail: 'Your previous Premium period has ended. Renew to restore Premium access.', action: 'Renew Premium' };
    if (membership?.trial_started_at) return { label: 'Premium trial ended', detail: 'Your one-time Premium trial has been used. Choose a plan to unlock Premium benefits.', action: 'Upgrade to Premium' };
    return { label: 'Free membership', detail: 'You are using the Free Academy plan. Upgrade whenever you are ready for more practice and study tools.', action: 'Upgrade to Premium' };
  })();

  const [champions, setChampions] = useState<WeeklyChampion[]>([]);
  const [loadingChampions, setLoadingChampions] = useState(true);
  const [weeklyAwards, setWeeklyAwards] = useState<WeeklyAward[]>([]);
  const [loadingWeeklyAwards, setLoadingWeeklyAwards] = useState(true);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [username, setUsername] = useState('');
  const [claiming, setClaiming] = useState(false);
  const [message, setMessage] = useState('');
  const [scope, setScope] = useState<'national' | 'subject'>('national');
  const [subject, setSubject] = useState('Biology');
  const [period, setPeriod] = useState<'week' | 'all-time'>('week');
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [participantCount, setParticipantCount] = useState(0);
  const [page, setPage] = useState(0);
  const [loadingRows, setLoadingRows] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState('');
  const leaderboardRequestId = useRef(0);

  useEffect(() => {
    let active = true;
    api.get('/api/cbt/arena/champions')
      .then(result => {
        if (active) setChampions(Array.isArray(result.data?.champions) ? result.data.champions : []);
      })
      .catch(() => {
        if (active) setChampions([]);
      })
      .finally(() => {
        if (active) setLoadingChampions(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    api.get('/api/cbt/weekly-champions')
      .then(result => {
        if (active) setWeeklyAwards(Array.isArray(result.data?.champions) ? result.data.champions : []);
      })
      .catch(() => {
        if (active) setWeeklyAwards([]);
      })
      .finally(() => {
        if (active) setLoadingWeeklyAwards(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!signedIn) {
      setLoadingProfile(false);
      return;
    }
    let active = true;
    api.get('/api/cbt/student-profile')
      .then(result => {
        if (active) setProfile(result.data?.profile || null);
      })
      .catch(error => {
        if (active) setMessage(error instanceof Error ? error.message : 'Could not load your student profile.');
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });
    return () => { active = false; };
  }, [signedIn, accountId]);

  const loadLeaderboard = useCallback(async (nextPage: number, append: boolean) => {
    const requestId = ++leaderboardRequestId.current;
    setLoadingRows(true);
    setLeaderboardError('');
    const params = new URLSearchParams({
      scope,
      period,
      page: String(nextPage),
      limit: '50',
    });
    if (scope === 'subject') params.set('subject', subject);
    try {
      const result = await api.get('/api/cbt/leaderboard?' + params.toString());
      if (requestId !== leaderboardRequestId.current) return;
      const nextRows = Array.isArray(result.data?.items) ? result.data.items : [];
      setRows(previous => append ? [...previous, ...nextRows] : nextRows);
      setParticipantCount(Number(result.data?.participantCount || 0));
      setPage(nextPage);
    } catch (error) {
      if (requestId === leaderboardRequestId.current) {
        setLeaderboardError(error instanceof Error ? error.message : 'The leaderboard is temporarily unavailable.');
      }
    } finally {
      if (requestId === leaderboardRequestId.current) setLoadingRows(false);
    }
  }, [scope, subject, period]);

  useEffect(() => {
    if (!profile) {
      setRows([]);
      return;
    }
    void loadLeaderboard(0, false);
  }, [profile, loadLeaderboard]);

  // Keep the live weekly standings current while students are on the page.
  // Completed-week certificates remain a separate, locked record.
  useEffect(() => {
    if (!profile || period !== 'week' || page > 0) return;
    const refresh = () => { void loadLeaderboard(0, false); };
    const timer = window.setInterval(refresh, 30_000);
    return () => window.clearInterval(timer);
  }, [profile, period, page, loadLeaderboard]);

  useEffect(() => {
    let active = true;
    const refreshSpotlights = async () => {
      const [live, awarded] = await Promise.allSettled([
        api.get('/api/cbt/arena/champions'),
        api.get('/api/cbt/weekly-champions'),
      ]);
      if (!active) return;
      if (live.status === 'fulfilled') {
        setChampions(Array.isArray(live.value.data?.champions) ? live.value.data.champions : []);
      }
      if (awarded.status === 'fulfilled') {
        setWeeklyAwards(Array.isArray(awarded.value.data?.champions) ? awarded.value.data.champions : []);
      }
    };
    const timer = window.setInterval(() => { void refreshSpotlights(); }, 30_000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  const claimUsername = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setClaiming(true);
    setMessage('');
    try {
      const result = await api.post('/api/cbt/student-profile', { username: username.trim() });
      setProfile(result.data?.profile || null);
      setUsername('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not claim that username.');
    } finally {
      setClaiming(false);
    }
  };

  const latestAwardWeek = weeklyAwards[0]?.week_start;
  const latestWeeklyAwards = latestAwardWeek ? weeklyAwards.filter(award => award.week_start === latestAwardWeek) : [];
  const currentWeekLabel = getNigeriaWeekLabel();
  const formatAwardDate = (value: string) => new Date(value + 'T00:00:00').toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });

  return (
    <section className="student-arena" aria-labelledby="student-arena-title">
      <div className="student-arena-heading">
        <div>
          <span className="cbt-eyebrow">EDUKEN STUDENT ARENA</span>
          <h2 id="student-arena-title">Your effort. Your progress. Your place. 🏆</h2>
          <p>Build your student identity once. Use it throughout your CBT journey.</p>
        </div>
        <span className="student-arena-trophy" aria-hidden="true">🏆</span>
      </div>

      <section className="student-premium-promo" aria-labelledby="student-premium-title">
        <div className="student-premium-copy">
          <span className="student-premium-kicker"><Crown size={14} /> EDUKEN PREMIUM</span>
          <h3 id="student-premium-title">Go further with Premium.</h3>
          <p>Unlimited full 180-question mocks and subject practice, detailed explanations, extended history, weak-topic recommendations and exclusive revision resources.</p>
          <div className="student-premium-price-row"><strong>{membershipStatus.label}</strong><span>{membershipStatus.detail}</span></div>
          <a className="student-premium-cta" href="/my-library#premium-membership">{membershipStatus.action} <ArrowUpRight size={16} /></a>
          <small className="student-premium-price-note">Plans from ₦1,000 · 3-day free trial · manual renewal</small>
        </div>
        <div className="student-premium-mark" aria-hidden="true"><Crown size={30} /></div>
      </section>

      {signedIn ? <StudentProgress key={accountId || 'signed-in-student'} /> : null}

      {signedIn ? (
        <StudentCertificates key={accountId || 'signed-in-student'} />
      ) : (
        <section id="student-certificates-access" className="student-certificates-gate" aria-labelledby="student-certificates-gate-title">
          <span className="student-certificates-gate-icon" aria-hidden="true">🏅</span>
          <div>
            <span className="student-certificates-kicker">YOUR PRIVATE STUDENT SPACE</span>
            <h3 id="student-certificates-gate-title">My Certificates & Achievements</h3>
            <p>Sign in with the Google account you use for EDUKEN CBT. Your certificate name, approved awards and download options will be available here.</p>
          </div>
        </section>
      )}

      <section className="student-arena-champions" aria-label="Latest completed week official certificate winners">
        <div className="student-arena-champions-heading">
          <div><span className="cbt-eyebrow">EDUKEN RECOGNITION</span><h3>Latest completed week's Top 3 🏆</h3></div>
          <small>Official certificate winners · Monday–Sunday (Nigeria time)</small>
        </div>
        {loadingWeeklyAwards ? (
          <p className="student-arena-loading" role="status">Loading EDUKEN champions…</p>
        ) : latestWeeklyAwards.length ? (
          <>
            <div className="student-arena-champion-grid">
              {[1, 2, 3].map(rank => {
                const award = latestWeeklyAwards.find(item => item.award_rank === rank);
                return award ? (
                  <article className="student-arena-champion" key={award.week_start + '-' + award.award_rank}>
                    <span aria-hidden="true">{['🥇', '🥈', '🥉'][award.award_rank - 1]}</span>
                    <small>#{award.award_rank} · {formatAwardDate(award.week_start)} – {formatAwardDate(award.week_end)}</small>
                    <strong>@{award.username_snapshot}</strong>
                    <b>{award.score}/{award.total} · {Number(award.percentage).toFixed(1)}%</b>
                    <p>Recognised by EDUKEN CONSULT</p>
                  </article>
                ) : (
                  <article className="student-arena-champion" key={'pending-rank-' + rank}>
                    <span aria-hidden="true">⏳</span>
                    <small>#{rank} · Not yet published</small>
                    <strong>Awaiting approval</strong>
                    <p>This position appears when a qualifying winner's certificate name is confirmed and the award is approved.</p>
                  </article>
                );
              })}
            </div>
            <p className="student-arena-note">These are the latest completed week's official certificate winners. The live standings for the current week are shown in the leaderboard below.</p>
          </>
        ) : (
          <div className="student-arena-empty">The weekly Top 3 will appear here after EDUKEN approves eligible winners.</div>
        )}
      </section>

      <section className="student-arena-champions" aria-label="This week's champions">
        <div className="student-arena-champions-heading">
          <div><span className="cbt-eyebrow">WEEKLY SPOTLIGHT</span><h3>This week's champions 🌟</h3></div>
          <small>Live competition: {currentWeekLabel} · Qualifying 180-question mocks</small>
        </div>
        {loadingChampions ? (
          <p className="student-arena-loading" role="status">Loading this week's champions…</p>
        ) : champions.length ? (
          <div className="student-arena-champion-grid">
            {(['top-performer', 'most-improved', 'most-consistent'] as const).map(category => {
              const champion = champions.find(item => item.category === category);
              const label = category === 'top-performer' ? 'Top performer' : category === 'most-improved' ? 'Most improved' : 'Most consistent';
              const icon = category === 'top-performer' ? '🏆' : category === 'most-improved' ? '📈' : '🎯';
              return (
                <article className="student-arena-champion" key={category}>
                  <span aria-hidden="true">{icon}</span>
                  <small>{label}</small>
                  {champion ? (
                    <>
                      <strong>@{champion.username}</strong>
                      <b>{Number(champion.percentage).toFixed(1)}%</b>
                      <p>{champion.detail}</p>
                    </>
                  ) : (
                    <p>Complete at least two qualifying mocks this week to be recognised.</p>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="student-arena-empty">No weekly champions yet. Complete qualifying full mocks to take a place in this week's spotlight.</div>
        )}
      </section>

      {!signedIn ? (
        <div className="student-arena-gate">
          <h3>Sign in with Google to unlock your student identity and CBT.</h3>
          <p>Sign in with your Google account first. Your existing EDUKEN username and progress will then be loaded automatically. Your username follows your results and leaderboard profile.</p>
        </div>
      ) : loadingProfile ? (
        <div className="student-arena-gate" role="status">Loading your competition profile…</div>
      ) : !profile ? (
        <div className="student-arena-gate">
          <h3>Choose your free student username</h3>
          <p>Your Google account is connected. Create your one free EDUKEN username in the identity section above; it will be reused automatically across every CBT activity.</p>
        </div>
      ) : (
        <div id="student-arena-board" className="student-arena-board">
          <div className="student-arena-welcome">
            <div><span>YOUR COMPETITION ID</span><strong>@{profile.username}</strong></div>
            <span className="student-arena-free">STUDENT ACCOUNT</span>
          </div>
          <div className="student-arena-controls">
            <div className="student-arena-tabs" role="group" aria-label="Leaderboard type">
              <button type="button" className={scope === 'national' ? 'active' : ''} onClick={() => setScope('national')}>National</button>
              <button type="button" className={scope === 'subject' ? 'active' : ''} onClick={() => setScope('subject')}>By subject</button>
            </div>
            {scope === 'subject' && (
              <label className="student-arena-select-label">Choose subject
                <select value={subject} onChange={event => setSubject(event.target.value)}>
                  {SUBJECTS.map(name => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
            )}
            <label className="student-arena-select-label">Ranking period
              <select value={period} onChange={event => setPeriod(event.target.value as 'week' | 'all-time')}>
                <option value="week">This week</option>
                <option value="all-time">All time</option>
              </select>
            </label>
          </div>
          <div className="student-arena-count">
            <strong>{participantCount.toLocaleString()} eligible students</strong>
            <span>{scope === 'national' ? 'Nationwide' : subject} · {period === 'week' ? 'This week' : 'All time'}</span>
          </div>
          {leaderboardError && <div className="student-arena-retry"><p className="student-arena-message" role="alert">{leaderboardError}</p><button type="button" onClick={() => void loadLeaderboard(0, false)}>Try again</button></div>}
          {rows.length > 0 ? (
            <div className="student-arena-list">
              {rows.map(row => (
                <div className={'student-arena-row' + (row.username === profile.username ? ' is-you' : '')} key={row.rank + '-' + row.username}>
                  <span className="student-arena-rank">{row.rank <= 3 ? ['🥇','🥈','🥉'][row.rank - 1] : '#' + row.rank}</span>
                  <span className="student-arena-name">@{row.username}{row.username === profile.username && <small>YOU</small>}</span>
                  <strong>{Number(row.percentage).toFixed(1)}%</strong>
                  <span className="student-arena-score">{row.score}/{row.total}</span>
                </div>
              ))}
            </div>
          ) : !loadingRows && !leaderboardError ? (
            <div className="student-arena-empty">No eligible scores yet. Complete a qualifying mock or subject practice to enter the rankings.</div>
          ) : null}
          {loadingRows && <p className="student-arena-loading" role="status">Loading rankings…</p>}
          {!loadingRows && rows.length < participantCount && (
            <button className="student-arena-more" type="button" onClick={() => void loadLeaderboard(page + 1, true)}>Load more students</button>
          )}
          <small className="student-arena-note">Rankings use completed, server-graded attempts. National ranking requires a full 180-question mock; subject ranking requires at least 20 questions in that subject. Only attempts started under a verified student username can qualify.</small>
        </div>
      )}
      {message && signedIn && profile && <p className="student-arena-message" role="alert">{message}</p>}
    </section>
  );
}
