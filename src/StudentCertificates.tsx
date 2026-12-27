import { useEffect, useState } from "react";
import { api } from "./lib/api";
import qrcode from "./lib/qrcode-generator.js";
import "./StudentCertificates.css";

type CertificateProfile = {
  username: string;
  certificate_name?: string | null;
  certificate_name_confirmed_at?: string | null;
};
type StudentNotice = { id: string; title: string; message: string; target_path: string; is_read: boolean; created_at: string };
type PublicChampion = { username_snapshot: string; week_start: string; week_end: string; award_rank: number; recognition_label?: string | null; score: number; total: number; percentage: number };
type CertificateAward = {
  certificate_id: string;
  certificate_name_snapshot: string;
  week_start: string;
  week_end: string;
  award_rank: number;
  recognition_label?: string | null;
  status: string;
  issued_at?: string | null;
  is_test?: boolean;
};

const rankLabel = (rank: number) => rank === 1 ? "1ST PLACE — WEEKLY CBT CHAMPION" : rank === 2 ? "2ND PLACE — FIRST RUNNER-UP" : "3RD PLACE — SECOND RUNNER-UP";
const awardLabel = (rank: number, recognitionLabel?: string | null) => recognitionLabel?.trim() || rankLabel(rank);

function loadCertificateImage(src: string, description: string, timeoutMs = 15000): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      image.onload = null;
      image.onerror = null;
      if (error) reject(error);
      else resolve(image);
    };
    const timeout = window.setTimeout(
      () => finish(new Error(`The ${description} took too long to load. Please retry.`)),
      timeoutMs,
    );
    image.onload = () => finish();
    image.onerror = () => finish(new Error(`The ${description} could not be loaded. Please retry.`));
    image.src = src;
  });
}
function pdfFromJpeg(dataUrl: string, width: number, height: number): Blob {
  const raw = atob(dataUrl.split(",")[1] || ""); const jpeg = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) jpeg[i] = raw.charCodeAt(i);
  const enc = new TextEncoder(); const txt = (s: string) => enc.encode(s);
  const a = txt("4 0 obj\n<< /Type /XObject /Subtype /Image /Width " + width + " /Height " + height + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpeg.length + " >>\nstream\n");
  const b = txt("\nendstream\nendobj\n"); const image = new Uint8Array(a.length + jpeg.length + b.length);
  image.set(a,0); image.set(jpeg,a.length); image.set(b,a.length+jpeg.length);
  const contentStream = txt("q 842 0 0 560.67 0 0 cm /Im0 Do Q\n");
  const objs = [
    txt("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"),
    txt("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n"),
    txt("3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 560.67] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n"),
    image,
    (() => {
      const objectStart = txt("5 0 obj\n<< /Length " + contentStream.length + " >>\nstream\n");
      const objectEnd = txt("\nendstream\nendobj\n");
      const object = new Uint8Array(objectStart.length + contentStream.length + objectEnd.length);
      object.set(objectStart, 0);
      object.set(contentStream, objectStart.length);
      object.set(objectEnd, objectStart.length + contentStream.length);
      return object;
    })()
  ];
  const header = new Uint8Array([37,80,68,70,45,49,46,52,10,37,226,227,207,211,10]);
  const offsets: number[] = []; let pos = header.length;
  for (const obj of objs) { offsets.push(pos); pos += obj.length; }
  const xref = "xref\n0 6\n0000000000 65535 f \n" + offsets.map(n => String(n).padStart(10,"0") + " 00000 n \n").join("");
  const trailer = "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + pos + "\n%%EOF";
  const all = [header,...objs,txt(xref+trailer)]; const total = all.reduce((n,p) => n+p.length,0);
  const bytes = new Uint8Array(total); let offset = 0;
  for (const part of all) { bytes.set(part,offset); offset += part.length; }
  return new Blob([bytes],{type:"application/pdf"});
}


export default function StudentCertificates() {
  const [profile, setProfile] = useState<CertificateProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [awards, setAwards] = useState<CertificateAward[]>([]);
  const [notices, setNotices] = useState<StudentNotice[]>([]);
  const [champions, setChampions] = useState<PublicChampion[]>([]);
  const [fullName, setFullName] = useState("");
  const [testCertificateName, setTestCertificateName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<CertificateAward | null>(null);
  const [pdfSaving, setPdfSaving] = useState(false);
  const [imageSaving, setImageSaving] = useState(false);
  const [previewImage, setPreviewImage] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [certificateTestMode, setCertificateTestMode] = useState(false);
  const [ownerStudentUsername, setOwnerStudentUsername] = useState("");
  const certificateTestRequested = new URLSearchParams(window.location.search).get("certificateTest") === "1";

  // The signed-in student's verified profile is a safe fallback for older or
  // already-open award objects whose immutable snapshot has not refreshed yet.
  function verifiedRecipientName(award: CertificateAward) {
    return award.certificate_name_snapshot?.trim() ||
      (profile?.certificate_name_confirmed_at && typeof profile.certificate_name === "string"
        ? profile.certificate_name.trim()
        : "");
  }

  async function load(showInitialLoading = false) {
    if (showInitialLoading) setLoading(true);
    setError("");
    const results = await Promise.allSettled([
      api.get("/api/cbt/student-profile"),
      api.get("/api/cbt/certificates"),
      api.get("/api/cbt/notifications"),
      api.get("/api/cbt/weekly-champions"),
    ]);

    const [profileResult, certificateResult, noticeResult, championResult] = results;
    const criticalErrors: string[] = [];

    if (profileResult.status === "fulfilled") {
      const nextProfile = profileResult.value.data?.profile || null;
      setProfile(nextProfile);
      setProfileLoaded(true);
    } else {
      criticalErrors.push("Your student profile could not be loaded.");
    }

    if (certificateResult.status === "fulfilled") {
      const nextAwards = Array.isArray(certificateResult.value.data?.certificates) ? certificateResult.value.data.certificates : [];
      setAwards(nextAwards);
      // If a preview is already open, replace its cached object with the
      // freshly fetched copy for that same award. Keep the modal stable.
      setSelected(current => current
        ? nextAwards.find(award => award.certificate_id === current.certificate_id) || current
        : current);
    } else {
      criticalErrors.push("Your certificates could not be loaded. They will be checked again automatically.");
    }

    // Notifications and public champions are supplementary. Their failure must
    // never prevent an approved certificate from appearing in the portal.
    if (noticeResult.status === "fulfilled") {
      setNotices(Array.isArray(noticeResult.value.data?.notifications) ? noticeResult.value.data.notifications : []);
    }
    if (championResult.status === "fulfilled") {
      setChampions(Array.isArray(championResult.value.data?.champions) ? championResult.value.data.champions : []);
    }

    if (criticalErrors.length) setError(criticalErrors.join(" "));
    if (showInitialLoading) setLoading(false);
  }

  useEffect(() => {
    // Keep an already-open student portal in sync with awards approved by EDUKEN.
    // Refresh on a timer and whenever the student returns to the tab/app.
    const refreshWhenActive = () => {
      if (document.visibilityState === "visible") void load();
    };
    void load(true);
    const refreshTimer = window.setInterval(refreshWhenActive, 30000);
    document.addEventListener("visibilitychange", refreshWhenActive);
    window.addEventListener("focus", refreshWhenActive);
    return () => {
      window.clearInterval(refreshTimer);
      document.removeEventListener("visibilitychange", refreshWhenActive);
      window.removeEventListener("focus", refreshWhenActive);
    };
  }, []);

  useEffect(() => {
    if (!certificateTestRequested) return;
    let active = true;
    // The synthetic certificate tool is available only to an authenticated EDUKEN admin.
    void api.get("/api/admin/cbt/weekly-recognition/candidates").then(() => {
      if (!active) return;
      // This existing endpoint is server-protected by requireAdmin; a successful
      // response proves the current session belongs to an EDUKEN administrator.
      setCertificateTestMode(true);
    }).catch(() => {
      if (active) setCertificateTestMode(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (certificateTestMode) setOwnerStudentUsername(profile?.username || "");
  }, [certificateTestMode, profile]);

  async function confirmName(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const result = await api.post("/api/cbt/certificate-name", { fullName });
      setProfile(current => current ? {
        ...current,
        certificate_name: result.data?.submission?.submitted_name || fullName.trim(),
        certificate_name_confirmed_at: result.data?.submission?.status === "verified" ? (result.data?.submission?.submitted_at || new Date().toISOString()) : null,
      } : current);
      setNotice(result.data?.submission?.status === "verified" ? "Your certificate name has been submitted. EDUKEN will process your eligibility and certificate automatically. You do not need to submit it again." : "Your certificate name has been submitted. EDUKEN will process it automatically when your weekly result qualifies.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Your name could not be saved.");
    } finally {
      setSaving(false);
    }
  }


  function openTestCertificate() {
    const recipient = testCertificateName.trim();
    if (recipient.length < 3) {
      setError("Enter the name to display on this test certificate. This will not be saved to your student profile.");
      return;
    }
    setError("");
    setPreviewError("");
    setSelected({
      certificate_id: "EDUKEN-TEST-PREVIEW",
      certificate_name_snapshot: recipient,
      week_start: "2026-12-16",
      week_end: "2026-12-16",
      award_rank: 0,
      recognition_label: "TEST — NOT AN OFFICIAL AWARD",
      status: "test",
      is_test: true,
    });
  }

  async function renderCertificateCanvas(): Promise<HTMLCanvasElement> {
    if (!selected) throw new Error("Select an approved certificate first.");
    const verifyUrl = window.location.origin + "/verify/certificate/" + encodeURIComponent(selected.certificate_id);
    // Generate the QR locally. Certificate creation must not depend on an
    // unrelated QR website, its availability, or its CORS configuration.
    const qrCode = qrcode(0, "M");
    qrCode.addData(verifyUrl, "Byte");
    qrCode.make();
    const [template, qrImage] = await Promise.all([
      loadCertificateImage("/eduken-certificate-template.png", "EDUKEN certificate artwork"),
      loadCertificateImage(qrCode.createDataURL(6, 12), "certificate verification QR code"),
    ]);
    const canvas = document.createElement("canvas");
    canvas.width = 1536;
    canvas.height = 1024;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Your browser could not prepare the certificate.");
    ctx.drawImage(template, 0, 0, canvas.width, canvas.height);

    // The approved master artwork contains example data. Clear only those
    // variable fields before writing the student's award details, preserving
    // the original border, banner, trophy, signature and EDUKEN branding.
    const paperName = ctx.createLinearGradient(350, 410, 1185, 515);
    paperName.addColorStop(0, "#fffdf7");
    paperName.addColorStop(0.5, "#fffefb");
    paperName.addColorStop(1, "#fffdf7");
    ctx.fillStyle = paperName;
    ctx.fillRect(350, 410, 835, 105);

    const banner = ctx.createLinearGradient(370, 0, 1210, 0);
    banner.addColorStop(0, "#07502d");
    banner.addColorStop(0.5, "#0b6134");
    banner.addColorStop(1, "#064526");
    ctx.fillStyle = banner;
    ctx.fillRect(370, 590, 840, 58);

    const paperDetails = ctx.createLinearGradient(430, 0, 1120, 0);
    paperDetails.addColorStop(0, "#fffdf7");
    paperDetails.addColorStop(0.5, "#fffefb");
    paperDetails.addColorStop(1, "#fffdf7");
    ctx.fillStyle = paperDetails;
    ctx.fillRect(430, 718, 690, 40);

    const paperId = ctx.createLinearGradient(1000, 0, 1320, 0);
    paperId.addColorStop(0, "#fffdf7");
    paperId.addColorStop(1, "#f8f1df");
    ctx.fillStyle = paperId;
    ctx.fillRect(1000, 934, 320, 32);

    const dark = "#071b12";
    const text = (value: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = "center") => {
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      ctx.fillText(value, x, y);
    };
    const fitText = (value: string, maxWidth: number, startSize: number, minSize: number, family: string, weight = "") => {
      let size = startSize;
      ctx.font = weight + size + "px " + family;
      while (ctx.measureText(value).width > maxWidth && size > minSize) {
        size -= 2;
        ctx.font = weight + size + "px " + family;
      }
      return ctx.font;
    };

    const recipient = verifiedRecipientName(selected);
    if (!recipient) {
      throw new Error("This certificate is missing its verified recipient name. It has not been generated. Please contact EDUKEN support so the award record can be corrected.");
    }
    text(recipient, 770, 454, fitText(recipient, 850, 96, 48, "cursive", "italic "), dark);
    const certificateAwardLabel = selected.is_test
      ? "TEST — NOT AN OFFICIAL AWARD"
      : awardLabel(selected.award_rank, selected.recognition_label);
    text(certificateAwardLabel, 785, 620, fitText(certificateAwardLabel, 780, 36, 22, "Georgia", "bold "), "#fff8e3");

    const startDate = new Date(selected.week_start + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    const endDate = new Date(selected.week_end + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    const weekAndPeriod = selected.is_test
      ? "DEMONSTRATION ONLY — NO COMPETITION PERIOD"
      : "Competition period: " + startDate + " – " + endDate;
    text(weekAndPeriod, 770, 739, fitText(weekAndPeriod, 690, 25, 15, "Georgia"), "#171717");

    ctx.drawImage(qrImage, 29, 850, 126, 126);
    // Keep the verification instruction and branded frame from the master artwork.
    text(selected.certificate_id, 1160, 951, fitText(selected.certificate_id, 300, 18, 10, "Georgia", "bold "), "#171717");
    if (selected.is_test) {
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(-Math.PI / 6);
      ctx.fillStyle = "rgba(166, 24, 24, 0.22)";
      ctx.font = "bold 76px Georgia";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("TEST — NOT AN OFFICIAL AWARD", 0, 0);
      ctx.restore();
    }
    return canvas;
  }

  useEffect(() => {
    let active = true;
    if (!selected) {
      setPreviewImage("");
      setPreviewError("");
      setPreviewLoading(false);
      return () => { active = false; };
    }

    setPreviewImage("");
    setPreviewError("");
    setPreviewLoading(true);
    void renderCertificateCanvas().then(canvas => {
      if (active) setPreviewImage(canvas.toDataURL("image/png"));
    }).catch(reason => {
      if (active) setPreviewError(reason instanceof Error ? reason.message : "The certificate preview could not be prepared.");
    }).finally(() => {
      if (active) setPreviewLoading(false);
    });
    return () => { active = false; };
  }, [selected, profile]);

  async function retryCertificatePreview() {
    if (!selected) return;
    setPreviewImage("");
    setPreviewError("");
    setPreviewLoading(true);
    try {
      const canvas = await renderCertificateCanvas();
      setPreviewImage(canvas.toDataURL("image/png"));
    } catch (reason) {
      setPreviewError(reason instanceof Error ? reason.message : "The certificate preview could not be prepared. Please retry.");
    } finally {
      setPreviewLoading(false);
    }
  }

  async function downloadCertificatePdf() {
    if (!selected) return;
    setPdfSaving(true); setError(""); setNotice(""); setPreviewError("");
    try {
      const canvas = await renderCertificateCanvas();
      const blob = pdfFromJpeg(canvas.toDataURL("image/jpeg",0.94),canvas.width,canvas.height);
      const url = URL.createObjectURL(blob); const link = document.createElement("a");
      link.href=url; link.download="EDUKEN-Certificate-"+selected.certificate_id+".pdf";
      document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(()=>URL.revokeObjectURL(url),1500);
      setNotice("Your certificate PDF has been prepared for download.");
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "The certificate PDF could not be created. Please try again.";
      setError(message);
      setPreviewError(message);
    } finally { setPdfSaving(false); }
  }

  async function downloadCertificateImage() {
    if (!selected) return;
    setImageSaving(true); setError(""); setNotice(""); setPreviewError("");
    try {
      const canvas = await renderCertificateCanvas();
      const blob = await new Promise<Blob>((resolve,reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("The certificate image could not be created.")),"image/png"));
      const url = URL.createObjectURL(blob); const link = document.createElement("a");
      link.href=url; link.download="EDUKEN-Certificate-"+selected.certificate_id+".png";
      document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(()=>URL.revokeObjectURL(url),1500);
      setNotice("Your certificate PNG image is ready to share.");
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "The certificate image could not be created. Please try again.";
      setError(message);
      setPreviewError(message);
    } finally { setImageSaving(false); }
  }

  if (loading) return <section id="student-certificates-access" className="student-certificates" aria-labelledby="student-certificates-title"><p role="status">Loading your certificates and achievements…</p></section>;

  return (
    <section id="student-certificates-access" className="student-certificates" aria-labelledby="student-certificates-title">
      <div className="student-certificates-heading">
        <span className="student-certificates-kicker">YOUR EDUKEN RECOGNITION</span>
        <h2 id="student-certificates-title">My Certificates & Achievements</h2>
        <p>This is your personal certificate space. Save the full name you want printed once; EDUKEN automatically handles weekly ranking, recognition, certificate creation and notifications.</p>
      </div>

      <ol className="certificate-help-steps" aria-label="How to get your EDUKEN certificate">
        <li><span>1</span><div><strong>Save your certificate name</strong><small>Enter your full name exactly as you want it printed. Submit it once only.</small></div></li>
        <li><span>2</span><div><strong>Qualify and get recognised</strong><small>EDUKEN automatically checks the weekly Top 3 and issues eligible certificates.</small></div></li>
        <li><span>3</span><div><strong>Open and download</strong><small>Tap “Open certificate”, then choose Download PDF or Download Image (PNG).</small></div></li>
      </ol>

      {certificateTestMode && (
        <div className="certificate-test-tools" aria-label="Owner certificate test">
          <strong>Owner certificate test</strong>
          <p>Your normal-site EDUKEN student username: <b>{ownerStudentUsername || "No student username is linked to this admin account yet."}</b></p>
          <p>Use this private test preview to check the certificate on the normal website. It creates no award record and never changes your profile or leaderboard.</p>
          <label htmlFor="certificate-test-name">Name to print on the test certificate</label>
          <input
            id="certificate-test-name"
            value={testCertificateName}
            onChange={event => setTestCertificateName(event.target.value)}
            minLength={3}
            maxLength={100}
            placeholder="Enter your display name"
          />
          <button type="button" onClick={openTestCertificate} disabled={testCertificateName.trim().length < 3}>Generate test certificate</button>
          <small>TEST — NOT AN OFFICIAL AWARD. The test uses the same preview, QR, PDF and PNG renderer as student certificates. The name is not submitted or saved.</small>
        </div>
      )}

      {profileLoaded && !profile && (
        <div className="certificate-profile-required" role="status">
          <strong>First, create your free EDUKEN student username.</strong>
          <p>Your certificates are linked to your Google sign-in and student profile. Use the student identity section near the top of this CBT page, then return here to save your certificate name.</p>
          <a href="#cbt-top">Go to student sign-in and setup ↑</a>
        </div>
      )}

      {profile && !profile.certificate_name_confirmed_at && !profile.certificate_name && (
        <form className="certificate-name-form" onSubmit={confirmName}>
          <h3>What name should appear on your certificate?</h3>
          <p>Enter your real full name exactly as you want it printed. This is different from your CBT username.</p>
          <label htmlFor="certificate-full-name">Full name to print on your certificate</label>
          <input id="certificate-full-name" autoComplete="name" value={fullName} onChange={event => setFullName(event.target.value)} minLength={3} maxLength={100} placeholder="e.g. Samuel Adekunle" required />
          <small>Save your name once. It will be confirmed through your EDUKEN student profile and used for your approved certificates. If you have already submitted your name, please do not submit it again.</small>
          <button type="submit" disabled={saving}>{saving ? "Saving your name…" : "Save my certificate name"}</button>
        </form>
      )}

      {profile?.certificate_name && !profile.certificate_name_confirmed_at && (
        <div className="certificate-name-confirmed" role="status">
          <span>✓</span>
          <div><strong>Certificate name submitted</strong><small>{profile.certificate_name}</small><small>Submitted successfully. No admin approval is required; eligible weekly awards are processed automatically.</small></div>
        </div>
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
            <span>{awardLabel(champion.award_rank, champion.recognition_label)} · {Number(champion.percentage).toFixed(2)}%</span>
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
                <strong>{awardLabel(award.award_rank, award.recognition_label)}</strong>
                <span>{new Date(award.week_start + "T00:00:00").toLocaleDateString("en-NG")} – {new Date(award.week_end + "T00:00:00").toLocaleDateString("en-NG")}</span>
                <small>{award.certificate_id}</small>
              </div>
              <button type="button" onClick={() => setSelected(award)}>Open certificate</button>
            </article>
          ))}
        </div>
      ) : (
        <div className="student-certificates-empty">
          <span aria-hidden="true">🏆</span>
          <strong>Your certificates will appear here.</strong>
          <p>The weekly Top 3 are calculated automatically from completed, server-graded full mocks. If you qualify and have submitted your certificate name, your certificate will appear here automatically.</p>
        </div>
      )}

      {selected && (
        <div className="certificate-preview-backdrop" role="dialog" aria-modal="true" aria-label="EDUKEN certificate preview">
          <div className="certificate-preview-actions" aria-label="Certificate preview controls">
            <button className="certificate-preview-close" type="button" onClick={() => setSelected(null)} aria-label="Close certificate preview">Close preview</button>
            <button className="certificate-preview-download" type="button" onClick={() => void downloadCertificatePdf()} disabled={pdfSaving || imageSaving}>{pdfSaving ? "Preparing PDF…" : "Download PDF"}</button>
            <button className="certificate-preview-download" type="button" aria-label="Download Image (PNG)" onClick={() => void downloadCertificateImage()} disabled={pdfSaving || imageSaving}>{imageSaving ? "Preparing PNG…" : "Download PNG"}</button>
          </div>
          <article className="eduken-certificate-print" aria-label="Certificate artwork preview">
            {selected.is_test && <p className="certificate-test-preview-banner">TEST PREVIEW — NOT AN OFFICIAL AWARD</p>}
            {previewImage && (
              <img className="eduken-certificate-artwork" src={previewImage} alt={"EDUKEN certificate for " + (verifiedRecipientName(selected) || "verified recipient")} />
            )}
            {previewError ? (
              <div className="certificate-preview-error" role="alert">
                <strong>{previewImage ? "The certificate download could not be completed." : "We couldn't prepare this certificate preview."}</strong>
                <p>{previewError}</p>
                {!previewImage && (
                  <button type="button" onClick={() => void retryCertificatePreview()} disabled={previewLoading}>
                    {previewLoading ? "Retrying…" : "Retry preview"}
                  </button>
                )}
              </div>
            ) : !previewImage ? (
              <p role="status">{previewLoading ? "Preparing certificate preview…" : "Preparing your certificate…"}</p>
            ) : null}
          </article>
          <p className="certificate-print-note">{selected.is_test
            ? "This is a test-only certificate preview. Its QR check will identify it as a demonstration, not an official EDUKEN award."
            : "Your certificate preview, PDF and PNG share the same artwork and verification QR. Available for approved awards only."}</p>
        </div>
      )}
    </section>
  );
}
