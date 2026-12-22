import {
  DeleteObjectCommand,
  NoSuchKey,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { afterEach, describe, expect, test, vi } from "vitest";
import { createS3AvatarStorage } from "../src/avatar/avatar-storage.ts";
import { createS3MessageImageStorage } from "../src/message-image/message-image-storage.ts";
import {
  createS3Client,
  createS3FileStorage,
  type S3Sender,
} from "../src/storage/s3-file-storage.ts";
import type { S3StorageConfig } from "../src/storage/storage-config.ts";

const CONFIG: S3StorageConfig = {
  driver: "s3",
  endpoint: "https://project-ref.storage.supabase.co/storage/v1/s3",
  region: "eu-west-2",
  forcePathStyle: true,
  accessKeyId: "key-id",
  secretAccessKey: "secret",
  publicBucket: "public-images",
  publicUrl: "https://cdn.example.com/public-images",
  privateBucket: "private-images",
};
const KEY = "message-images/3f0c2a52-6f0e-4b0e-9a57-0d8f5f0f7c11.webp";

// Records each command sent; `answer` decides what the bucket replies.
function fakeClient(answer: () => Promise<unknown> = () => Promise.resolve({})) {
  const sent: (PutObjectCommand | DeleteObjectCommand)[] = [];
  const client: S3Sender = {
    send: (command) => {
      sent.push(command);
      return answer();
    },
  };
  return { client, sent };
}

function createStorage(client: S3Sender) {
  return createS3FileStorage({
    client,
    bucket: "bucket",
    cacheControl: "private",
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe("S3 file storage", () => {
  test("puts an object with its type and cache header", async () => {
    const { client, sent } = fakeClient();
    const data = Buffer.from("image");

    await createStorage(client).put(KEY, data, "image/webp");

    expect(sent).toHaveLength(1);
    expect(sent[0]).toBeInstanceOf(PutObjectCommand);
    expect(sent[0].input).toEqual({
      Bucket: "bucket",
      Key: KEY,
      Body: data,
      ContentType: "image/webp",
      CacheControl: "private",
    });
  });

  test("deletes an object", async () => {
    const { client, sent } = fakeClient();

    await createStorage(client).delete(KEY);

    expect(sent[0]).toBeInstanceOf(DeleteObjectCommand);
    expect(sent[0].input).toEqual({ Bucket: "bucket", Key: KEY });
  });

  test("ignores a missing object when deleting", async () => {
    const { client } = fakeClient(() =>
      Promise.reject(new NoSuchKey({ message: "Missing", $metadata: {} })),
    );

    await expect(createStorage(client).delete(KEY)).resolves.toBeUndefined();
  });

  test("passes any other bucket error on", async () => {
    const failure = new Error("AccessDenied");
    const { client } = fakeClient(() => Promise.reject(failure));
    const storage = createStorage(client);

    await expect(
      storage.put(KEY, Buffer.from("x"), "image/webp"),
    ).rejects.toBe(failure);
    await expect(storage.delete(KEY)).rejects.toBe(failure);
  });
});

describe("S3 avatar storage", () => {
  test("uses the public bucket and its public URL", async () => {
    const { client, sent } = fakeClient();
    const storage = createS3AvatarStorage(client, CONFIG);

    await storage.put("avatars/a.png", Buffer.from("x"), "image/png");

    expect(sent[0].input).toMatchObject({
      Bucket: "public-images",
      CacheControl: "public, max-age=31536000, immutable",
    });
    await expect(storage.getUrl("avatars/a.png")).resolves.toBe(
      "https://cdn.example.com/public-images/avatars/a.png",
    );
  });
});

describe("S3 message image storage", () => {
  const createImageStorage = () =>
    createS3MessageImageStorage(createS3Client(CONFIG), CONFIG);

  function setTime(time: string) {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(time) });
  }

  test("signs a URL for the private bucket that lasts two hours from the window's start", async () => {
    setTime("2026-12-22T10:59:59.000Z");

    const url = new URL(await createImageStorage().getUrl(KEY));

    expect(url.origin + url.pathname).toBe(
      `${CONFIG.endpoint}/private-images/${KEY}`,
    );
    expect(url.searchParams.get("X-Amz-Date")).toBe("20261222T100000Z");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("7200");
    expect(url.searchParams.get("X-Amz-Signature")).toMatch(/^[a-f0-9]{64}$/);
    expect(url.href).not.toContain(CONFIG.secretAccessKey);
  });

  test("returns the same URL throughout an hour, then a new one", async () => {
    const storage = createImageStorage();
    setTime("2026-12-22T10:00:00.000Z");
    const first = await storage.getUrl(KEY);
    setTime("2026-12-22T10:59:59.999Z");
    const sameHour = await storage.getUrl(KEY);
    setTime("2026-12-22T11:00:00.000Z");
    const nextHour = await storage.getUrl(KEY);

    expect(sameHour).toBe(first);
    expect(nextHour).not.toBe(first);
  });
});

describe("S3 client", () => {
  test("uses the configured endpoint, region and credentials", async () => {
    const { config } = createS3Client(CONFIG);

    expect(config.forcePathStyle).toBe(true);
    expect(await config.region()).toBe("eu-west-2");
    expect(await config.credentials()).toMatchObject({
      accessKeyId: "key-id",
      secretAccessKey: "secret",
    });
    expect(await config.requestChecksumCalculation()).toBe("WHEN_REQUIRED");
  });
});
