import { useCallback, useEffect, useRef, useState } from 'react';
import { api, auth } from './lib/api';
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

export default function StudentArena({ view = 'full' }: { view?: 'summary' | 'full' }) {
  const [signedIn, setSignedIn] = useState(() => auth.isGoogleSignedIn());
  const [accountId, setAccountId] = useState(() => auth.getUser()?.id || null);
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
    if (view !== 'full') return;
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
  }, [view]);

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
    <section className={`student-arena student-arena-${view}`} aria-labelledby="student-arena-title">
      <div className="student-arena-heading">
        <div>
          <span className="cbt-eyebrow">EDUKEN STUDENT ARENA</span>
          <h2 id="student-arena-title">{view === 'summary' ? 'Your progress and performance.' : 'Your effort. Your progress. Your place. 🏆'}</h2>
          <p>{view === 'summary' ? 'A quick view of your study activity and current standing.' : 'Explore your achievements, weekly recognition and student rankings.'}</p>
        </div>
        <span className="student-arena-trophy" aria-hidden="true">🏆</span>
      </div>
      {view === 'summary' && signedIn && <StudentProgress key={accountId || 'signed-in-student'} />}

      {view === 'full' ? (signedIn ? (
        <StudentCertificates key={accountId || 'signed-in-student'} />
      ) : (
        <section id="student-certificates-access" className="student-certificates-gate" aria-labelledby="student-certificates-gate-title">
          <span className="student-certificates-gate-icon" aria-hidden="true">🏅</span>
          <div>
            <span className="student-certificates-kicker">YOUR PRIVATE STUDENT SPACE</span>
            <h3 id="student-certificates-gate-title">My Certificates & Achievements</h3>
            <p>Sign in using the student identity section above to view your certificate name, approved awards and download options.</p>
          </div>
        </section>
      )) : null}

      {view === 'full' && (\n      <section className="student-arena-champions" aria-label="Latest completed week official certificate winners">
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
      </section>\n      )}\n\n      {view === 'full' && (\n      <section className="student-arena-champions" aria-label="This week's champions">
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
      </section>\n      )}\n\n      {view === 'full' && (signedIn ? (
        <div className="student-arena-gate">
          <h3>Sign in with Google to unlock your student identity and CBT.</h3>
          <p>Sign in with your Google account first. Your existing EDUKEN username and progress will then be loaded automatically. Your username follows your results and leaderboard profile.</p>
        </div>
      loadingProfile ? (
        <div className="student-arena-gate" role="status">Loading your competition profile…</div>
      ) : !profile ? (
        <div className="student-arena-gate">
          <h3>Choose your free student username</h3>
          <p>Your Google account is connected. Create your one free EDUKEN username in the identity section above; it will be reused automatically across every CBT activity.</p>
        </div>
      ) : (
        <div className="student-arena-board">
          <div className="student-arena-welcome">
            <div><span>YOUR COMPETITION ID</span><strong>@{profile.username}</strong></div>
            <span className="student-arena-free">FREE MEMBER</span>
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
      ) : null)}      {view === 'summary' ? (
        <section className="student-arena-preview" aria-label="Leaderboard preview">
          <div className="student-arena-preview-heading">
            <div><span className="cbt-eyebrow">YOUR STUDENT STANDING</span><h3>Leaderboard preview</h3><p>See how your completed, eligible practice compares with other EDUKEN students.</p></div>
            <a href="/cbt/leaderboard">Open leaderboard <span aria-hidden="true">→</span></a>
          </div>
          {signedIn && profile ? (
            rows.length ? <div className="student-arena-preview-list">{rows.slice(0, 3).map(row => (
              <div className={'student-arena-row' + (row.username === profile.username ? ' is-you' : '')} key={row.rank + '-' + row.username}>
                <span className="student-arena-rank">{row.rank <= 3 ? ['🥇','🥈','🥉'][row.rank - 1] : '#' + row.rank}</span>
                <span className="student-arena-name">@{row.username}{row.username === profile.username && <small>YOU</small>}</span>
                <strong>{Number(row.percentage).toFixed(1)}%</strong>
              </div>
            ))}</div> : loadingRows ? <p className="student-arena-loading" role="status">Loading your leaderboard preview…</p> : <p className="student-arena-empty">Complete an eligible practice or mock to appear in the rankings.</p>
          ) : <p className="student-arena-empty">Sign in above and create your student username to see your personal ranking.</p>}
        </section>
      ) : null}
      {message && signedIn && profile && <p className="student-arena-message" role="alert">{message}</p>}
    </section>
  );
}
