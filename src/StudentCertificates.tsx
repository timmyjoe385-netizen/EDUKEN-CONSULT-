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
    txt("3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 560.67] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n"),
    image,
    txt("5 0 obj\n<< /Length 31 >>\nstream\nq 842 0 0 560.67 0 0 cm /Im0 Do Q\nendstream\nendobj\n")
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
    const qr = await loadCertificateImage(qrUrl);
    const canvas = document.createElement("canvas");
    canvas.width = 1536; canvas.height = 1024;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Your browser could not prepare the certificate.");
    const w=canvas.width,h=canvas.height;
    const gold="#d5a72e", deep="#064c2b", dark="#073d25", ivory="#fffdf7";
    const line=(x1:number,y1:number,x2:number,y2:number,color:string,width:number)=>{
      ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    };
    const path=(points:number[][],fill:string,stroke?:string)=>{
      ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);
      for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);
      ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=5;ctx.stroke();}
    };
    const text=(value:string,x:number,y:number,font:string,color:string,align:CanvasTextAlign="center")=>{
      ctx.font=font;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="middle";ctx.fillText(value,x,y);
    };
    // Warm ivory paper with subtle central light.
    ctx.fillStyle=ivory;ctx.fillRect(0,0,w,h);
    const glow=ctx.createRadialGradient(770,490,100,770,490,850);
    glow.addColorStop(0,"#ffffff");glow.addColorStop(.72,"#fffefa");glow.addColorStop(1,"#f4f0df");
    ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
    // Deep green and gold sweeping corner frame.
    ctx.fillStyle=deep;ctx.fillRect(0,0,w,36);ctx.fillRect(0,h-36,w,36);
    path([[0,0],[320,0],[0,260]],deep);path([[0,0],[205,0],[0,180]],"#08713b");
    path([[0,0],[118,0],[0,116]],gold);path([[1536,0],[1210,0],[1536,290]],deep);
    path([[1536,0],[1390,0],[1536,155]],gold);path([[1536,1024],[1210,1024],[1536,750]],deep);
    path([[0,1024],[360,1024],[0,735]],deep);path([[0,1024],[185,1024],[0,865]],gold);
    // Layered sweeping gold pinstripes at each corner.
    ctx.lineCap="round";
    ctx.beginPath();ctx.moveTo(40,0);ctx.bezierCurveTo(115,155,150,220,0,355);ctx.strokeStyle=gold;ctx.lineWidth=10;ctx.stroke();
    ctx.beginPath();ctx.moveTo(1490,0);ctx.bezierCurveTo(1370,180,1450,220,1536,330);ctx.strokeStyle=gold;ctx.lineWidth=10;ctx.stroke();
    ctx.beginPath();ctx.moveTo(0,910);ctx.bezierCurveTo(130,990,180,1000,390,1024);ctx.strokeStyle=gold;ctx.lineWidth=9;ctx.stroke();
    ctx.beginPath();ctx.moveTo(1536,870);ctx.bezierCurveTo(1410,950,1380,1000,1190,1024);ctx.strokeStyle=gold;ctx.lineWidth=9;ctx.stroke();
    // Fine inner gold keyline and pale botanical flourishes.
    ctx.strokeStyle="#d7b85f";ctx.lineWidth=3;ctx.strokeRect(34,34,1468,956);
    ctx.save();ctx.globalAlpha=.16;ctx.strokeStyle="#b9a45e";ctx.lineWidth=5;
    for(const side of [0,1]){ctx.save();if(side){ctx.translate(w,0);ctx.scale(-1,1);}
      for(let i=0;i<7;i++){const y=250+i*43;ctx.beginPath();ctx.ellipse(65+i*7,y,22,62,-.45,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.moveTo(35,y+40);ctx.quadraticCurveTo(110,y+100,125,y+175);ctx.stroke();}
      ctx.restore();}
    ctx.restore();
    // EDUKEN crest: cap, open book and laurel wreath.
    ctx.save();ctx.translate(145,120);
    ctx.strokeStyle=gold;ctx.lineWidth=6;
    ctx.beginPath();ctx.arc(0,0,76,.72,2.42);ctx.stroke();ctx.beginPath();ctx.arc(0,0,76,.72,2.42);ctx.scale(-1,1);ctx.stroke();ctx.scale(-1,1);
    path([[-54,-30],[0,-56],[54,-30],[0,-5]],"#071f17");
    ctx.fillStyle="#08743d";ctx.beginPath();ctx.moveTo(-43,-17);ctx.lineTo(-5,-4);ctx.lineTo(-5,43);ctx.quadraticCurveTo(-34,27,-43,20);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(43,-17);ctx.lineTo(5,-4);ctx.lineTo(5,43);ctx.quadraticCurveTo(34,27,43,20);ctx.closePath();ctx.fill();
    line(-2,-4,-2,44,"#f6e9b6",3);ctx.restore();
    text("EDUKEN",238,91,"bold 47px Georgia",dark,"left");
    text("CONSULT",238,135,"bold 47px Georgia",dark,"left");
    text("LEARN • COMPETE • IMPROVE",240,166,"bold 15px Arial","#173e2b","left");
    // Gold CBT medal and green tails.
    ctx.save();ctx.translate(1370,120);
    path([[-52,74],[-22,74],[-8,155],[-47,126]],deep,gold);
    path([[18,74],[48,74],[58,126],[20,155]],deep,gold);
    const med=ctx.createRadialGradient(-25,-35,5,0,0,95);med.addColorStop(0,"#fff1a2");med.addColorStop(.5,"#e4b936");med.addColorStop(1,"#a8730c");
    ctx.beginPath();ctx.arc(0,0,88,0,Math.PI*2);ctx.fillStyle=med;ctx.fill();ctx.strokeStyle="#f8dc72";ctx.lineWidth=9;ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,72,0,Math.PI*2);ctx.strokeStyle="#9c741c";ctx.lineWidth=3;ctx.stroke();
    text("★  ★  ★",0,-39,"bold 18px Georgia",dark);
    text("EDUKEN",0,-4,"bold 26px Georgia",dark);text("CBT",0,28,"bold 34px Georgia",dark);
    text("★  ★  ★",0,54,"bold 18px Georgia",dark);ctx.restore();
    // Main title and divider.
    text("CERTIFICATE",768,260,"bold 112px Georgia",dark);
    line(290,325,1246,325,gold,3);
    text("O F   A C H I E V E M E N T",768,345,"bold 39px Georgia","#b48620");
    text("This certificate is proudly presented to",768,398,"bold 30px Georgia","#171717");
    const recipient=profile?.certificate_name||"Student Name";
    let nameSize=104;ctx.font="italic "+nameSize+"px cursive";
    while(ctx.measureText(recipient).width>980&&nameSize>58){nameSize-=3;ctx.font="italic "+nameSize+"px cursive";}
    text(recipient,768,474,"italic "+nameSize+"px cursive","#071b12");
    line(300,522,1230,522,gold,4);
    text("In recognition of outstanding performance as",768,554,"bold 29px Georgia","#171717");
    // Rank ribbon with folded gold edges and cup emblem.
    path([[190,582],[1235,582],[1282,668],[1235,680],[190,680],[235,630]],deep,gold);
    text("🏆",298,631,"bold 47px Georgia","#f5cf58");
    let rankFont=34;ctx.font="bold "+rankFont+"px Georgia";
    while(ctx.measureText(rankLabel(selected.award_rank)).width>830&&rankFont>23)rankFont-=2;
    text(rankLabel(selected.award_rank),775,635,"bold "+rankFont+"px Georgia","#fff7df");
    // Trophy, laurels and star crown at the right of the award line.
    ctx.save();ctx.translate(1390,575);ctx.fillStyle="#d49a10";ctx.strokeStyle="#b47c09";ctx.lineWidth=7;
    for(let i=0;i<5;i++){const a=-Math.PI*.85+i*Math.PI*.425;ctx.beginPath();ctx.arc(Math.cos(a)*48,Math.sin(a)*48,7,0,Math.PI*2);ctx.fill();}
    ctx.beginPath();ctx.moveTo(-40,-20);ctx.lineTo(40,-20);ctx.lineTo(28,36);ctx.quadraticCurveTo(0,60,-28,36);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.arc(-42,4,22,-Math.PI/2,Math.PI/2);ctx.stroke();ctx.beginPath();ctx.arc(42,4,22,Math.PI/2,-Math.PI/2);ctx.stroke();
    ctx.fillRect(-8,37,16,42);ctx.fillRect(-30,78,60,12);ctx.restore();
    // Competition information, dates and score.
    text("EDUKEN Weekly CBT Competition",768,720,"bold 37px Georgia","#111");
    const startDate=new Date(selected.week_start+"T00:00:00").toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"});
    const endDate=new Date(selected.week_end+"T00:00:00").toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"});
    text("Week: "+startDate+"  –  "+endDate+"   |   Score: "+selected.percentage+"%",768,762,"27px Georgia","#171717");
    text("Your dedication and hard work inspire excellence!",768,811,"italic bold 30px Georgia","#14291d");
    // Motto ribbon.
    path([[450,840],[1065,840],[1087,878],[1065,916],[450,916],[470,878]],deep,gold);
    text("Keep Learning. Keep Improving. Keep Winning!",768,879,"bold 25px Georgia","#fff8e2");
    // QR verification block in lower-left green corner.
    ctx.fillStyle="#fff";ctx.fillRect(28,870,130,130);ctx.strokeStyle="#d6b45a";ctx.lineWidth=4;ctx.strokeRect(28,870,130,130);
    ctx.drawImage(qr,34,876,118,118);
    text("Verify this certificate",170,914,"bold 17px Georgia","#fff","left");
    text("at: "+window.location.host,170,940,"bold 16px Georgia","#fff","left");
    text("/verify/certificate",170,965,"bold 15px Georgia","#fff","left");
    // Signature and unique certificate identifier.
    text("EDUKEN Team",770,949,"italic 38px cursive","#111");
    line(650,970,890,970,gold,2);
    text("Authorized Signature",770,989,"bold 17px Georgia","#171717");
    text("EDUKEN CONSULT",770,1008,"bold 17px Georgia","#171717");
    text("Certificate ID:",1360,965,"bold 19px Georgia","#171717");
    text(selected.certificate_id,1360,990,"bold 18px Georgia","#171717");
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
