import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Verifies a signed single-use Rewarded Ad token.
 * Expected token format: "<userId>.<expiresAtEpochSec>.<nonce>.<hmacSha256Hex>"
 * Signed with server-only env var REWARDED_AD_SECRET.
 */
export async function verifyAndConsumeRewardedAdToken(
  supabase: SupabaseClient,
  userId: string,
  token: string | null | undefined
): Promise<{ valid: boolean; reason?: string }> {
  if (!token || !token.trim()) {
    return { valid: false, reason: "Missing rewarded ad token" };
  }

  const secret = Deno.env.get("REWARDED_AD_SECRET");
  if (!secret) {
    return {
      valid: false,
      reason: "Server REWARDED_AD_SECRET is not configured",
    };
  }

  const parts = token.trim().split(".");
  if (parts.length !== 4) {
    return { valid: false, reason: "Malformed rewarded ad token" };
  }

  const [tokenUserId, expiresStr, nonce, providedSig] = parts;
  if (tokenUserId !== userId) {
    return { valid: false, reason: "Token does not match userId" };
  }

  const expiresSec = Number(expiresStr);
  if (!Number.isFinite(expiresSec) || expiresSec < Math.floor(Date.now() / 1000)) {
    return { valid: false, reason: "Rewarded ad token has expired" };
  }

  if (!nonce || nonce.length < 6) {
    return { valid: false, reason: "Invalid token nonce" };
  }

  // Compute expected HMAC-SHA256
  const payload = `${tokenUserId}.${expiresStr}.${nonce}`;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuffer = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  const expectedSig = toHex(sigBuffer);

  if (!timingSafeEqual(expectedSig, providedSig.toLowerCase())) {
    return { valid: false, reason: "Invalid rewarded ad token signature" };
  }

  // Hash full token and enforce single-use replay protection
  const hashBuffer = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(token.trim())
  );
  const tokenHash = toHex(hashBuffer);

  const { error } = await supabase.from("rewarded_ad_tokens").insert({
    token_hash: tokenHash,
    user_id: userId,
  });

  if (error) {
    return { valid: false, reason: "Rewarded ad token already redeemed" };
  }

  return { valid: true };
}
