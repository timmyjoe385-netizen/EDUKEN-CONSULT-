import { formatNigeriaDate } from './lib/date-format';
import { useEffect, useMemo, useState } from 'react';
import { api } from './lib/api';

type Attempt = {
  mode: string;
  activity_type?: 'standard' | 'daily';
  subject: string;
  score: number;
  total: number;
  submitted_at: string;
  duration_seconds: number | null;
};
type Mistake = {
  id: string;
  question_id: string;
  subject: string;
  question_snapshot: { prompt?: string; options?: string[]; correctOption?: string; explanation?: string };
  last_selected_answer: string | null;
  times_wrong: number;
  first_missed_at: string;
  last_missed_at: string;
  resolved_at: string | null;
};
type ArenaSummary = {
  username?: string;
  national_rank: number | null;
  best_mock_score: number | null;
  best_mock_total: number | null;
  best_mock_percentage: number | null;
  attempts_count: number;
  questions_attempted: number;
  overall_accuracy: number;
  recent_accuracy: number | null;
  previous_accuracy: number | null;
  improvement_percentage_points: number | null;
};

export default function StudentProgress() {
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [mistakes, setMistakes] = useState<Mistake[]>([]);
  const [mistakeError, setMistakeError] = useState('');
  const [resolvingMistake, setResolvingMistake] = useState('');
  const [summary, setSummary] = useState<ArenaSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      api.get('/api/cbt/attempts'),
      api.get('/api/cbt/arena/summary'),
      api.get('/api/cbt/mistake-notebook'),
    ]).then(([history, overview, notebook]) => {
      if (!active) return;
      if (history.status === 'fulfilled') {
        const items = Array.isArray(history.value.data?.items) ? history.value.data.items : [];
        setAttempts(items.filter((item: Attempt) =>
          Number.isFinite(Number(item.score)) &&
          Number.isFinite(Number(item.total)) &&
          Number(item.total) > 0
        ));
      }
      if (overview.status === 'fulfilled') {
        setSummary(overview.value.data?.summary || null);
      }
      if (notebook.status === 'fulfilled') {
        setMistakes(Array.isArray(notebook.value.data?.items) ? notebook.value.data.items : []);
      } else {
        setMistakeError(notebook.reason instanceof Error ? notebook.reason.message : 'Your Mistake Notebook is temporarily unavailable.');
      }
      if (history.status === 'rejected' && overview.status === 'rejected') {
        const reason = history.reason || overview.reason;
        setError(reason instanceof Error ? reason.message : 'Your progress is temporarily unavailable.');
      } else if (history.status === 'rejected') {
        setWarning('Your recent practice history is temporarily unavailable. Your performance summary is still shown.');
      } else if (overview.status === 'rejected') {
        setWarning('Your ranking summary is temporarily unavailable. Your saved practice history is still shown.');
      }
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const summaryFallback = useMemo(() => {
    const questions = attempts.reduce((sum, item) => sum + Number(item.total), 0);
    const correct = attempts.reduce((sum, item) => sum + Number(item.score), 0);
    const best = attempts.reduce((value, item) => Math.max(value, Number(item.score) / Number(item.total) * 100), 0);
    const subjects = new Set(attempts.map(item => item.subject).filter(Boolean));
    return {
      count: attempts.length,
      questions,
      accuracy: questions ? correct / questions * 100 : 0,
      best,
      subjects: subjects.size,
    };
  }, [attempts]);

  const accuracy = summary ? Number(summary.overall_accuracy || 0) : summaryFallback.accuracy;
  const questions = summary ? Number(summary.questions_attempted || 0) : summaryFallback.questions;
  const attemptsCount = summary ? Number(summary.attempts_count || 0) : summaryFallback.count;
  const improvement = summary?.improvement_percentage_points;

  return (
    <section className="student-progress" aria-labelledby="student-progress-title">
      <div className="student-progress-heading">
        <div>
          <span className="cbt-eyebrow">YOUR LEARNING DASHBOARD</span>
          <h3 id="student-progress-title">Your progress so far</h3>{summary?.username && <span className="cbt-session-identity">@{summary.username}</span>}
          <p>Personal performance and ranking from your saved, server-graded attempts.</p>
        </div>
      </div>
      {loading ? (
        <p className="student-progress-status" role="status">Loading your progress…</p>
      ) : error ? (
        <p className="student-arena-message" role="alert">{error}</p>
      ) : attempts.length === 0 && !summary && mistakes.length === 0 ? (
        <div className="student-arena-empty">Your progress will appear here after you complete a practice session while signed in. Guest practice remains available, but guest attempts are not attached to your competition profile.</div>
      ) : (
        <>
          {warning ? <p className="student-arena-message" role="status">{warning}</p> : null}
          <div className="student-progress-metrics">
            <article><span>National rank</span><strong>{summary?.national_rank ? '#' + Number(summary.national_rank).toLocaleString() : '—'}</strong></article>
            <article><span>Best 180-question mock</span><strong>{summary?.best_mock_percentage != null ? Number(summary.best_mock_percentage).toFixed(1) + '%' : '—'}</strong></article>
            <article><span>Overall accuracy</span><strong>{accuracy.toFixed(1)}%</strong></article>
            <article><span>Questions attempted</span><strong>{questions.toLocaleString()}</strong></article>
          </div>
          <div className="student-progress-trend">
            <span><strong>Improvement</strong><small>Latest 5 attempts compared with the previous 5</small></span>
            <strong className={improvement == null ? '' : Number(improvement) > 0 ? 'positive' : Number(improvement) < 0 ? 'negative' : ''}>
              {improvement == null ? 'Not enough attempts yet' : (Number(improvement) > 0 ? '+' : '') + Number(improvement).toFixed(1) + ' percentage points'}
            </strong>
          </div>
          <div className="student-progress-recent">
            <div className="student-progress-recent-heading">
              <strong>Recent practice</strong>
              <span>{summaryFallback.subjects} {summaryFallback.subjects === 1 ? 'subject' : 'subjects'} covered · {attemptsCount.toLocaleString()} saved attempts</span>
            </div>
            {attempts.length === 0 ? <p className="student-progress-status">No saved practice attempts are available yet.</p> : attempts.slice(0, 5).map((item, index) => {
              const percentage = Number(item.score) / Number(item.total) * 100;
              return (
                <div className="student-progress-attempt" key={item.submitted_at + '-' + index}>
                  <span><strong>{item.activity_type === 'daily' ? `Daily Free Practice · ${item.subject}` : item.subject || (item.mode === 'mock' ? 'Mixed mock' : 'Practice')}</strong><small>{formatNigeriaDate(item.submitted_at, 'date')}</small></span>
                  <span className="student-progress-result"><strong>{percentage.toFixed(1)}%</strong><small>{item.score}/{item.total}</small></span>
                </div>
              );
            })}
          </div>
          <section className="student-mistake-notebook" aria-labelledby="student-mistake-notebook-title">
            <div className="student-progress-recent-heading">
              <strong id="student-mistake-notebook-title">Mistake Notebook</strong>
              <span>{mistakes.filter(item => !item.resolved_at).length} to revisit · saved from your graded attempts</span>
            </div>
            <p className="student-progress-footnote">Questions you answered incorrectly are saved here automatically. Review the correct answer and explanation, then mark a question as learned when you are confident.</p>
            {mistakeError ? <p className="student-arena-message" role="status">{mistakeError}</p> : null}
            {mistakes.length === 0 ? <p className="student-progress-status">No mistakes saved yet. Complete a signed-in practice session and your incorrect answers will appear here.</p> : mistakes.map(item => {
              const snapshot = item.question_snapshot || {};
              const correctIndex = ['A', 'B', 'C', 'D'].indexOf(String(snapshot.correctOption || '').toUpperCase());
              return (
                <article className="student-mistake-item" key={item.id}>
                  <div className="student-progress-attempt">
                    <span><strong>{item.subject || 'Practice question'}</strong><small>Missed {formatNigeriaDate(item.last_missed_at, 'date')} · Incorrect {item.times_wrong} {item.times_wrong === 1 ? 'time' : 'times'}</small></span>
                    <span className="student-progress-result"><strong>{item.resolved_at ? 'Learned' : 'To revisit'}</strong></span>
                  </div>
                  <p><strong>{snapshot.prompt || 'Question text unavailable'}</strong></p>
                  {Array.isArray(snapshot.options) && snapshot.options.length ? <ol type="A">{snapshot.options.map((option, index) => <li key={index}>{option}{index === correctIndex ? ' ✓ Correct answer' : ''}</li>)}</ol> : null}
                  {item.last_selected_answer ? <small>Your last answer: {item.last_selected_answer}</small> : null}
                  {snapshot.explanation ? <p>{snapshot.explanation}</p> : null}
                  {!item.resolved_at ? <button className="cbt-secondary-button" disabled={resolvingMistake === item.id} onClick={async () => {
                    setResolvingMistake(item.id);
                    setMistakeError('');
                    try {
                      await api.post('/api/cbt/mistake-notebook/learned', { id: item.id });
                      setMistakes(current => current.map(entry => entry.id === item.id ? { ...entry, resolved_at: new Date().toISOString() } : entry));
                    } catch (error) {
                      setMistakeError(error instanceof Error ? error.message : 'Could not update this notebook item. Please try again.');
                    } finally {
                      setResolvingMistake('');
                    }
                  }}>{resolvingMistake === item.id ? 'Saving…' : 'Mark as learned'}</button> : null}
                </article>
              );
            })}
          </section>
        </>
      )}
      <small className="student-progress-footnote">Rank is based on your best qualifying 180-question mock. Progress includes saved attempts only, not guest or local sample sessions.</small>
    </section>
  );
}
