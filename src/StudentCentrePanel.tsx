import { useCallback, useEffect, useState } from 'react';
import { api } from './lib/api';
import { formatNigeriaDate } from './lib/date-format';

type Centre = { id: string; name: string; location: string; centre_type: string; status: string; invite_code_last4?: string | null; created_at?: string };
type Student = { username: string; attempts: number; questions: number; correct: number; accuracy: number; last_active: string | null; subjects: Array<{ subject: string; attempts: number; questions: number; correct: number; accuracy: number }> };
type Dashboard = { centre: { id: string; name: string; location: string }; summary: { students: number; attempts: number; questions: number; accuracy: number }; students: Student[] };

export default function StudentCentrePanel() {
  const [applications, setApplications] = useState<Centre[]>([]);
  const [membership, setMembership] = useState<any>(null);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [centreType, setCentreType] = useState('tutorial_centre');
  const [inviteCode, setInviteCode] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const result = await api.edgeFunction('eduken-centres', 'GET', undefined, 'mine');
      setApplications(result.data?.applications || []);
      setMembership(result.data?.membership || null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Centre information is temporarily unavailable.');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    // Only the verified centre owner receives the cohort dashboard.
    // A student member can see their own membership status, never other students' records.
    const ownedApproved = applications.find(item => item.status === 'approved');
    const centreId = ownedApproved?.id;
    if (!centreId) { setDashboard(null); return; }
    let active = true;
    api.edgeFunction('eduken-centres', 'GET', undefined, 'dashboard?centre_id=' + encodeURIComponent(centreId))
      .then(result => { if (active) setDashboard(result.data as Dashboard); })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Centre dashboard could not load.'); });
    return () => { active = false; };
  }, [membership, applications]);

  const submit = async (action: 'apply' | 'join' | 'leave') => {
    setBusy(true); setError(''); setMessage('');
    try {
      if (action === 'apply') {
        await api.edgeFunction('eduken-centres', 'POST', { name, location, centre_type: centreType }, 'apply');
        setName(''); setLocation('');
        setMessage('Your centre application has been submitted for EDUKEN review.');
      } else if (action === 'join') {
        await api.edgeFunction('eduken-centres', 'POST', { invite_code: inviteCode, consent }, 'join');
        setInviteCode(''); setConsent(false);
        setMessage('You have joined the centre. Your EDUKEN learning activity is now shared with its approved owner.');
      } else {
        await api.edgeFunction('eduken-centres', 'POST', {}, 'leave');
        setDashboard(null);
        setMessage('You have left the centre. Its dashboard will no longer show your activity.');
      }
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The request could not be completed.');
    } finally { setBusy(false); }
  };

  const activeApplication = applications.find(item => item.status === 'approved' || item.status === 'pending');
  return <section className="student-study-goal" aria-labelledby="student-centre-title">
    <div className="student-progress-recent-heading">
      <strong id="student-centre-title">School / Tutorial Centre</strong>
      <span>Optional · student-controlled sharing</span>
    </div>
    <p className="student-progress-footnote">Join only if your school or tutorial centre has been approved by EDUKEN. Your centre can see your EDUKEN username and saved learning performance, not your email, phone number or private account details.</p>
    {message ? <p className="student-progress-status" role="status">{message}</p> : null}
    {error ? <p className="student-arena-message" role="alert">{error}</p> : null}
    {membership?.eduken_centres ? <div className="student-progress-attempt">
      <span><strong>{membership.eduken_centres.name}</strong><small>{membership.eduken_centres.location} · Joined {formatNigeriaDate(membership.joined_at, 'date')}</small></span>
      <button className="cbt-secondary-button" type="button" disabled={busy} onClick={() => void submit('leave')}>Leave centre</button>
    </div> : <div className="student-study-goal-controls">
      <label htmlFor="student-centre-code">Join with an invite code</label>
      <input id="student-centre-code" value={inviteCode} onChange={event => setInviteCode(event.target.value.toUpperCase())} maxLength={10} placeholder="10-character code" />
      <label><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} /> I agree to share my EDUKEN username and learning performance with this centre.</label>
      <button className="cbt-secondary-button" type="button" disabled={busy || inviteCode.trim().length !== 10 || !consent} onClick={() => void submit('join')}>{busy ? 'Please wait…' : 'Join centre'}</button>
    </div>}
    {dashboard ? <>
      <div className="student-progress-metrics">
        <article><span>Students</span><strong>{dashboard.summary.students}</strong></article>
        <article><span>Completed attempts</span><strong>{dashboard.summary.attempts}</strong></article>
        <article><span>Questions answered</span><strong>{dashboard.summary.questions.toLocaleString()}</strong></article>
        <article><span>Overall accuracy</span><strong>{dashboard.summary.accuracy.toFixed(1)}%</strong></article>
      </div>
      <strong>Centre learning overview</strong>
      {dashboard.students.map(student => <div className="student-progress-attempt" key={student.username}>
        <span><strong>@{student.username}</strong><small>{student.attempts} attempts · {student.questions} questions · Last active {student.last_active ? formatNigeriaDate(student.last_active, 'date') : 'No completed attempts'}</small></span>
        <span className="student-progress-result"><strong>{student.accuracy.toFixed(1)}%</strong><small>accuracy</small></span>
      </div>)}
    </> : null}
    {!membership && !activeApplication ? <details>
      <summary>Register a school or tutorial centre</summary>
      <div className="student-study-goal-controls">
        <label htmlFor="student-centre-name">School / centre name</label>
        <input id="student-centre-name" value={name} onChange={event => setName(event.target.value)} maxLength={120} />
        <label htmlFor="student-centre-location">Location</label>
        <input id="student-centre-location" value={location} onChange={event => setLocation(event.target.value)} maxLength={160} placeholder="Town / city, state" />
        <label htmlFor="student-centre-type">Centre type</label>
        <select id="student-centre-type" value={centreType} onChange={event => setCentreType(event.target.value)}><option value="tutorial_centre">Tutorial centre</option><option value="school">School</option></select>
        <button className="cbt-secondary-button" type="button" disabled={busy || name.trim().length < 2 || location.trim().length < 2} onClick={() => void submit('apply')}>{busy ? 'Submitting…' : 'Submit for EDUKEN approval'}</button>
      </div>
    </details> : null}
    {activeApplication && !membership ? <p className="student-progress-footnote">Your {activeApplication.centre_type === 'school' ? 'school' : 'tutorial centre'} application for <strong>{activeApplication.name}</strong> is {activeApplication.status}. {activeApplication.status === 'approved' ? `The centre is approved. Its invite code ends in ${activeApplication.invite_code_last4 || '••••'}; contact EDUKEN support if the owner needs the code reissued.` : 'Invite codes become available only after approval.'}</p> : null}
  </section>;
}
