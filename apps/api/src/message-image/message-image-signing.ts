import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import {
  MESSAGE_IMAGE_URL_LIFETIME_SECONDS,
  MESSAGE_IMAGE_URL_WINDOW_SECONDS,
} from "./message-image-config.ts";

const MS_PER_SECOND = 1000;
const SIGNING_KEY_BYTES = 32;
const SIGNING_KEY_PURPOSE = "message-image-url";

// Unix times in seconds. `start` is when the current window began, at or
// before now.
interface UrlLifetime {
  start: number;
  expires: number;
}

interface ImageSignature {
  // Unix time in seconds.
  expires: number;
  // Hex HMAC-SHA256.
  signature: string;
}

// Derived from JWT_SECRET for this purpose only, so an image signature can
// never pass for a login token or the other way round.
function getSigningKey(): Buffer {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET environment variable is required");
  }
  return Buffer.from(
    hkdfSync("sha256", secret, "", SIGNING_KEY_PURPOSE, SIGNING_KEY_BYTES),
  );
}

function computeSignature(key: string, expires: number): Buffer {
  return createHmac("sha256", getSigningKey())
    .update(`${key}\n${String(expires)}`)
    .digest();
}

// Rounded to a window boundary rather than counted from now, so every response
// within a window carries the same URL. Browsers can then cache the image, and
// the web app's update check (which compares responses) sees no change.
function getUrlLifetime(now = new Date()): UrlLifetime {
  const nowSeconds = now.getTime() / MS_PER_SECOND;
  const window = Math.floor(nowSeconds / MESSAGE_IMAGE_URL_WINDOW_SECONDS);
  const start = window * MESSAGE_IMAGE_URL_WINDOW_SECONDS;
  return { start, expires: start + MESSAGE_IMAGE_URL_LIFETIME_SECONDS };
}

function signImageKey(key: string, now = new Date()): ImageSignature {
  const { expires } = getUrlLifetime(now);
  return { expires, signature: computeSignature(key, expires).toString("hex") };
}

function isValidImageSignature(
  { key, expires, signature }: ImageSignature & { key: string },
  now = new Date(),
): boolean {
  if (now.getTime() >= expires * MS_PER_SECOND) return false;
  const expected = computeSignature(key, expires);
  const actual = Buffer.from(signature, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export { getUrlLifetime, signImageKey, isValidImageSignature };
export type { ImageSignature };
