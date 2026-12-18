export const CONTENT_IMAGE_MAX_BYTES = 8 * 1024 * 1024;

const IMAGE_TYPES = new Map([
  ["image/jpeg", "jpg"], ["image/png", "png"], ["image/webp", "webp"], ["image/gif", "gif"],
]);

export function validateContentImageUpload({ filename, mimeType, fileSizeBytes } = {}) {
  const name = typeof filename === "string" ? filename.trim() : "";
  const type = typeof mimeType === "string" ? mimeType.trim().toLowerCase() : "";
  const size = Number(fileSizeBytes);
  if (!name || name.length > 255 || [...name].some(c => { const n = c.charCodeAt(0); return n === 47 || n === 92 || n < 32; }))
    return { valid: false, error: "Choose a valid image filename." };
  const extension = IMAGE_TYPES.get(type);
  if (!extension) return { valid: false, error: "Only JPG, PNG, WebP and GIF images are supported." };
  if (!Number.isSafeInteger(size) || size < 1 || size > CONTENT_IMAGE_MAX_BYTES)
    return { valid: false, error: "The image must be larger than 0 bytes and no more than 8 MB." };
  return { valid: true, extension };
}

export function isAllowedContentImageUrl(value, supabaseUrl) {
  if (value === null || value === undefined || value === "") return true;
  try {
    const candidate = new URL(String(value));
    const origin = new URL(String(supabaseUrl)).origin;
    return candidate.origin === origin &&
      candidate.pathname.startsWith("/storage/v1/object/public/eduken-content-images/posts/") &&
      /\.(jpg|png|webp|gif)$/i.test(candidate.pathname);
  } catch { return false; }
}

export function getContentImageStoragePath(value, supabaseUrl) {
  if (value === null || value === undefined || value === "") return null;
  try {
    const candidate = new URL(String(value));
    const origin = new URL(String(supabaseUrl)).origin;
    const prefix = "/storage/v1/object/public/eduken-content-images/";
    if (candidate.origin !== origin || !candidate.pathname.startsWith(prefix)) return null;
    const objectPath = candidate.pathname.slice(prefix.length);
    return /^posts\/[0-9a-f-]+\.(jpg|png|webp|gif)$/i.test(objectPath) ? objectPath : null;
  } catch { return null; }
}
