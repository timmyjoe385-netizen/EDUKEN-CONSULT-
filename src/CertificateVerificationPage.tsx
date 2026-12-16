import { useEffect, useState } from "react";
import { api } from "./lib/api";
import "./CertificateVerificationPage.css";

type VerifiedCertificate = {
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

const rankLabel = (rank: number) =>
  rank === 1 ? "1st Place — Weekly CBT Champion" :
  rank === 2 ? "2nd Place — First Runner-Up" :
  rank === 3 ? "3rd Place — Second Runner-Up" : "Weekly CBT Recognition";

const formatDate = (value: string) =>
  new Date(value + "T00:00:00").toLocaleDateString("en-NG", {
    day: "numeric", month: "long", year: "numeric"
  });

export default function CertificateVerificationPage() {
  const certificateId = decodeURIComponent(window.location.pathname.split("/").filter(Boolean).at(-1) || "");
  const [certificate, setCertificate] = useState<VerifiedCertificate | null>(null);
  const [state, setState] = useState<"loading" | "valid" | "invalid" | "error">("loading");
  const [invalidMessage, setInvalidMessage] = useState("This certificate ID could not be matched to an approved EDUKEN certificate. Check the ID on the document or contact EDUKEN CONSULT.");

  useEffect(() => {
    let active = true;
    if (certificateId === "EDUKEN-TEST-PREVIEW") {
      setInvalidMessage("This is a demonstration certificate only. It is not an official EDUKEN award and is not included in competition results.");
      setState("invalid");
      return () => { active = false; };
    }
    if (!/^[A-Za-z0-9-]{6,100}$/.test(certificateId)) {
      setState("invalid");
      return () => { active = false; };
    }
    api.get("/api/cbt/certificate/verify/" + encodeURIComponent(certificateId))
      .then(result => {
        if (!active) return;
        if (result.data?.valid === true && result.data?.certificate?.certificate_id === certificateId) {
          setCertificate(result.data.certificate);
          setState("valid");
        } else {
          setInvalidMessage(typeof result.data?.message === "string" ? result.data.message : "This certificate ID could not be matched to an approved EDUKEN certificate. Check the ID on the document or contact EDUKEN CONSULT.");
          setState("invalid");
        }
      })
      .catch(error => {
        if (!active) return;
        const message = error instanceof Error ? error.message : "";
        setState(/not found|not approved|404/i.test(message) ? "invalid" : "error");
      });
    return () => { active = false; };
  }, [certificateId]);

  return (
    <main className="certificate-verification-page">
      <header className="certificate-verification-brand">
        <img src="/icons/icon.svg" alt="" />
        <span>EDUKEN <strong>CONSULT</strong></span>
      </header>
      <section className="certificate-verification-card" aria-live="polite">
        {state === "loading" && <><span className="certificate-verification-symbol">…</span><h1>Checking certificate</h1><p>Please wait while we confirm this certificate with EDUKEN records.</p></>}
        {state === "valid" && certificate && <>
          <span className="certificate-verification-symbol is-valid">✓</span>
          <p className="certificate-verification-eyebrow">OFFICIAL CERTIFICATE CHECK</p>
          <h1>Certificate verified</h1>
          <p className="certificate-verification-status">This certificate is valid and matches an approved EDUKEN record.</p>
          <dl>
            <div><dt>Certificate holder</dt><dd>Verified — name not publicly displayed</dd></div>
            <div><dt>Recognition</dt><dd>{rankLabel(certificate.award_rank)}</dd></div>
            <div><dt>Competition</dt><dd>EDUKEN Weekly CBT Competition</dd></div>
            <div><dt>Award period</dt><dd>{formatDate(certificate.week_start)} – {formatDate(certificate.week_end)}</dd></div>
            <div><dt>Result</dt><dd>{certificate.score}/{certificate.total} ({Number(certificate.percentage).toFixed(2)}%)</dd></div>
            <div><dt>Certificate ID</dt><dd className="certificate-verification-id">{certificate.certificate_id}</dd></div>
            <div><dt>Record status</dt><dd>Approved / issued</dd></div>
            {certificate.issued_at && <div><dt>Issue date</dt><dd>{new Date(certificate.issued_at).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" })}</dd></div>}
          </dl>
        </>}
        {state === "invalid" && <>
          <span className="certificate-verification-symbol is-invalid">!</span>
          <h1>Certificate not verified</h1>
          <p>{invalidMessage}</p>
          <p className="certificate-verification-id">{certificateId || "No certificate ID supplied"}</p>
        </>}
        {state === "error" && <>
          <span className="certificate-verification-symbol is-invalid">!</span>
          <h1>Unable to verify right now</h1>
          <p>We could not reach the certificate records. Please check your internet connection and try again later. This does not mean the certificate is invalid.</p>
          <button type="button" onClick={() => window.location.reload()}>Try again</button>
        </>}
      </section>
      <footer className="certificate-verification-footer">EDUKEN CONSULT · Education & Knowledge · Official certificate verification</footer>
    </main>
  );
}
