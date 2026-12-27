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

  async function recordRecoveredName(candidate: Candidate) {
    const fullName = window.prompt(
      "Enter the full certificate name exactly as shown in the original submission source for @" + candidate.username + ". Do not guess."
    );
    if (!fullName?.trim()) return;
    setBusy(candidate.user_id); setError(""); setMessage("");
    try {
      await api.post("/api/admin/cbt/weekly-recognition/record-name", {
        userId: candidate.user_id,
        fullName: fullName.trim(),
      });
      setMessage("Recovered name recorded as pending for @" + candidate.username + ". Verify the spelling before certificate approval.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not record the recovered certificate name.");
    } finally { setBusy(""); }
  }

  async function approve(candidate: Candidate) {
    const confirmed = window.confirm(
      "Approve the certificate name for @" + candidate.username +
      " and issue the official weekly certificate for position #" + candidate.award_rank +
      "? Check the full name and spelling before confirming."
    );
    if (!confirmed) return;
    setBusy(candidate.user_id); setError(""); setMessage("");
    try {
      // Name review and award approval are one deliberate admin action.
      // If award creation fails after name verification, the verified state is
      // retained and this same button can safely retry the award approval.
      if (!candidate.certificate_name_confirmed) {
        if (candidate.certificate_name_status !== "pending" || !candidate.certificate_name) {
          throw new Error("A submitted certificate name is required before approval.");
        }
        await api.post("/api/admin/cbt/weekly-recognition/verify-name", { userId: candidate.user_id });
      }
      const result = await api.post("/api/admin/cbt/weekly-recognition/approve", {
        userId: candidate.user_id, rank: candidate.award_rank, weekStart,
      });
      setMessage("Approved @" + candidate.username + ". Certificate record " + result.data.award.certificate_id + " created.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not approve this certificate.");
      await load();
    } finally { setBusy(""); }
  }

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
      <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {!candidate.certificate_name && <button type="button" className="secondary" disabled={busy === candidate.user_id} onClick={() => void recordRecoveredName(candidate)}>Record recovered name</button>}
        <button type="button" className="secondary" disabled={(!candidate.certificate_name_confirmed && (candidate.certificate_name_status !== "pending" || !candidate.certificate_name)) || candidate.certificate_status === "approved" || candidate.certificate_status === "issued" || busy === candidate.user_id} onClick={() => void approve(candidate)}>
          {busy === candidate.user_id ? "Approving…" : candidate.certificate_status === "approved" || candidate.certificate_status === "issued" ? "Certificate generated" : candidate.certificate_name_confirmed ? "Approve & issue certificate" : "Approve name & issue certificate"}
        </button>
      </span>
    </div>) : <div className="admin-empty">No eligible full-mock candidates were found for this competition week.</div>}
    <p className="system-settings-footnote">Only each student's best completed, server-graded 180-question mock is ranked. A student's submitted full certificate name is treated as their confirmation. The daily automated processor issues the certificate, creates the student notification and publishes the weekly recognition entry. Students without a submitted name remain safely on hold; no name is guessed. Admin controls are reserved for exceptional recovery only.</p>
  </section>;
}
