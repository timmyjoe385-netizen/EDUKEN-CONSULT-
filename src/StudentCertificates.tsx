import { useEffect, useState } from "react";
import { api } from "./lib/api";
import "./StudentCertificates.css";

type CertificateProfile = {
  username: string;
  certificate_name?: string | null;
  certificate_name_confirmed_at?: string | null;
};
type StudentNotice = { id: string; title: string; message: string; target_path: string; is_read: boolean; created_at: string };
type PublicChampion = { username_snapshot: string; week_start: string; week_end: string; award_rank: number; score: number; total: number; percentage: number };
type CertificateAward = {
  certificate_id: string;
  week_start: string;
  week_end: string;
  award_rank: number;
  score: number;
  total: number;
  percentage: number;
  status: string;
  issued_at?: string | null;
};

const rankLabel = (rank: number) => rank === 1 ? "1ST PLACE — WEEKLY CBT CHAMPION" : rank === 2 ? "2ND PLACE — FIRST RUNNER-UP" : "3RD PLACE — SECOND RUNNER-UP";

export default function StudentCertificates() {
  const [profile, setProfile] = useState<CertificateProfile | null>(null);
  const [awards, setAwards] = useState<CertificateAward[]>([]);
  const [notices, setNotices] = useState<StudentNotice[]>([]);
  const [champions, setChampions] = useState<PublicChampion[]>([]);
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<CertificateAward | null>(null);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [profileResult, certificateResult, noticeResult, championResult] = await Promise.all([
        api.get("/api/cbt/student-profile"),
        api.get("/api/cbt/certificates"),
        api.get("/api/cbt/notifications"),
        api.get("/api/cbt/weekly-champions"),
      ]);
      setProfile(profileResult.data?.profile || null);
      setAwards(Array.isArray(certificateResult.data?.certificates) ? certificateResult.data.certificates : []);
      setNotices(Array.isArray(noticeResult.data?.notifications) ? noticeResult.data.notifications : []);
      setChampions(Array.isArray(championResult.data?.champions) ? championResult.data.champions : []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Your certificate records could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function confirmName(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.post("/api/cbt/certificate-name", { fullName });
      setNotice("Your certificate name has been confirmed. You will not need to enter it again.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Your name could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <section className="student-certificates"><p>Loading your achievements…</p></section>;

  return (
    <section className="student-certificates" aria-labelledby="student-certificates-title">
      <div className="student-certificates-heading">
        <span className="student-certificates-kicker">YOUR EDUKEN RECOGNITION</span>
        <h2 id="student-certificates-title">My Achievements & Certificates</h2>
        <p>Your official weekly CBT certificates will be kept here so you can revisit and share them.</p>
      </div>

      {profile && !profile.certificate_name_confirmed_at && (
        <form className="certificate-name-form" onSubmit={confirmName}>
          <h3>Confirm your certificate name</h3>
          <p>Enter your full name exactly as you want it printed. Your CBT username remains private to your competition profile and will not replace your certificate name.</p>
          <label htmlFor="certificate-full-name">Full name</label>
          <input id="certificate-full-name" autoComplete="name" value={fullName} onChange={event => setFullName(event.target.value)} minLength={3} maxLength={100} placeholder="e.g. Samuel Adekunle" required />
          <small>Use your first name and surname. You can confirm this once, so check the spelling carefully.</small>
          <button type="submit" disabled={saving}>{saving ? "Saving…" : "Confirm certificate name"}</button>
        </form>
      )}

      {profile?.certificate_name_confirmed_at && (
        <div className="certificate-name-confirmed"><span>✓</span><div><strong>Certificate name confirmed</strong><small>{profile.certificate_name}</small></div></div>
      )}

      {notices.length > 0 && (
        <div className="student-recognition-notices">
          <h3>Recognition notifications</h3>
          {notices.map(notice => <article key={notice.id} className={notice.is_read ? "student-recognition-notice is-read" : "student-recognition-notice"}>
            <div><strong>{notice.title}</strong><p>{notice.message}</p><small>{new Date(notice.created_at).toLocaleString("en-NG")}</small></div>
            {!notice.is_read && <button type="button" onClick={async () => {
              try { await api.post("/api/cbt/notifications/read", { id: notice.id }); setNotices(current => current.map(item => item.id === notice.id ? { ...item, is_read: true } : item)); }
              catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update notification."); }
            }}>Mark read</button>}
          </article>)}
        </div>
      )}

      {champions.length > 0 && (
        <div className="student-weekly-champions">
          <h3>EDUKEN Weekly CBT Champions</h3>
          {champions.map(champion => <div key={champion.week_start + "-" + champion.award_rank}>
            <strong>{["🥇","🥈","🥉"][champion.award_rank - 1]} {champion.username_snapshot}</strong>
            <span>{champion.award_rank === 1 ? "1st Place" : champion.award_rank === 2 ? "2nd Place" : "3rd Place"} · {Number(champion.percentage).toFixed(2)}%</span>
            <small>{champion.week_start} – {champion.week_end}</small>
          </div>)}
        </div>
      )}

      {error && <p className="student-certificates-error" role="alert">{error}</p>}
      {notice && <p className="student-certificates-notice" role="status">{notice}</p>}

      {awards.length ? (
        <div className="student-certificate-list">
          {awards.map(award => (
            <article className="student-certificate-card" key={award.certificate_id}>
              <div className="student-certificate-medal" aria-hidden="true">{award.award_rank === 1 ? "🥇" : award.award_rank === 2 ? "🥈" : "🥉"}</div>
              <div className="student-certificate-info">
                <strong>{rankLabel(award.award_rank)}</strong>
                <span>{new Date(award.week_start + "T00:00:00").toLocaleDateString("en-NG")} – {new Date(award.week_end + "T00:00:00").toLocaleDateString("en-NG")}</span>
                <small>{award.score}/{award.total} · {Number(award.percentage).toFixed(2)}% · {award.certificate_id}</small>
              </div>
              <button type="button" onClick={() => setSelected(award)}>View certificate</button>
            </article>
          ))}
        </div>
      ) : (
        <div className="student-certificates-empty">
          <span aria-hidden="true">🏆</span>
          <strong>Your certificates will appear here.</strong>
          <p>Finish among the weekly Top 3 in an eligible EDUKEN CBT competition to earn an official certificate.</p>
        </div>
      )}

      {selected && (
        <div className="certificate-preview-backdrop" role="dialog" aria-modal="true" aria-label="EDUKEN certificate preview">
          <div className="certificate-preview-actions">
            <button type="button" onClick={() => setSelected(null)}>Close</button>
            <button type="button" onClick={() => window.print()}>Print / Save as PDF</button>
          </div>
          <article className="eduken-certificate-print">
            <div className="certificate-topline"><img className="certificate-brand-logo" src="/icons/icon.svg" alt="EDUKEN CONSULT logo" /><div><strong>EDUKEN CONSULT</strong><small>LEARN · COMPETE · IMPROVE</small></div><div className="certificate-seal">EDUKEN<br/>CBT</div></div>
            <div className="certificate-main">
              <h1>CERTIFICATE</h1><h2>OF ACHIEVEMENT</h2>
              <p>This certificate is proudly presented to</p>
              <div className="certificate-recipient">{profile?.certificate_name || "Student Name"}</div>
              <p>In recognition of outstanding performance as</p>
              <div className="certificate-rank">{rankLabel(selected.award_rank)}</div><div className="certificate-award-decoration" aria-hidden="true"><span>❧</span><strong>🏆</strong><span>❧</span></div>
              <h3>EDUKEN Weekly CBT Competition</h3>
              <p>Week: {new Date(selected.week_start + "T00:00:00").toLocaleDateString("en-NG")} – {new Date(selected.week_end + "T00:00:00").toLocaleDateString("en-NG")} &nbsp; | &nbsp; Score: {selected.percentage}%</p>
              <em>Your dedication and hard work inspire excellence!</em>
            </div>
            <div className="certificate-footer"><div className="certificate-verify"><strong>SCAN TO VERIFY</strong><a href={`https://eduken-consult.timmy385.workers.dev/verify/certificate/${encodeURIComponent(selected.certificate_id)}`} target="_blank" rel="noreferrer"><img className="certificate-qr" src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=1&data=${encodeURIComponent(`https://eduken-consult.timmy385.workers.dev/verify/certificate/${selected.certificate_id}`)}`} alt="QR code to verify this EDUKEN certificate" loading="eager" /><small>Open verification page</small></a><small>{selected.certificate_id}</small></div><div className="certificate-signature"><strong>EDUKEN Team</strong><small>Authorised Signature</small><small>EDUKEN CONSULT</small></div><div className="certificate-id"><small>Certificate ID:</small><strong>{selected.certificate_id}</strong></div></div>
          </article>
          <p className="certificate-print-note">Use your device's print menu and choose “Save as PDF” to keep a PDF copy. This preview is available for approved awards only.</p>
        </div>
      )}
    </section>
  );
}
