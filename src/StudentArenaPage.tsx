import { useCallback } from 'react';
import AcademyNavigation from './components/AcademyNavigation';
import CbtIdentityGate from './CbtIdentityGate';
import StudentArena from './StudentArena';
import './cbt.css';

export default function StudentArenaPage() {
  const handleIdentityReady = useCallback(() => undefined, []);
  return (
    <div className="cbt-page cbt-dashboard-page cbt-arena-page">
      <AcademyNavigation />
      <main className="cbt-dashboard-main">
        <a className="cbt-centre-back" href="/cbt">← Back to CBT dashboard</a>
        <section className="cbt-centre-intro">
          <span className="cbt-eyebrow">EDUKEN STUDENT ARENA</span>
          <h1>Leaderboard & Achievements</h1>
          <p>View official weekly recognition, your certificates and the live EDUKEN student rankings.</p>
        </section>
        <div className="cbt-dashboard-identity"><CbtIdentityGate onReady={handleIdentityReady} /></div>
        <StudentArena view="full" />
      </main>
    </div>
  );
}
