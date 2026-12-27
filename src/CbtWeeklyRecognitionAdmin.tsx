import { useEffect, useState } from "react";
import { api } from "./lib/api";

type Candidate = {
  user_id: string; username: string; award_rank: number; score: number; total: number;
  percentage: number; duration_seconds: number | null; submitted_at: string;
  week_start: string; week_end: string; certificate_name: string | null;
  certificate_name_confirmed: boolean;
  certificate_name_status?: "pending" | "verified" | "rejected" | null;
  certificate_name_submitted_at?: string | null;
  certificate_name_submission_source?: "student_portal" | "legacy_profile" | "admin_recovered" | null;
  certificate_status?: "pending" | "approved" | "issued" | "revoked" | null;
  certificate_id?: string | null;
};

function lastCompletedNigeriaWeekStart() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const localDate = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const monday = new Date(Date.UTC(Number(localDate.year), Number(localDate.month) - 1, Number(localDate.day)));
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7) - 7);
  return monday.toISOString().slice(0, 10);
}

export default function CbtWeeklyRecognitionAdmin() {
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [weekStart, setWeekStart] = useState(lastCompletedNigeriaWeekStart);
  const maxWeekStart = lastCompletedNigeriaWeekStart();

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

  return <section className="system-settings-panel" style={{ marginTop: 24 }}>
    <div className="analytics-toolbar" style={{ flexWrap: "wrap" }}>
      <div><span className="tag">EDUKEN CBT</span><h2>Weekly Top 3 Recognition</h2><p>The system ranks completed, server-graded 180-question mocks and automatically issues certificates to eligible Top 3 students with a submitted full name.</p></div>
      <label style={{ display: "grid", gap: 5 }}>Competition week starts
        <input
          type="date"
          value={weekStart}
          max={maxWeekStart}
          onChange={event => {
            const next = event.target.value;
            if (!next) return;
            if (next > maxWeekStart || new Date(next + "T00:00:00Z").getUTCDay() !== 1) {
              setError("Select a Monday from a fully completed competition week.");
              return;
            }
            setError("");
            setWeekStart(next);
          }}
        />
        <small>Only completed Monday–Sunday weeks are available. Latest eligible week: {maxWeekStart}.</small>
      </label>
    </div>
    {error && <p role="alert" style={{ color: "#a32626" }}>{error}</p>}
    {message && <p role="status" style={{ color: "#17683c" }}>{message}</p>}
    {loading ? <p>Loading eligible students…</p> : candidates.length ? candidates.map(candidate => <div className="system-setting-row" key={candidate.user_id}>
      <span className="system-setting-copy">
        <b>{["🥇","🥈","🥉"][candidate.award_rank - 1]} #{candidate.award_rank} · @{candidate.username}</b>
        <small>{candidate.score}/{candidate.total} · {Number(candidate.percentage).toFixed(2)}% · {candidate.certificate_name || "Certificate name not submitted"}</small>
        <small>{candidate.certificate_name_status === "verified" ? "Name verified" : candidate.certificate_name_status === "pending" ? "Name submitted · awaiting automatic processing" : candidate.certificate_name_status === "rejected" ? "Previous name submission rejected" : "No name submission on record"}</small>
        {candidate.certificate_name_submission_source && <small>{candidate.certificate_name_submission_source === "admin_recovered" ? "Recovered by admin from original source" : candidate.certificate_name_submission_source === "legacy_profile" ? "Recovered from existing student profile" : "Student portal submission"}</small>}
        {candidate.certificate_name_submitted_at && <small>Submitted {new Date(candidate.certificate_name_submitted_at).toLocaleString("en-NG")}</small>}
        {candidate.certificate_status === "approved" || candidate.certificate_status === "issued" ? <small>Certificate generated automatically · {candidate.certificate_id}</small> : null}
      </span>
    </div>) : <div className="admin-empty">No eligible full-mock candidates were found for this competition week.</div>}
    <p className="system-settings-footnote">Only each student's best completed, server-graded 180-question mock is ranked. A student's submitted full certificate name is treated as their confirmation. The daily automated processor issues the certificate, creates the student notification and publishes the weekly recognition entry. Students without a submitted name remain safely on hold; no name is guessed. This page is a read-only status view. Students only need to submit their full certificate name once.</p>
  </section>;
}
