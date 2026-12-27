import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import qrcode from "../src/lib/qrcode-generator.js";
import {
  isCertificateIssueEligible,
  validateCertificateName,
  weeklyCertificateId,
} from "../supabase/functions/eduken-api/weekly-recognition-validation.mjs";

test("normalizes and accepts a confirmed full certificate name", () => {
  assert.deepEqual(validateCertificateName("  Ada   Okafor "), {
    valid: true, name: "Ada Okafor", error: "",
  });
});

test("accepts common international name punctuation", () => {
  assert.equal(validateCertificateName("Mary-Jane O’Connor").valid, true);
});

test("requires a first name and surname", () => {
  assert.equal(validateCertificateName("Ada").valid, false);
});

test("rejects markup and unsupported characters", () => {
  assert.equal(validateCertificateName("<script> Ada </script>").valid, false);
  assert.equal(validateCertificateName("Ada123 Okafor").valid, false);
});

test("builds a stable certificate identifier for a weekly rank", () => {
  assert.equal(weeklyCertificateId(2026, "2026-12-07", 1), "EDUKEN-CBT-2026-20261207-1");
  assert.throws(() => weeklyCertificateId(2026, "not-a-date", 4));
});

test("only approved top-three awards can be issued", () => {
  assert.equal(isCertificateIssueEligible({ status: "approved", award_rank: 1, certificate_name_snapshot: "Ada Okafor", certificate_id: "EDUKEN-CBT-1" }), true);
  assert.equal(isCertificateIssueEligible({ status: "pending", award_rank: 1, certificate_name_snapshot: "Ada Okafor", certificate_id: "EDUKEN-CBT-1" }), false);
  assert.equal(isCertificateIssueEligible({ status: "approved", award_rank: 4, certificate_name_snapshot: "Ada Okafor", certificate_id: "EDUKEN-CBT-1" }), false);
});

test("local certificate QR generation works without an external image service", () => {
  const code = qrcode(0, "M");
  code.addData("https://example.com/verify/certificate/EDUKEN-CBT-2026-20261207-1", "Byte");
  code.make();
  assert.ok(code.getModuleCount() > 0);
  const image = code.createDataURL(6, 12);
  assert.ok(image.startsWith("data:image/gif;base64,"));
  assert.ok(Buffer.from(image.split(",")[1], "base64").length > 100);
});

test("certificate QR opens the canonical public verification page", () => {
  const studentUi = readFileSync(new URL("../src/StudentCertificates.tsx", import.meta.url), "utf8");
  const verificationPage = readFileSync(new URL("../src/CertificateVerificationPage.tsx", import.meta.url), "utf8");
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  const api = readFileSync(new URL("../supabase/functions/eduken-api/index.ts", import.meta.url), "utf8");
  assert.doesNotMatch(studentUi, /api\.qrserver\.com/);
  assert.match(studentUi, /qrcode\(0, "M"\)/);
  assert.match(studentUi, /qrCode\.createDataURL\(6, 12\)/);
  assert.match(studentUi, /timeoutMs = 15000/);
  assert.match(studentUi, /Retry preview/);
  assert.match(studentUi, /setPreviewError/);
  assert.match(studentUi, /window\.location\.origin/);
  assert.match(studentUi, /\/verify\/certificate/);
  assert.match(verificationPage, /\/api\/cbt\/certificate\/verify\//);
  assert.doesNotMatch(verificationPage, /certificate_name_snapshot/);
  assert.doesNotMatch(verificationPage, /username_snapshot/);
  const publicVerifyHandler = api.split("const certificateVerifyPath =")[1]?.split('if (path === "/api/cbt/notifications"')[0] || "";
  assert.doesNotMatch(publicVerifyHandler, /username_snapshot/);
  assert.doesNotMatch(publicVerifyHandler, /certificate_name_snapshot/);
  assert.doesNotMatch(publicVerifyHandler, /score|percentage/);
  const studentCertificatesHandler = api.split('if (path === "/api/cbt/certificates"')[1]?.split('if (path === "/api/cbt/certificate-name"')[0] || "";
  assert.doesNotMatch(studentCertificatesHandler, /score|percentage/);
  assert.doesNotMatch(studentUi, /award\.score|award\.total|award\.percentage/);
  assert.doesNotMatch(verificationPage, /certificate\.score|certificate\.total|certificate\.percentage|<dt>Result<\/dt>/);
  assert.match(app, /CertificateVerificationPage/);
  assert.match(app, /A-Za-z0-9/);
});

test("approved certificates have a direct landscape PDF download with embedded verification QR", () => {
  const studentUi = readFileSync(new URL("../src/StudentCertificates.tsx", import.meta.url), "utf8");
  assert.match(studentUi, /application\/pdf/);
  assert.match(studentUi, /createObjectURL/);
  assert.match(studentUi, /link\.download/);
  assert.match(studentUi, /canvas\.toDataURL/);
  assert.doesNotMatch(studentUi, /api\\.qrserver\\.com/);
  assert.match(studentUi, /qrCode\.createDataURL/);
  assert.match(studentUi, /downloadCertificatePdf/);
  assert.match(studentUi, /pdfFromJpeg\(canvas\.toDataURL\("image\/jpeg",0\.94\),canvas\.width,canvas\.height\)/);
  assert.doesNotMatch(studentUi, /pdfFromJpeg\([^\n]*,1600,1131\)/);
  assert.doesNotMatch(studentUi, /window\.print\(\)/);
  assert.match(studentUi, /downloadCertificateImage/);
  assert.match(studentUi, /image\/png/);
  assert.match(studentUi, /Download Image/);
});

test("PDF page content stream declares its exact encoded byte length", () => {
  const studentUi = readFileSync(new URL("../src/StudentCertificates.tsx", import.meta.url), "utf8");
  assert.match(studentUi, /const contentStream = txt\("q 842 0 0 560\.67 0 0 cm \/Im0 Do Q\\n"\)/);
  assert.match(studentUi, /Length " \+ contentStream\.length/);
  assert.doesNotMatch(studentUi, /\/Length 31/);
});

test("certificate renderer clears embedded sample award fields before writing student data", () => {
  const studentUi = readFileSync(new URL("../src/StudentCertificates.tsx", import.meta.url), "utf8");
  assert.match(studentUi, /paperName\.addColorStop/);
  assert.match(studentUi, /fillRect\(350, 410, 835, 105\)/);
  assert.match(studentUi, /fillRect\(370, 590, 840, 58\)/);
  assert.match(studentUi, /fillRect\(430, 718, 690, 40\)/);
  assert.match(studentUi, /fillRect\(1000, 934, 320, 32\)/);
  assert.match(studentUi, /text\(selected\.certificate_id, 1160, 951/);
});

test("weekly recognition uses Nigeria-local calendar boundaries", () => {
  const migration = readFileSync(new URL("../supabase/migrations/20261202084500_cbt_weekly_recognition_nigeria_timezone.sql", import.meta.url), "utf8");
  const admin = readFileSync(new URL("../src/CbtWeeklyRecognitionAdmin.tsx", import.meta.url), "utf8");
  assert.match(migration, /now\(\) at time zone 'Africa\/Lagos'/);
  assert.match(migration, /b\.starts_on::timestamp at time zone 'Africa\/Lagos'/);
  assert.match(migration, /\(b\.starts_on \+ 7\)::timestamp at time zone 'Africa\/Lagos'/);
  assert.match(admin, /timeZone: "Africa\/Lagos"/);
});


test("public weekly Top 3 announcements are displayed on the Student Arena", () => {
  const arena = readFileSync(new URL("../src/StudentArena.tsx", import.meta.url), "utf8");
  assert.match(arena, /\/api\/cbt\/weekly-champions/);
  assert.match(arena, /EDUKEN RECOGNITION/);
  assert.match(arena, /Latest completed week.s Top 3/);
  assert.match(arena, /username_snapshot/);
});


test("certificate-name submissions are persisted privately and verified by an admin", () => {
  const migration = readFileSync(new URL("../supabase/migrations/20261214120000_cbt_certificate_name_submission_queue.sql", import.meta.url), "utf8");
  const api = readFileSync(new URL("../supabase/functions/eduken-api/index.ts", import.meta.url), "utf8");
  assert.match(migration, /create table if not exists public\.cbt_certificate_name_submissions/);
  assert.match(migration, /enable row level security/);
  assert.match(migration, /revoke all on table public\.cbt_certificate_name_submissions from public, anon, authenticated/);
  assert.match(migration, /insert into public\.cbt_certificate_name_submissions/);
  assert.match(migration, /create or replace function public\.submit_cbt_certificate_name/);
  assert.match(migration, /create or replace function public\.verify_cbt_certificate_name_submission/);
  assert.match(api, /requireGoogleUser\(req\)/);
  assert.match(api, /submit_cbt_certificate_name/);
  assert.match(api, /weekly-recognition\/verify-name/);
  assert.match(api, /verify_cbt_certificate_name_submission/);
  assert.match(api, /p_reviewed_by: admin\.id/);
});

test("recognition admin is a read-only status view for automatic award processing", () => {
  const admin = readFileSync(new URL("../src/CbtWeeklyRecognitionAdmin.tsx", import.meta.url), "utf8");
  assert.match(admin, /certificate_name_status/);
  assert.match(admin, /Name submitted · awaiting automatic processing/);
  assert.match(admin, /automatically issues certificates/);
  assert.doesNotMatch(admin, /Approve name & issue certificate/);
  assert.equal(admin.includes("function approve("), false);
  assert.equal(admin.includes("function recordRecoveredName("), false);
});

test("weekly recognition selector blocks incomplete weeks and non-Monday dates", () => {
  const admin = readFileSync(new URL("../src/CbtWeeklyRecognitionAdmin.tsx", import.meta.url), "utf8");
  const api = readFileSync(new URL("../supabase/functions/eduken-api/index.ts", import.meta.url), "utf8");
  assert.match(admin, /max=\{maxWeekStart\}/);
  assert.match(admin, /next > maxWeekStart/);
  assert.match(admin, /getUTCDay\(\) !== 1/);
  const weekMigration = readFileSync(new URL("../supabase/migrations/20261210090000_validate_completed_monday_recognition_weeks.sql", import.meta.url), "utf8");
  assert.match(weekMigration, /Only a fully completed Monday-Sunday competition week can be reviewed/);
  assert.match(api, /error\.code === "22023"/);
});

test("student sees a submitted-name status instead of being prompted to submit again", () => {
  const student = readFileSync(new URL("../src/StudentCertificates.tsx", import.meta.url), "utf8");
  assert.match(student, /!profile\.certificate_name/);
  assert.match(student, /Certificate name submitted/);
  assert.match(student, /No admin approval is required/);
});


test("weekly recognition has its own admin navigation entry", () => {
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  const monitoring = readFileSync(new URL("../src/CbtMonitoringAdmin.tsx", import.meta.url), "utf8");
  assert.match(app, /'weekly-recognition'/);
  assert.match(app, /Weekly CBT Recognition/);
  assert.match(app, /<CbtWeeklyRecognitionAdmin \/>/);
  assert.doesNotMatch(monitoring, /CbtWeeklyRecognitionAdmin/);
});


test("legacy name recovery is not part of the recurring automatic recognition workflow", () => {
  const recoveryMigration = readFileSync(new URL("../supabase/migrations/20261214123000_add_certificate_name_recovery_source.sql", import.meta.url), "utf8");
  const api = readFileSync(new URL("../supabase/functions/eduken-api/index.ts", import.meta.url), "utf8");
  const admin = readFileSync(new URL("../src/CbtWeeklyRecognitionAdmin.tsx", import.meta.url), "utf8");
  const student = readFileSync(new URL("../src/StudentCertificates.tsx", import.meta.url), "utf8");
  assert.match(recoveryMigration, /submission_source in \('student_portal', 'legacy_profile', 'admin_recovered'\)/);
  assert.match(api, /weekly-recognition\/record-name/);
  assert.match(api, /p_submission_source: "admin_recovered"/);
  assert.doesNotMatch(admin, /Record recovered name/);
  assert.match(admin, /no name is guessed/i);
  assert.match(student, /please do not submit it again/);
});


test("core CBT page is bundled directly so its JavaScript and CSS cannot go missing as a lazy chunk", () => {
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(app, /import CbtPage from ['"]\.\/CbtPage['"]/);
  assert.doesNotMatch(app, /lazy\(\(\) => import\(['"]\.\/CbtPage['"]\)\)/);
  assert.match(app, /<CbtPage \/>/);
});


test("shared Cloudflare preview Worker deployments are serialized", () => {
  const workflow = readFileSync(new URL("../.github/workflows/deploy-cloudflare.yml", import.meta.url), "utf8");
  assert.match(workflow, /group: eduken-cloudflare-preview/);
  assert.match(workflow, /cancel-in-progress: false/);
});


test("weekly CBT recognition is automatically retried and issues only verified winners", () => {
  const automation = readFileSync(new URL("../supabase/migrations/20261214150000_automate_weekly_cbt_recognition.sql", import.meta.url), "utf8");
  assert.ok(automation.includes("create or replace function public.process_cbt_weekly_recognition"));
  assert.ok(automation.includes("timezone('Africa/Lagos', now())"));
  assert.ok(automation.includes("certificate_name_confirmed_at is null"));
  assert.ok(automation.includes("approve_cbt_weekly_award"));
  assert.ok(automation.includes("null::uuid"));
  assert.ok(automation.includes("cron.schedule"));
  assert.ok(automation.includes("'15 1 * * *'"));
  assert.ok(automation.includes("waiting_for_verified_name"));
  assert.ok(automation.includes("unique_violation"));
});


test("issued certificate artwork uses the immutable approved name snapshot", () => {
  const studentUi = readFileSync(new URL("../src/StudentCertificates.tsx", import.meta.url), "utf8");
  const api = readFileSync(new URL("../supabase/functions/eduken-api/index.ts", import.meta.url), "utf8");
  assert.match(api, /select\("certificate_id,certificate_name_snapshot,week_start/);
  assert.match(studentUi, /certificate_name_snapshot: string/);
  assert.match(studentUi, /function verifiedRecipientName\(award: CertificateAward\)/);
  assert.match(studentUi, /const recipient = verifiedRecipientName\(selected\)/);
  assert.match(studentUi, /profile\?\.certificate_name_confirmed_at/);
  assert.match(studentUi, /nextAwards\.find\(award => award\.certificate_id === current\.certificate_id\)/);
  assert.match(studentUi, /if \(!recipient\)/);
  assert.doesNotMatch(studentUi, /\|\| "Student"/);
  const certificatesRoute = api.split('if (path === "/api/cbt/certificates"')[1]?.split('if (path === "/api/cbt/certificate-name"')[0] || "";
  assert.match(certificatesRoute, /cbt_student_profiles/);
  assert.match(certificatesRoute, /certificate_name_confirmed_at/);
  assert.match(certificatesRoute, /verifiedProfileName/);
});


test("student certificate API does not select a recognition label absent from weekly award records", () => {
  const api = readFileSync(new URL("../supabase/functions/eduken-api/index.ts", import.meta.url), "utf8");
  const certificatesRoute = api.split('if (path === "/api/cbt/certificates"')[1]?.split('if (path === "/api/cbt/certificate-name"')[0] || "";
  assert.match(certificatesRoute, /certificate_name_snapshot,week_start,week_end,award_rank,status,issued_at,created_at/);
  assert.doesNotMatch(certificatesRoute, /score|percentage|recognition_label/);
});


test("public champions and certificate verification queries use columns present in recognition tables", () => {
  const api = readFileSync(new URL("../supabase/functions/eduken-api/index.ts", import.meta.url), "utf8");
  const champions = api.split('if (path === "/api/cbt/weekly-champions"')[1]?.split('if (path === "/api/cbt/certificates"')[0] || "";
  const verify = api.split("const certificateVerifyPath =")[1]?.split('if (path === "/api/admin/browser-push-test"')[0] || "";
  assert.match(champions, /username_snapshot,week_start,week_end,award_rank,score,total,percentage,published_at/);
  assert.doesNotMatch(champions, /recognition_label/);
  assert.match(verify, /certificate_id,week_start,week_end,award_rank,status,issued_at/);
  assert.doesNotMatch(verify, /score|percentage|recognition_label/);
});


test("historical manual-approval migration is superseded by the latest automatic processor", () => {
  const migration = readFileSync(new URL("../supabase/migrations/20261219190000_restore_manual_weekly_certificate_approval.sql", import.meta.url), "utf8");
  const student = readFileSync(new URL("../src/StudentCertificates.tsx", import.meta.url), "utf8");
  const admin = readFileSync(new URL("../src/CbtWeeklyRecognitionAdmin.tsx", import.meta.url), "utf8");
  assert.match(migration, /'pending', p_submission_source, null/);
  assert.match(migration, /certificate_name_confirmed_at = null/);
  assert.match(migration, /issued_automatically', false/);
  assert.doesNotMatch(migration, /perform public\.approve_cbt_weekly_award/);
  assert.match(admin, /read-only status view/);
  assert.doesNotMatch(admin, /Approve name & issue certificate/);
  assert.doesNotMatch(admin, /Record recovered name/);
  assert.match(student, /No admin approval is required/);
});

test("retries promote an existing pending award before issuing its certificate-ready notice", () => {
  const migration = readFileSync(new URL("../supabase/migrations/20261214172000_promote_pending_weekly_awards.sql", import.meta.url), "utf8");
  assert.match(migration, /on conflict \(week_start, award_rank\) do update/);
  assert.match(migration, /status = 'approved'/);
  assert.match(migration, /cbt_weekly_awards\.status = 'pending'/);
  assert.match(migration, /Your EDUKEN certificate is ready!/);
  assert.match(migration, /Open My Achievements to view and download your certificate/);
  assert.match(migration, /on conflict \(related_award_id\).*do update/s);
  assert.match(migration, /retry_pending/);
  assert.match(migration, /perform public\.process_cbt_weekly_recognition\(v_week_start\)/);
});

test("admin recognition shows the latest certificate-name decision, including rejected submissions", () => {
  const api = readFileSync(new URL("../supabase/functions/eduken-api/index.ts", import.meta.url), "utf8");
  const candidates = api.split('if (path === "/api/admin/cbt/weekly-recognition/candidates"')[1]?.split('if (path === "/api/admin/cbt/weekly-recognition/record-name"')[0] || "";
  assert.match(candidates, /\.in\("status", \["pending", "verified", "rejected"\]\)/);
  assert.match(candidates, /\.order\("submitted_at", \{ ascending: false \}\)/);
  assert.match(candidates, /if \(!submissionMap\.has\(submission\.user_id\)\)/);
  assert.match(candidates, /certificate_name_status: profile\?\.certificate_name_confirmed_at \? "verified" : submission\?\.status/);
});


test("live Student Arena week label is calculated from the Nigeria Monday-Sunday calendar", () => {
  const arena = readFileSync(new URL("../src/StudentArena.tsx", import.meta.url), "utf8");
  assert.match(arena, /timeZone: 'Africa\/Lagos'/);
  assert.match(arena, /getUTCDay\(\) \+ 6/);
  assert.match(arena, /start\.setUTCDate\(start\.getUTCDate\(\) - mondayOffset\)/);
  assert.match(arena, /end\.setUTCDate\(end\.getUTCDate\(\) \+ 6\)/);
});


test("latest weekly recognition migration automatically confirms student-submitted names and issues awards", () => {
  const migration = readFileSync(new URL("../supabase/migrations/20261227230000_restore_fully_automated_weekly_cbt_recognition.sql", import.meta.url), "utf8");
  assert.match(migration, /verify_cbt_certificate_name_submission/);
  assert.match(migration, /s\.submission_source = "student_portal"|s\.submission_source = 'student_portal'/);
  assert.match(migration, /Legacy-profile and admin-recovered names remain held/);
  assert.match(migration, /approve_cbt_weekly_award/);
  assert.match(migration, /issued_automatically', true/);
  assert.match(migration, /waiting_for_student_name/);
  assert.match(migration, /create or replace function public\.process_all_cbt_weekly_recognition/);
  assert.match(migration, /generate_series\(v_first_week, v_latest_week, interval/);
  assert.match(migration, /process_all_cbt_weekly_recognition\(\)/);
  assert.match(migration, /cron\.schedule/);
  assert.match(migration, /'15 1 \* \* \*'/);
  assert.match(migration, /timezone\('Africa\/Lagos', now\(\)\)/);
  assert.match(migration, /Do not guess|never guess/i);
});
