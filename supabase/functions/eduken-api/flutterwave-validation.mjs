export function normalizeFlutterwaveStatus(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function isSuccessfulFlutterwaveTransaction(transaction) {
  return normalizeFlutterwaveStatus(transaction?.status) === "successful";
}

export function isFinalFlutterwaveFailure(transaction) {
  return ["failed", "cancelled", "canceled", "expired"].includes(normalizeFlutterwaveStatus(transaction?.status));
}

export function getNextFlutterwavePaymentStatus(transaction) {
  if (isSuccessfulFlutterwaveTransaction(transaction)) return "Paid";
  if (isFinalFlutterwaveFailure(transaction)) return "Failed";
  return "Pending";
}

// Flutterwave v3 reports NGN amounts in naira, unlike Paystack's kobo amount.
export function matchesStoredFlutterwavePayment(transaction, { amount, currency = "NGN", reference }) {
  if (!transaction || typeof transaction !== "object") return false;
  const expectedAmount = Number(amount);
  const providerAmount = Number(transaction.amount);
  if (!Number.isFinite(expectedAmount) || expectedAmount <= 0 || !Number.isFinite(providerAmount) || providerAmount <= 0) return false;
  return Math.round(expectedAmount * 100) === Math.round(providerAmount * 100)
    && String(transaction.currency || "").toUpperCase() === String(currency).toUpperCase()
    && String(transaction.tx_ref || "") === reference;
}

export function getFlutterwaveCheckoutUrl(result) {
  if (!result || result.status !== "success" || typeof result.data?.link !== "string") return null;
  try {
    const url = new URL(result.data.link);
    if (
      url.protocol !== "https:"
      || !["checkout.flutterwave.com", "checkout-v2.dev-flutterwave.com"].includes(url.hostname)
      || url.port
      || url.username
      || url.password
      || !url.pathname
      || url.pathname === "/"
    ) return null;
    return url.toString();
  } catch {
    return null;
  }
}

// Flutterwave v3 sends the configured secret hash in verif-hash.
// Flutterwave v4 sends a base64 HMAC-SHA256 of the exact raw body in
// flutterwave-signature. Prefer v4 whenever that header is present.
export async function isValidFlutterwaveWebhookSignature(headers, rawBody, configuredHash) {
  if (!configuredHash || typeof configuredHash !== "string" || configuredHash.length < 32) return false;
  const v4Signature = headers?.get?.("flutterwave-signature") || "";
  if (v4Signature) {
    try {
      const key = await globalThis.crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(configuredHash),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["verify"],
      );
      const supplied = Uint8Array.from(atob(v4Signature), character => character.charCodeAt(0));
      return await globalThis.crypto.subtle.verify(
        "HMAC",
        key,
        supplied,
        new TextEncoder().encode(rawBody),
      );
    } catch {
      return false;
    }
  }

  const v3Hash = headers?.get?.("verif-hash") || "";
  if (!v3Hash || v3Hash.length !== configuredHash.length) return false;
  let difference = 0;
  for (let index = 0; index < configuredHash.length; index++) {
    difference |= v3Hash.charCodeAt(index) ^ configuredHash.charCodeAt(index);
  }
  return difference === 0;
}

// Require an explicit mode that matches the credential type. Live keys can never
// accidentally enable test mode, and test keys can never enable live mode.
export function isFlutterwaveModeEnabled(mode, secretKey) {
  if (typeof mode !== "string" || typeof secretKey !== "string") return false;
  const normalizedMode = mode.trim().toLowerCase();
  const key = secretKey.trim();
  if (normalizedMode === "test") return /^FLWSECK_TEST-[A-Za-z0-9_-]+$/.test(key);
  if (normalizedMode === "live") return /^FLWSECK-(?!TEST-)[A-Za-z0-9_-]+$/.test(key);
  return false;
}

export function isFlutterwaveTestModeEnabled(mode, secretKey) {
  return typeof mode === "string"
    && mode.trim().toLowerCase() === "test"
    && isFlutterwaveModeEnabled(mode, secretKey);
}

export function getFlutterwaveCallbackUrl(siteUrl, reference) {
  if (typeof reference !== "string" || !/^EDK-PAY-[A-Z0-9]{18}$/.test(reference)) return null;
  if (typeof siteUrl !== "string" || !siteUrl.trim()) return null;
  try {
    const parsed = new URL(siteUrl.trim());
    if (
      parsed.protocol !== "https:"
      || parsed.username
      || parsed.password
      || parsed.pathname !== "/"
      || parsed.search
      || parsed.hash
    ) return null;
    const callback = new URL("/make-payments", parsed.origin);
    callback.searchParams.set("reference", reference);
    callback.searchParams.set("provider", "flutterwave");
    return callback.toString();
  } catch {
    return null;
  }
}
