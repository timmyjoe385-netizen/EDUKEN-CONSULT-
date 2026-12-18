import test from "node:test";
import assert from "node:assert/strict";
import { validateContentImageUpload, isAllowedContentImageUrl, getContentImageStoragePath } from "../supabase/functions/eduken-api/content-image-validation.mjs";

test("accepts supported editorial images up to 8 MB", () => {
  assert.deepEqual(validateContentImageUpload({filename:"poster.png",mimeType:"image/png",fileSizeBytes:1024}),{valid:true,extension:"png"});
  assert.equal(validateContentImageUpload({filename:"large.gif",mimeType:"image/gif",fileSizeBytes:8*1024*1024}).valid,true);
});
test("rejects unsafe filenames, unsupported formats and invalid sizes", () => {
  for (const input of [
    {filename:"../x.png",mimeType:"image/png",fileSizeBytes:1},
    {filename:"x.svg",mimeType:"image/svg+xml",fileSizeBytes:1},
    {filename:"x.png",mimeType:"image/png",fileSizeBytes:8*1024*1024+1},
    {filename:"x.png",mimeType:"image/png",fileSizeBytes:0},
  ]) assert.equal(validateContentImageUpload(input).valid,false);
});
test("accepts only image URLs from the EDUKEN bucket on the configured Supabase origin", () => {
  const root="https://project.supabase.co";
  assert.equal(isAllowedContentImageUrl(root+"/storage/v1/object/public/eduken-content-images/posts/a.png",root),true);
  assert.equal(isAllowedContentImageUrl("https://evil.example/storage/v1/object/public/eduken-content-images/posts/a.png",root),false);
  assert.equal(isAllowedContentImageUrl(root+"/storage/v1/object/public/other/posts/a.png",root),false);
  assert.equal(isAllowedContentImageUrl(null,root),true);
});

test("extracts only generated UUIDv4 image objects from the configured EDUKEN bucket", () => {
  const root = "https://project.supabase.co";
  assert.equal(getContentImageStoragePath(root + "/storage/v1/object/public/eduken-content-images/posts/123e4567-e89b-42d3-a456-426614174000.png", root), "posts/123e4567-e89b-42d3-a456-426614174000.png");
  assert.equal(getContentImageStoragePath("https://evil.example/storage/v1/object/public/eduken-content-images/posts/123e4567-e89b-42d3-a456-426614174000.png", root), null);
  assert.equal(getContentImageStoragePath(root + "/storage/v1/object/public/eduken-content-images/posts/../other.png", root), null);
  assert.equal(getContentImageStoragePath(root + "/storage/v1/object/public/eduken-content-images/posts/user-uploaded.png", root), null);
  assert.equal(getContentImageStoragePath(root + "/storage/v1/object/public/eduken-content-images/posts/dead-beef.png", root), null);
  assert.equal(getContentImageStoragePath(root + "/storage/v1/object/public/eduken-content-images/posts/123e4567-e89b-12d3-a456-426614174000.png", root), null);
});
