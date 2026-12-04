import { useEffect, useState } from "react";
import { api } from "./lib/api";

type Candidate = {
  user_id: string; username: string; award_rank: number; score: number; total: number;
  percentage: number; duration_seconds: number | null; submitted_at: string;
  week_start: string; week_end: string; certificate_name: string | null;
  certificate_name_confirmed: boolean;
};

export default function CbtWeeklyRecognitionAdmin() {
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [weekStart, setWeekStart] = useState(() => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(new Date());
    const localDate = Object.fromEntries(parts.map(part => [part.type, part.value]));
    const monday = new Date(Date.UTC(Number(localDate.year), Number(localDate.month) - 1, Number(localDate.day)));
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7) - 7);
    return monday.toISOString().slice(0, 10);
  });

  async function load() {
    setLoading(true); setError("");
    try {
      const result = await api.get("/api/admin/cbt/weekly-recognition/candidates?weekStart=" + encodeURIComponent(weekStart));
      setCandidates(Array.isArray(result.data?.candidates) ? result.data.candidates : []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load weekly candidates.");
    } finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, [weekStart]);

  async function approve(candidate: Candidate) {
    const confirmed = window.confirm("Approve @" + candidate.username + " as weekly position #" + candidate.award_rank + "? This will create their certificate record.");
    if (!confirmed) return;
    setBusy(candidate.user_id); setError(""); setMessage("");
    try {
      const result = await api.post("/api/admin/cbt/weekly-recognition/approve", {
        userId: candidate.user_id, rank: candidate.award_rank, weekStart,
      });
      setMessage("Approved @" + candidate.username + ". Certificate record " + result.data.award.certificate_id + " created.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not approve this award.");
    } finally { setBusy(""); }
  }

  return <section className="system-settings-panel" style={{ marginTop: 24 }}>
    <div className="analytics-toolbar" style={{ flexWrap: "wrap" }}>
      <div><span className="tag">EDUKEN CBT</span><h2>Weekly Top 3 Recognition</h2><p>Review the verified candidates and approve each certificate before it becomes available to the student.</p></div>
      <label style={{ display: "grid", gap: 5 }}>Competition week starts
        <input type="date" value={weekStart} onChange={event => setWeekStart(event.target.value)} />
      </label>
    </div>
    {error && <p role="alert" style={{ color: "#a32626" }}>{error}</p>}
    {message && <p role="status" style={{ color: "#17683c" }}>{message}</p>}
    {loading ? <p>Loading eligible students…</p> : candidates.length ? candidates.map(candidate => <div className="system-setting-row" key={candidate.user_id}>
      <span className="system-setting-copy">
        <b>{["🥇","🥈","🥉"][candidate.award_rank - 1]} #{candidate.award_rank} · @{candidate.username}</b>
        <small>{candidate.score}/{candidate.total} · {Number(candidate.percentage).toFixed(2)}% · {candidate.certificate_name_confirmed ? candidate.certificate_name : "Certificate name not confirmed"}</small>
      </span>
      <button type="button" className="secondary" disabled={!candidate.certificate_name_confirmed || busy === candidate.user_id} onClick={() => void approve(candidate)}>
        {busy === candidate.user_id ? "Approving…" : candidate.certificate_name_confirmed ? "Approve certificate" : "Awaiting student name"}
      </button>
    </div>) : <div className="admin-empty">No eligible full-mock candidates were found for this competition week.</div>}
    <p className="system-settings-footnote">Only each student's best completed, server-graded 180-question mock is ranked. Public usernames are used for competition identity; confirmed full names are used only for certificate records. Admin approval is required.</p>
  </section>;
}
