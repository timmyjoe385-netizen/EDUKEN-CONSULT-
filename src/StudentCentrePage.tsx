import AcademyNavigation from './components/AcademyNavigation';
import StudentCentrePanel from './StudentCentrePanel';
import './cbt.css';

export default function StudentCentrePage() {
  return (
    <div className="cbt-page cbt-dashboard-page cbt-centre-page">
      <AcademyNavigation />
      <main className="cbt-dashboard-main">
        <a className="cbt-centre-back" href="/cbt">← Back to CBT dashboard</a>
        <section className="cbt-centre-intro">
          <span className="cbt-eyebrow">EDUKEN SCHOOL PARTNERSHIPS</span>
          <h1>Schools & Tutorial Centres</h1>
          <p>Connect an approved school or tutorial centre to a student's EDUKEN learning activity. Participation is optional and student-controlled.</p>
        </section>
        <StudentCentrePanel />
      </main>
    </div>
  );
}
