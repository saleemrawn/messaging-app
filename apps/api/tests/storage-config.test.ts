import { describe, expect, test } from "vitest";
import { getStorageConfig } from "../src/storage/storage-config.ts";

const S3_ENV = {
  STORAGE_DRIVER: "s3",
  S3_ENDPOINT: "https://project-ref.storage.supabase.co/storage/v1/s3",
  S3_ACCESS_KEY_ID: "key-id",
  S3_SECRET_ACCESS_KEY: "secret",
  S3_BUCKET: "avatars-public",
  S3_PRIVATE_BUCKET: "messages-private",
  STORAGE_PUBLIC_URL:
    "https://project-ref.supabase.co/storage/v1/object/public/avatars-public",
};

describe("getStorageConfig", () => {
  test.each([{}, { STORAGE_DRIVER: "" }, { STORAGE_DRIVER: "local" }])(
    "uses local disk for %j",
    (env) => {
      expect(getStorageConfig(env)).toEqual({ driver: "local" });
    },
  );

  test("tests never use the bucket configured in .env", () => {
    expect(getStorageConfig()).toEqual({ driver: "local" });
  });

  test("reads the S3 settings, with the region and path style defaulted", () => {
    expect(getStorageConfig(S3_ENV)).toEqual({
      driver: "s3",
      endpoint: S3_ENV.S3_ENDPOINT,
      region: "auto",
      forcePathStyle: false,
      accessKeyId: "key-id",
      secretAccessKey: "secret",
      publicBucket: "avatars-public",
      publicUrl: S3_ENV.STORAGE_PUBLIC_URL,
      privateBucket: "messages-private",
    });
  });

  test("reads the region and path style, and trims the public URL's slash", () => {
    expect(
      getStorageConfig({
        ...S3_ENV,
        S3_REGION: "eu-west-2",
        S3_FORCE_PATH_STYLE: "true",
        STORAGE_PUBLIC_URL: "https://cdn.example.com/",
      }),
    ).toMatchObject({
      region: "eu-west-2",
      forcePathStyle: true,
      publicUrl: "https://cdn.example.com",
    });
  });

  test("reports every missing setting at once", () => {
    const read = () => getStorageConfig({ STORAGE_DRIVER: "s3" });

    for (const key of Object.keys(S3_ENV).slice(1)) {
      expect(read).toThrow(`${key} is required`);
    }
  });

  test("never puts the secret in an error", () => {
    const env = {
      ...S3_ENV,
      S3_ENDPOINT: "nope",
      S3_SECRET_ACCESS_KEY: "hunter2",
    };

    expect(() => getStorageConfig(env)).toThrow(
      "S3_ENDPOINT must be an http(s) URL",
    );
    expect(() => getStorageConfig(env)).not.toThrow("hunter2");
  });

  test("refuses one bucket for both public and private images", () => {
    expect(() =>
      getStorageConfig({ ...S3_ENV, S3_PRIVATE_BUCKET: S3_ENV.S3_BUCKET }),
    ).toThrow("must be a different bucket");
  });

  test.each([
    [{ STORAGE_DRIVER: "ftp" }, 'must be "local" or "s3"'],
    [{ ...S3_ENV, S3_FORCE_PATH_STYLE: "yes" }, 'must be "true" or "false"'],
    [{ ...S3_ENV, STORAGE_PUBLIC_URL: "ftp://x" }, "http(s) URL"],
  ])("rejects invalid settings", (env, message) => {
    expect(() => getStorageConfig(env)).toThrow(message);
  });
});
