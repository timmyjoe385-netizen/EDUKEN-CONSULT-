import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CONTENT_IMAGE_MAX_BYTES, validateContentImageUpload } from "../supabase/functions/eduken-api/content-image-validation.mjs";

test("accepts supported image formats and returns a safe extension", () => {
  for (const [mimeType, extension] of [["image/jpeg", "jpg"], ["image/png", "png"], ["image/webp", "webp"], ["image/gif", "gif"]]) {
    assert.deepEqual(validateContentImageUpload({ filename: "notice." + extension, mimeType, fileSizeBytes: 1024 }), { valid: true, extension });
  }
});

test("rejects unsupported or missing image MIME types", () => {
  for (const mimeType of ["", "application/pdf", "image/svg+xml", "image/avif"]) {
    assert.equal(validateContentImageUpload({ filename: "notice", mimeType, fileSizeBytes: 100 }).valid, false);
  }
});

test("rejects invalid filenames", () => {
  for (const filename of ["", "../notice.jpg", "folder\\notice.jpg", "x".repeat(256)]) {
    assert.equal(validateContentImageUpload({ filename, mimeType: "image/jpeg", fileSizeBytes: 100 }).valid, false);
  }
});

test("enforces the 8 MB upload limit", () => {
  assert.equal(validateContentImageUpload({ filename: "notice.jpg", mimeType: "image/jpeg", fileSizeBytes: 1 }).valid, true);
  assert.equal(validateContentImageUpload({ filename: "notice.jpg", mimeType: "image/jpeg", fileSizeBytes: CONTENT_IMAGE_MAX_BYTES }).valid, true);
  assert.equal(validateContentImageUpload({ filename: "notice.jpg", mimeType: "image/jpeg", fileSizeBytes: CONTENT_IMAGE_MAX_BYTES + 1 }).valid, false);
  assert.equal(validateContentImageUpload({ filename: "notice.jpg", mimeType: "image/jpeg", fileSizeBytes: 0 }).valid, false);
});

test("allows only public post images from EDUKEN's own image bucket", async () => {
  const { isAllowedContentImageUrl } = await import("../supabase/functions/eduken-api/content-image-validation.mjs");
  const base = "https://test-project.supabase.co";
  assert.equal(isAllowedContentImageUrl(base + "/storage/v1/object/public/eduken-content-images/posts/abc123.jpg", base), true);
  assert.equal(isAllowedContentImageUrl(base + "/storage/v1/object/public/eduken-content-images/posts/abc123.webp", base), true);
  assert.equal(isAllowedContentImageUrl(base + "/storage/v1/object/public/other-bucket/posts/abc123.jpg", base), false);
  assert.equal(isAllowedContentImageUrl("https://outside.example/posts/abc123.jpg", base), false);
  assert.equal(isAllowedContentImageUrl(base + "/storage/v1/object/public/eduken-content-images/posts/abc123.svg", base), false);
  assert.equal(isAllowedContentImageUrl("not-a-url", base), false);
  assert.equal(isAllowedContentImageUrl(null, base), true);
});


test("admin image upload route is protected and issues signed uploads only to the EDUKEN image bucket", () => {
  const source = readFileSync(new URL("../supabase/functions/eduken-api/index.ts", import.meta.url), "utf8");
  const start = source.indexOf('if (path === "/api/admin/content-images/upload-url" && req.method === "POST")');
  const end = source.indexOf('const adminContent = path.match(', start);
  assert.ok(start >= 0, "the admin upload endpoint must exist");
  assert.ok(end > start, "the upload endpoint must end before the content API route");
  const route = source.slice(start, end);
  assert.ok(route.indexOf("await requireAdmin(req)") >= 0, "only an authorised administrator may request an upload URL");
  assert.ok(route.indexOf("validateContentImageUpload") >= 0, "file type, name and size must be validated");
  assert.match(route, /const bucket = "eduken-content-images"/);
  assert.ok(route.includes(".createSignedUploadUrl(storagePath"), "the server must issue a signed upload URL");
  assert.ok(route.includes(".getPublicUrl(storagePath)"), "the post must receive its public image URL");
  assert.ok(route.includes("expiresInSeconds: 7200"), "the API must report Supabase's two-hour signed-upload validity");
  assert.doesNotMatch(route, /uploadToSignedUrl|.upload\(/, "the server must not accept arbitrary client upload content");
});

test("post image database migration provisions the public image bucket without client write policies", () => {
  const migration = readFileSync(new URL("../supabase/migrations/20261211160403_eduken_content_images.sql", import.meta.url), "utf8");
  for (const table of ["opportunities", "admissions", "updates"]) {
    assert.ok(migration.includes("alter table public." + table + " add column if not exists image_url text"));
  }
  assert.ok(migration.includes("'eduken-content-images'"));
  assert.ok(migration.includes("public = true"));
  assert.doesNotMatch(migration, /create policy/i, "the public image bucket must not grant browser-side writes");
});
