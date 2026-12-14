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

  async function verifyName(candidate: Candidate) {
    const confirmed = window.confirm("Verify the submitted certificate name for @" + candidate.username + "? Check the spelling before confirming.");
    if (!confirmed) return;
    setBusy(candidate.user_id); setError(""); setMessage("");
    try {
      await api.post("/api/admin/cbt/weekly-recognition/verify-name", { userId: candidate.user_id });
      setMessage("Certificate name verified for @" + candidate.username + ". You can now approve the certificate.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not verify this certificate name.");
    } finally { setBusy(""); }
  }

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
      <div><span className="tag">EDUKEN CBT</span><h2>Weekly Top 3 Recognition</h2><p>Verified winners receive certificates automatically. Use this page to verify first-time names and handle exceptions.</p></div>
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
        <small>{candidate.certificate_name_status === "verified" ? "Name verified" : candidate.certificate_name_status === "pending" ? "Name submitted · awaiting admin verification" : candidate.certificate_name_status === "rejected" ? "Previous name submission rejected" : "No name submission on record"}</small>
        {candidate.certificate_name_submission_source && <small>{candidate.certificate_name_submission_source === "admin_recovered" ? "Recovered by admin from original source" : candidate.certificate_name_submission_source === "legacy_profile" ? "Recovered from existing student profile" : "Student portal submission"}</small>}
        {candidate.certificate_name_submitted_at && <small>Submitted {new Date(candidate.certificate_name_submitted_at).toLocaleString("en-NG")}</small>}
        {candidate.certificate_status === "approved" || candidate.certificate_status === "issued" ? <small>Certificate generated automatically · {candidate.certificate_id}</small> : null}
      </span>
      <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {!candidate.certificate_name && <button type="button" className="secondary" disabled={busy === candidate.user_id} onClick={() => void recordRecoveredName(candidate)}>Record recovered name</button>}
        <button type="button" className="secondary" disabled={candidate.certificate_name_status !== "pending" || !candidate.certificate_name || candidate.certificate_name_confirmed || busy === candidate.user_id} onClick={() => void verifyName(candidate)}>
          {busy === candidate.user_id ? "Saving…" : candidate.certificate_name_status === "pending" ? "Verify name" : "Name not ready"}
        </button>
        <button type="button" className="secondary" disabled={!candidate.certificate_name_confirmed || candidate.certificate_status === "approved" || candidate.certificate_status === "issued" || busy === candidate.user_id} onClick={() => void approve(candidate)}>
          {busy === candidate.user_id ? "Saving…" : candidate.certificate_status === "approved" || candidate.certificate_status === "issued" ? "Certificate generated" : candidate.certificate_name_confirmed ? "Issue certificate now" : "Awaiting verification"}
        </button>
      </span>
    </div>) : <div className="admin-empty">No eligible full-mock candidates were found for this competition week.</div>}
    <p className="system-settings-footnote">Only each student's best completed, server-graded 180-question mock is ranked. Verified names are used automatically to generate certificates and student notifications. Unverified names are held for review; no student should submit the same name again. Admin recovery is only for names confirmed from an original source.</p>
  </section>;
}
