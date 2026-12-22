import request from "supertest";
import { afterEach, describe, expect, test, vi } from "vitest";
import { createApp } from "../src/app.ts";

afterEach(() => {
  vi.unstubAllEnvs();
});

function stubS3Env() {
  vi.stubEnv("STORAGE_DRIVER", "s3");
  vi.stubEnv("S3_ENDPOINT", "https://s3.example.com");
  vi.stubEnv("S3_ACCESS_KEY_ID", "key-id");
  vi.stubEnv("S3_SECRET_ACCESS_KEY", "secret");
  vi.stubEnv("S3_BUCKET", "public-images");
  vi.stubEnv("S3_PRIVATE_BUCKET", "private-images");
  vi.stubEnv("STORAGE_PUBLIC_URL", "https://cdn.example.com");
}

describe("createApp storage", () => {
  test("refuses to start with S3 half configured", () => {
    stubS3Env();
    vi.stubEnv("S3_PRIVATE_BUCKET", "");

    expect(() => createApp()).toThrow("S3_PRIVATE_BUCKET is required");
  });

  test.each(["/api/avatars/notes.txt", "/api/message-images/notes.txt"])(
    "only serves %s itself with the local driver",
    async (path) => {
      // The local route rejects the name; without the route it's a plain 404.
      await request(createApp()).get(path).expect(400);

      stubS3Env();
      await request(createApp()).get(path).expect(404);
    },
  );
});
