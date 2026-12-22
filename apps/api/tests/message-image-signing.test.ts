import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  isValidImageSignature,
  signImageKey,
} from "../src/message-image/message-image-signing.ts";

const KEY = "message-images/3f0c2a52-6f0e-4b0e-9a57-0d8f5f0f7c11.webp";
const OTHER_KEY = "message-images/9b1c2a52-6f0e-4b0e-9a57-0d8f5f0f7c22.webp";
const HOUR_MS = 60 * 60 * 1000;
const START_OF_HOUR = new Date("2026-12-22T10:00:00.000Z");

beforeEach(() => {
  vi.stubEnv("JWT_SECRET", "test-secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const after = (ms: number) => new Date(START_OF_HOUR.getTime() + ms);

describe("message image signatures", () => {
  test("accepts the signature it issued", () => {
    const { expires, signature } = signImageKey(KEY, START_OF_HOUR);

    expect(
      isValidImageSignature({ key: KEY, expires, signature }, START_OF_HOUR),
    ).toBe(true);
  });

  test("issues the same signature throughout an hour", () => {
    expect(signImageKey(KEY, after(HOUR_MS - 1))).toEqual(
      signImageKey(KEY, START_OF_HOUR),
    );
  });

  test("issues a new signature in the next hour, before the last expires", () => {
    const first = signImageKey(KEY, START_OF_HOUR);

    expect(signImageKey(KEY, after(HOUR_MS))).not.toEqual(first);
    expect(
      isValidImageSignature({ key: KEY, ...first }, after(HOUR_MS)),
    ).toBe(true);
  });

  test("always lasts at least an hour", () => {
    const issuedAt = after(HOUR_MS - 1);
    const { expires } = signImageKey(KEY, issuedAt);

    expect(expires * 1000 - issuedAt.getTime()).toBeGreaterThanOrEqual(HOUR_MS);
  });

  test("rejects an expired signature", () => {
    const { expires, signature } = signImageKey(KEY, START_OF_HOUR);

    expect(
      isValidImageSignature(
        { key: KEY, expires, signature },
        new Date(expires * 1000),
      ),
    ).toBe(false);
  });

  test("rejects a signature moved to another image", () => {
    const { expires, signature } = signImageKey(KEY, START_OF_HOUR);

    expect(
      isValidImageSignature(
        { key: OTHER_KEY, expires, signature },
        START_OF_HOUR,
      ),
    ).toBe(false);
  });

  test("rejects a changed expiry", () => {
    const { expires, signature } = signImageKey(KEY, START_OF_HOUR);

    expect(
      isValidImageSignature(
        { key: KEY, expires: expires + 3600, signature },
        START_OF_HOUR,
      ),
    ).toBe(false);
  });

  test("rejects a signature made with another secret", () => {
    const { expires, signature } = signImageKey(KEY, START_OF_HOUR);
    vi.stubEnv("JWT_SECRET", "another-secret");

    expect(
      isValidImageSignature({ key: KEY, expires, signature }, START_OF_HOUR),
    ).toBe(false);
  });

  test.each(["", "abc", "0".repeat(64)])("rejects %j", (signature) => {
    const { expires } = signImageKey(KEY, START_OF_HOUR);

    expect(
      isValidImageSignature({ key: KEY, expires, signature }, START_OF_HOUR),
    ).toBe(false);
  });
});
