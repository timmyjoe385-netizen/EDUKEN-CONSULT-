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
  const objs = [
    txt("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"),
    txt("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n"),
    txt("3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n"),
    image,
    txt("5 0 obj\n<< /Length 31 >>\nstream\nq 842 0 0 595 0 0 cm /Im0 Do Q\nendstream\nendobj\n")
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


  async function renderCertificateCanvas(): Promise<HTMLCanvasElement> {
    if (!selected) throw new Error("Select an approved certificate first.");
      const verifyUrl = window.location.origin + "/verify/certificate/" + encodeURIComponent(selected.certificate_id);
      const qrUrl = "https://api.qrserver.com/v1/create-qr-code/?size=420x420&margin=2&data=" + encodeURIComponent(verifyUrl);
      const images = await Promise.all([loadCertificateImage("/icons/icon.svg"),loadCertificateImage(qrUrl)]);
      const canvas = document.createElement("canvas"); canvas.width = 1600; canvas.height = 1131;
      const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("Your browser could not prepare the certificate PDF.");
      ctx.fillStyle = "#fffdf6"; ctx.fillRect(0,0,1600,1131);
      const gradient = ctx.createRadialGradient(800,560,100,800,560,900);
      gradient.addColorStop(0,"#ffffff"); gradient.addColorStop(1,"#eaf2e8"); ctx.fillStyle = gradient; ctx.fillRect(0,0,1600,1131);
      ctx.strokeStyle = "#155b36"; ctx.lineWidth = 24; ctx.strokeRect(24,24,1552,1083);
      ctx.strokeStyle = "#c9a64c"; ctx.lineWidth = 7; ctx.strokeRect(48,48,1504,1035);
      ctx.drawImage(images[0],105,90,100,100); ctx.textAlign = "left"; ctx.fillStyle = "#123b29"; ctx.font = "bold 48px Georgia"; ctx.fillText("EDUKEN CONSULT",225,145);
      ctx.font = "20px Arial"; ctx.fillStyle = "#557263"; ctx.fillText("LEARN · COMPETE · IMPROVE",228,180);
      ctx.strokeStyle = "#c49b37"; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(1430,145,64,0,Math.PI*2); ctx.stroke(); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(1430,145,53,0,Math.PI*2); ctx.stroke(); ctx.textAlign = "center"; ctx.fillStyle = "#8d6c1f"; ctx.font = "bold 22px Georgia"; ctx.fillText("EDUKEN",1430,140); ctx.fillText("CBT",1430,170);
      ctx.textAlign = "center"; ctx.fillStyle = "#10452d"; ctx.font = "bold 92px Georgia"; ctx.fillText("CERTIFICATE",800,350);
      ctx.fillStyle = "#a47b24"; ctx.font = "bold 34px Georgia"; ctx.fillText("O F   A C H I E V E M E N T",800,410);
      ctx.fillStyle = "#294b39"; ctx.font = "28px Georgia"; ctx.fillText("This certificate is proudly presented to",800,490);
      ctx.fillStyle = "#174c34"; ctx.font = "italic 68px cursive"; ctx.fillText(profile?.certificate_name || "Student Name",800,585,1180);
      ctx.strokeStyle = "#c69d3b"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(390,610); ctx.lineTo(1210,610); ctx.stroke();
      ctx.fillStyle = "#294b39"; ctx.font = "27px Georgia"; ctx.fillText("In recognition of outstanding performance as",800,665);
      ctx.fillStyle = "#155b36"; ctx.fillRect(190,700,1220,76); ctx.strokeStyle = "#d4ad45"; ctx.lineWidth = 5; ctx.strokeRect(190,700,1220,76);
      ctx.fillStyle = "#fff7dc"; ctx.font = "bold 32px Georgia"; ctx.fillText(rankLabel(selected.award_rank),800,749,1160);
      ctx.strokeStyle = "#c49b37"; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(640,815); ctx.quadraticCurveTo(585,790,565,845); ctx.quadraticCurveTo(610,830,640,815); ctx.moveTo(960,815); ctx.quadraticCurveTo(1015,790,1035,845); ctx.quadraticCurveTo(990,830,960,815); ctx.stroke(); ctx.fillStyle = "#a47b24"; ctx.font = "bold 48px Georgia"; ctx.fillText("🏆",800,850);
      ctx.fillStyle = "#173f2c"; ctx.font = "bold 32px Georgia"; ctx.fillText("EDUKEN Weekly CBT Competition",800,855);
      const start = new Date(selected.week_start+"T00:00:00").toLocaleDateString("en-NG");
      const end = new Date(selected.week_end+"T00:00:00").toLocaleDateString("en-NG");
      ctx.fillStyle = "#385646"; ctx.font = "24px Arial"; ctx.fillText("Week: "+start+" – "+end+"  |  Score: "+selected.score+"/"+selected.total+" ("+Number(selected.percentage).toFixed(2)+"%)",800,900);
      ctx.font = "italic 23px Georgia"; ctx.fillText("Your dedication and hard work inspire excellence!",800,945);
      ctx.drawImage(images[1],105,850,190,190); ctx.textAlign = "left"; ctx.font = "bold 18px Arial"; ctx.fillStyle = "#155b36"; ctx.fillText("SCAN TO VERIFY",105,1060);
      ctx.textAlign = "center"; ctx.font = "italic bold 30px cursive"; ctx.fillStyle = "#174c34"; ctx.fillText("EDUKEN Team",800,1040);
      ctx.font = "16px Arial"; ctx.fillText("Authorised Signature · EDUKEN CONSULT",800,1068);
      ctx.textAlign = "right"; ctx.font = "bold 17px Arial"; ctx.fillText("Certificate ID: "+selected.certificate_id,1480,1090);
    return canvas;
  }

  async function downloadCertificatePdf() {
    if (!selected) return;
    setPdfSaving(true); setError(""); setNotice("");
    try {
      const canvas = await renderCertificateCanvas();
      const blob = pdfFromJpeg(canvas.toDataURL("image/jpeg",0.94),1600,1131);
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
            <div className="certificate-footer"><div className="certificate-verify"><strong>SCAN TO VERIFY</strong><a href={`${window.location.origin}/verify/certificate/${encodeURIComponent(selected.certificate_id)}`} target="_blank" rel="noreferrer"><img className="certificate-qr" src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=1&data=${encodeURIComponent(`${window.location.origin}/verify/certificate/${selected.certificate_id}`)}`} alt="QR code to verify this EDUKEN certificate" loading="eager" crossOrigin="anonymous" /><small>Open verification page</small></a><small>{selected.certificate_id}</small></div><div className="certificate-signature"><strong>EDUKEN Team</strong><small>Authorised Signature</small><small>EDUKEN CONSULT</small></div><div className="certificate-id"><small>Certificate ID:</small><strong>{selected.certificate_id}</strong></div></div>
          </article>
          <p className="certificate-print-note">Download a landscape PDF copy with the verification QR code embedded. This preview is available for approved awards only.</p>
        </div>
      )}
    </section>
  );
}
