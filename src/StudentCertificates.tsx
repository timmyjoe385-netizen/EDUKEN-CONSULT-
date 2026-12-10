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

function loadCertificateImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image(); image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The certificate image or QR code could not be loaded. Check your connection and try again."));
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
    txt("5 0 obj\n<< /Length " + contentStream.length + " >>\nstream\n"),
    contentStream,
    txt("endstream\nendobj\n")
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
  const [awards, setAwards] = useState<CertificateAward[]>([]);
  const [notices, setNotices] = useState<StudentNotice[]>([]);
  const [champions, setChampions] = useState<PublicChampion[]>([]);
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<CertificateAward | null>(null);
  const [pdfSaving, setPdfSaving] = useState(false);
  const [imageSaving, setImageSaving] = useState(false);
  const [previewImage, setPreviewImage] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      // These panels are independent. A temporary notification or champions
      // endpoint failure must not hide an otherwise available certificate.
      const [profileResult, certificateResult, noticeResult, championResult] = await Promise.allSettled([
        api.get("/api/cbt/student-profile"),
        api.get("/api/cbt/certificates"),
        api.get("/api/cbt/notifications"),
        api.get("/api/cbt/weekly-champions"),
      ]);

      const coreFailures: string[] = [];
      const optionalFailures: string[] = [];

      if (profileResult.status === "fulfilled") {
        setProfile(profileResult.value.data?.profile || null);
      } else {
        coreFailures.push("student profile");
      }

      if (certificateResult.status === "fulfilled") {
        setAwards(Array.isArray(certificateResult.value.data?.certificates) ? certificateResult.value.data.certificates : []);
      } else {
        coreFailures.push("certificate records");
      }

      if (noticeResult.status === "fulfilled") {
        setNotices(Array.isArray(noticeResult.value.data?.notifications) ? noticeResult.value.data.notifications : []);
      } else {
        optionalFailures.push("recognition notifications");
      }

      if (championResult.status === "fulfilled") {
        setChampions(Array.isArray(championResult.value.data?.champions) ? championResult.value.data.champions : []);
      } else {
        optionalFailures.push("weekly champions");
      }

      if (coreFailures.length) {
        setError("Could not load " + coreFailures.join(" and ") + ". Please refresh and try again.");
      } else if (optionalFailures.length) {
        setError("Your certificate records are available, but " + optionalFailures.join(" and ") + " could not be loaded. Please refresh to try again.");
      }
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


  async function renderCertificateCanvas(): Promise<HTMLCanvasElement> {
    if (!selected) throw new Error("Select an approved certificate first.");
    const verifyUrl = window.location.origin + "/verify/certificate/" + encodeURIComponent(selected.certificate_id);
    const qrUrl = "https://api.qrserver.com/v1/create-qr-code/?size=420x420&margin=2&data=" + encodeURIComponent(verifyUrl);
    const [template, qr] = await Promise.all([
      loadCertificateImage("/eduken-certificate-template.png"),
      loadCertificateImage(qrUrl),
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

    const recipient = profile?.certificate_name?.trim() || "Student";
    text(recipient, 770, 454, fitText(recipient, 850, 96, 48, "cursive", "italic "), dark);
    text(rankLabel(selected.award_rank), 785, 620, fitText(rankLabel(selected.award_rank), 780, 36, 22, "Georgia", "bold "), "#fff8e3");

    const startDate = new Date(selected.week_start + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    const endDate = new Date(selected.week_end + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    const weekAndScore = "Week: " + startDate + "  |  " + endDate + "   |   Score: " + selected.percentage + "%";
    text(weekAndScore, 770, 739, fitText(weekAndScore, 690, 25, 15, "Georgia"), "#171717");

    ctx.drawImage(qr, 29, 850, 126, 126);
    // Keep the verification instruction and branded frame from the master artwork.
    text(selected.certificate_id, 1160, 951, fitText(selected.certificate_id, 300, 18, 10, "Georgia", "bold "), "#171717");
    return canvas;
  }

  useEffect(() => {
    let active = true;
    if (!selected) { setPreviewImage(""); return; }
    setPreviewImage("");
    void renderCertificateCanvas().then(canvas => {
      if (active) setPreviewImage(canvas.toDataURL("image/png"));
    }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : "The certificate preview could not be prepared.");
    });
    return () => { active = false; };
  }, [selected, profile]);

  async function downloadCertificatePdf() {
    if (!selected) return;
    setPdfSaving(true); setError(""); setNotice("");
    try {
      const canvas = await renderCertificateCanvas();
      const blob = pdfFromJpeg(canvas.toDataURL("image/jpeg",0.94),canvas.width,canvas.height);
      const url = URL.createObjectURL(blob); const link = document.createElement("a");
      link.href=url; link.download="EDUKEN-Certificate-"+selected.certificate_id+".pdf";
      document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(()=>URL.revokeObjectURL(url),1500);
      setNotice("Your certificate PDF has been prepared for download.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The certificate PDF could not be created. Please try again.");
    } finally { setPdfSaving(false); }
  }

  async function downloadCertificateImage() {
    if (!selected) return;
    setImageSaving(true); setError(""); setNotice("");
    try {
      const canvas = await renderCertificateCanvas();
      const blob = await new Promise<Blob>((resolve,reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("The certificate image could not be created.")),"image/png"));
      const url = URL.createObjectURL(blob); const link = document.createElement("a");
      link.href=url; link.download="EDUKEN-Certificate-"+selected.certificate_id+".png";
      document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(()=>URL.revokeObjectURL(url),1500);
      setNotice("Your certificate PNG image is ready to share.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The certificate image could not be created. Please try again.");
    } finally { setImageSaving(false); }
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
            <button type="button" onClick={() => void downloadCertificatePdf()} disabled={pdfSaving || imageSaving}>{pdfSaving ? "Preparing PDF…" : "Download PDF"}</button>
            <button type="button" onClick={() => void downloadCertificateImage()} disabled={pdfSaving || imageSaving}>{imageSaving ? "Preparing image…" : "Download Image (PNG)"}</button>
          </div>
          <article className="eduken-certificate-print" aria-label="Certificate artwork preview">
            {previewImage ? <img className="eduken-certificate-artwork" src={previewImage} alt={"EDUKEN certificate for " + (profile?.certificate_name || "student")} /> : <p>Preparing certificate preview…</p>}
          </article>
          <p className="certificate-print-note">Your certificate preview, PDF and PNG share the same artwork and verification QR. Available for approved awards only.</p>
        </div>
      )}
    </section>
  );
}
