const CERTIFICATE_NAME_MIN = 3;
const CERTIFICATE_NAME_MAX = 100;

export function validateCertificateName(value) {
  const name = String(value ?? "").normalize("NFKC").trim().replace(/\s+/g, " ");
  if (name.length < CERTIFICATE_NAME_MIN || name.length > CERTIFICATE_NAME_MAX) {
    return { valid: false, name: "", error: "Enter your full name using 3–100 characters." };
  }
  if (!/^[\p{L}\p{M}][\p{L}\p{M} .’'-]*$/u.test(name)) {
    return { valid: false, name: "", error: "Use letters, spaces, apostrophes or hyphens only." };
  }
  if (name.split(" ").filter(Boolean).length < 2) {
    return { valid: false, name: "", error: "Please enter your first name and surname." };
  }
  return { valid: true, name, error: "" };
}

export function weeklyCertificateId(year, weekStart, rank) {
  const date = String(weekStart ?? "").replaceAll("-", "");
  if (!/^\d{8}$/.test(date) || !Number.isInteger(Number(rank)) || rank < 1 || rank > 3) {
    throw new Error("A valid week start and award rank are required.");
  }
  return "EDUKEN-CBT-" + year + "-" + date + "-" + rank;
}

export function isCertificateIssueEligible(award) {
  return Boolean(
    award &&
    award.status === "approved" &&
    award.certificate_name_snapshot &&
    award.certificate_id &&
    Number(award.award_rank) >= 1 &&
    Number(award.award_rank) <= 3
  );
}
