import test from "node:test";
import assert from "node:assert/strict";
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
