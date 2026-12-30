import { useCallback, useEffect, useState } from 'react';
import { Flame, Target } from 'lucide-react';
import { api } from './lib/api';

type StudyGoal = {
  target_questions: number;
  today_questions: number;
  today_goal_met: boolean;
  current_streak: number;
  longest_streak: number;
};

type Props = { username: string };

export default function StudentStreakBar({ username }: Props) {
  const [goal, setGoal] = useState<StudyGoal | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const refresh = useCallback(async () => {
    if (!username) return;
    try {
      const result = await api.get('/api/cbt/study-goals');
      setGoal(result.data?.progress || null);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => {
    if (!username) {
      setGoal(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    void refresh();
    const handleProgressUpdate = () => { void refresh(); };
    window.addEventListener('eduken:cbt-progress-updated', handleProgressUpdate);
    window.addEventListener('focus', handleProgressUpdate);
    return () => {
      window.removeEventListener('eduken:cbt-progress-updated', handleProgressUpdate);
      window.removeEventListener('focus', handleProgressUpdate);
    };
  }, [username, refresh]);

  if (!username) return null;

  return (
    <aside className="student-streak-bar" aria-label="Your study streak">
      <div className="student-streak-bar-identity">
        <Flame size={19} aria-hidden="true" />
        <span><strong>{loading ? '…' : error ? '—' : goal?.current_streak ?? 0}</strong><small>day streak</small></span>
      </div>
      <div className="student-streak-bar-progress">
        <Target size={17} aria-hidden="true" />
        <span><strong>{loading ? 'Loading today’s target…' : error ? 'Study goal unavailable' : goal ? `${goal.today_questions} / ${goal.target_questions} questions today` : 'Daily goal not set yet'}</strong><small>{goal?.today_goal_met ? 'Daily target completed — great work!' : 'Keep going to protect your streak'}</small></span>
      </div>
      <a href="#student-study-goal-title">View goal</a>
    </aside>
  );
}
