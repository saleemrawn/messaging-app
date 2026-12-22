import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import { prisma } from "../src/lib/prisma.ts";
import * as conversationRepository from "../src/conversation/conversation-repository.ts";
import { signImageKey } from "../src/message-image/message-image-signing.ts";
import { getLimiter } from "../src/rate-limit/limiters.ts";
import { MESSAGE_IMAGE_UPLOAD_LIMIT } from "../src/rate-limit/rate-limit-config.ts";
import {
  populateConversation,
  populateGroupConversation,
  populateMessage,
  populateUser,
  populateUserAccount,
  populateUserConversation,
  resetDbTables,
} from "./helpers/database.ts";
import {
  createAuthenticatedAgent,
  createAuthenticatedAgentAs,
  createUnauthenticatedAgent,
} from "./helpers/auth.ts";

const MESSAGES_PATH = "/api/conversations/1/messages";
const MAX_BYTES = 10 * 1024 * 1024;
const IMAGE_URL_PATTERN =
  /^\/message-images\/[a-f0-9-]{36}\.webp\?expires=\d+&signature=[a-f0-9]{64}$/;

interface ImageBody {
  id: number;
  url: string;
  width: number;
  height: number;
}

interface MessageBody {
  id: number;
  content: string;
  images: ImageBody[];
}

let storageDir: string;
const originalStorageDir = process.env.MESSAGE_IMAGE_STORAGE_DIR;

async function storedFiles(): Promise<string[]> {
  try {
    return await readdir(path.join(storageDir, "message-images"));
  } catch (_err: unknown) {
    // The folder is only created by the first upload.
    return [];
  }
}

function makeImage(width = 40, height = 30): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: "#3366ff" },
  })
    .png()
    .toBuffer();
}

const PNG = { filename: "photo.png", contentType: "image/png" };

interface SendOptions {
  as?: number;
  content?: string;
  to?: string;
}

function sendImages(
  images: Buffer[],
  { as = 1, content, to = MESSAGES_PATH }: SendOptions = {},
) {
  const request = createAuthenticatedAgentAs(as).post(to);
  if (content !== undefined) void request.field("content", content);
  for (const image of images) void request.attach("images", image, PNG);
  return request;
}

async function latestMessage(
  conversationId = 1,
  as = 1,
): Promise<MessageBody> {
  const res = await createAuthenticatedAgentAs(as)
    .get(`/api/conversations/${String(conversationId)}`)
    .expect(200);
  const { messages } = (res.body as { data: { messages: MessageBody[] } }).data;
  const message = messages.at(-1);
  if (!message) throw new Error("Expected a message");
  return message;
}

async function sendAndGetImageUrl(): Promise<string> {
  await sendImages([await makeImage()]).expect(201);
  const [image] = (await latestMessage()).images;
  return image.url;
}

const countMessages = () =>
  prisma.message.count({ where: { conversationId: 1 } });

beforeAll(async () => {
  storageDir = await mkdtemp(path.join(tmpdir(), "message-images-"));
  process.env.MESSAGE_IMAGE_STORAGE_DIR = storageDir;
});

afterAll(async () => {
  if (originalStorageDir === undefined) {
    delete process.env.MESSAGE_IMAGE_STORAGE_DIR;
  } else {
    process.env.MESSAGE_IMAGE_STORAGE_DIR = originalStorageDir;
  }
  await rm(storageDir, { recursive: true, force: true });
});

beforeEach(async () => {
  await rm(path.join(storageDir, "message-images"), {
    recursive: true,
    force: true,
  });
  await resetDbTables();
  await populateUser();
  await populateUserAccount();
  await populateConversation();
  await populateUserConversation();
  await populateMessage();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("POST /api/conversations/:id/messages with images", () => {
  test("sends an image without text", async () => {
    await sendImages([await makeImage(40, 30)]).expect(201);

    const message = await latestMessage();
    expect(message.content).toBe("");
    expect(message.images).toEqual([
      {
        id: 1,
        url: expect.stringMatching(IMAGE_URL_PATTERN) as string,
        width: 40,
        height: 30,
      },
    ]);
    expect(await storedFiles()).toHaveLength(1);
  });

  test("sends four images with a caption, in order", async () => {
    const images = await Promise.all(
      [10, 20, 30, 40].map((width) => makeImage(width)),
    );

    await sendImages(images, { content: "  Our trip  " }).expect(201);

    const message = await latestMessage();
    expect(message.content).toBe("Our trip");
    expect(message.images.map(({ width }) => width)).toEqual([10, 20, 30, 40]);
  });

  test("works through the cookie login too", async () => {
    const agent = await createAuthenticatedAgent();

    await agent
      .post(MESSAGES_PATH)
      .attach("images", await makeImage(), PNG)
      .expect(201);

    expect((await latestMessage()).images).toHaveLength(1);
  });

  test("raises the other member's unread count and counts images in the list", async () => {
    await sendImages([await makeImage(), await makeImage()]).expect(201);

    const res = await createAuthenticatedAgentAs(2).get("/api/conversations");

    expect(res.body).toMatchObject({
      data: [{ unreadCount: 1, latestMessage: { content: "", imageCount: 2 } }],
    });
  });

  test("every member of a group gets the images", async () => {
    await populateGroupConversation();

    await sendImages([await makeImage()], {
      to: "/api/conversations/3/messages",
    }).expect(201);

    expect((await latestMessage(3, 3)).images).toHaveLength(1);
  });

  test("accepts multipart text without images", async () => {
    await sendImages([], { content: "Just text" }).expect(201);

    expect(await latestMessage()).toMatchObject({
      content: "Just text",
      images: [],
    });
  });

  test("a JSON message has no images", async () => {
    await createAuthenticatedAgentAs(1)
      .post(MESSAGES_PATH)
      .send({ content: "Hello" })
      .expect(201);

    expect(await latestMessage()).toMatchObject({
      content: "Hello",
      images: [],
    });
  });

  test("rejects a multipart message with neither text nor images", async () => {
    const res = await sendImages([], { content: "   " });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      errors: [{ path: "content", msg: "Message required" }, {}],
    });
  });

  test("rejects a caption that is too long and stores nothing", async () => {
    const res = await sendImages([await makeImage()], {
      content: "a".repeat(5001),
    });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ errors: [{ path: "content" }] });
    expect(await storedFiles()).toEqual([]);
  });

  test("rejects a fifth image", async () => {
    const image = await makeImage();

    const res = await sendImages([image, image, image, image, image]);

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      message: "You can send up to 4 images at once",
    });
    expect(await storedFiles()).toEqual([]);
  });

  test("rejects an image over 10 MB", async () => {
    const res = await sendImages([Buffer.alloc(MAX_BYTES + 1)]);

    expect(res.status).toBe(413);
    expect(res.body).toMatchObject({
      message: "Each image must be 10 MB or smaller",
    });
  });

  test("rejects other file types by their declared type", async () => {
    const res = await createAuthenticatedAgentAs(1)
      .post(MESSAGES_PATH)
      .attach("images", Buffer.from("GIF89a"), {
        filename: "a.gif",
        contentType: "image/gif",
      });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      message: "Images must be JPG, PNG or WebP files",
    });
  });

  test("rejects images in another field", async () => {
    const res = await createAuthenticatedAgentAs(1)
      .post(MESSAGES_PATH)
      .attach("photo", await makeImage(), PNG);

    expect(res.status).toBe(400);
  });

  test("rejects a malformed upload", async () => {
    const res = await createAuthenticatedAgentAs(1)
      .post(MESSAGES_PATH)
      .set("Content-Type", "multipart/form-data; boundary=x")
      .send('--x\r\nContent-Disposition: form-data; name="images"');

    expect(res.status).toBe(400);
  });

  test("one bad file rejects the message and removes the images before it", async () => {
    const before = await countMessages();

    const res = await sendImages([
      await makeImage(),
      Buffer.from("not really a png"),
    ]);

    expect(res.status).toBe(400);
    expect(await storedFiles()).toEqual([]);
    expect(await countMessages()).toBe(before);
  });

  test("removes the images when the message can't be saved", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(
      conversationRepository,
      "addMessageToConversation",
    ).mockImplementation(async () => {
      // The image is already on disk when the message is written.
      expect(await storedFiles()).toHaveLength(1);
      throw new Error("Database is down");
    });

    const res = await sendImages([await makeImage()]);

    expect(res.status).toBe(500);
    expect(await storedFiles()).toEqual([]);
  });

  test("a non-member gets 404 and nothing is stored", async () => {
    const res = await sendImages([await makeImage()], { as: 4 });

    expect(res.status).toBe(404);
    expect(await storedFiles()).toEqual([]);
  });

  test("requires a login", async () => {
    const res = await createUnauthenticatedAgent()
      .post(MESSAGES_PATH)
      .attach("images", await makeImage(), PNG);

    expect(res.status).toBe(401);
  });

  test("limits image messages without limiting text", async () => {
    await getLimiter("messageImageUpload").penalty(
      "1",
      MESSAGE_IMAGE_UPLOAD_LIMIT.points,
    );

    const res = await sendImages([await makeImage()]);

    expect(res.status).toBe(429);
    expect(res.headers["retry-after"]).toBeDefined();
    await createAuthenticatedAgentAs(1)
      .post(MESSAGES_PATH)
      .send({ content: "Still works" })
      .expect(201);
  });
});

describe("message images in a conversation", () => {
  test("URLs stay the same between requests", async () => {
    // A fixed time, so the test can't straddle the hourly change.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date() });
    await sendImages([await makeImage()]).expect(201);

    expect(await latestMessage()).toEqual(await latestMessage());
  });

  test("a deleted message's images are no longer returned", async () => {
    await sendImages([await makeImage()]).expect(201);
    const { id } = await latestMessage();

    await createAuthenticatedAgentAs(1)
      .delete(`/api/messages/${String(id)}`)
      .expect(200);

    const latest = await latestMessage();
    expect(latest.id).not.toBe(id);
    expect(latest.images).toEqual([]);
  });

  test("never exposes the storage key as a field", async () => {
    await sendImages([await makeImage()]).expect(201);

    const [image] = (await latestMessage()).images;

    expect(image).not.toHaveProperty("key");
  });
});

describe("GET /api/message-images/:fileName", () => {
  test("serves the image from its signed URL without a login", async () => {
    const url = await sendAndGetImageUrl();

    const res = await createUnauthenticatedAgent().get(`/api${url}`);

    expect(res.status).toBe(200);
    expect(res.type).toBe("image/webp");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["cache-control"]).toMatch(
      /^private, max-age=\d+, immutable$/,
    );
    expect(await sharp(res.body as Buffer).metadata()).toMatchObject({
      format: "webp",
      width: 40,
    });
  });

  test("refuses a changed signature", async () => {
    const url = await sendAndGetImageUrl();

    const res = await createUnauthenticatedAgent().get(
      `/api${url.replace(/signature=.*/, `signature=${"0".repeat(64)}`)}`,
    );

    expect(res.status).toBe(403);
  });

  test("refuses a later expiry", async () => {
    const url = await sendAndGetImageUrl();

    const res = await createUnauthenticatedAgent().get(
      `/api${url.replace(/expires=\d+/, "expires=99999999999")}`,
    );

    expect(res.status).toBe(403);
  });

  test("refuses an expired URL", async () => {
    const url = await sendAndGetImageUrl();
    const key = url.slice(1, url.indexOf("?"));
    const { expires, signature } = signImageKey(
      key,
      new Date("2026-01-01T00:00:00Z"),
    );

    const res = await createUnauthenticatedAgent().get(
      `/api/${key}?expires=${String(expires)}&signature=${signature}`,
    );

    expect(res.status).toBe(403);
  });

  test("refuses the image without a signature", async () => {
    const url = await sendAndGetImageUrl();

    const res = await createUnauthenticatedAgent().get(
      `/api${url.slice(0, url.indexOf("?"))}`,
    );

    expect(res.status).toBe(400);
  });

  test.each(["..%2F..%2F.env", "photo.webp", "seed-01.jpg"])(
    "refuses the file name %s",
    async (fileName) => {
      const res = await createUnauthenticatedAgent().get(
        `/api/message-images/${fileName}?expires=99999999999&signature=ab`,
      );

      expect(res.status).toBe(400);
    },
  );

  test("returns 404 when the file is missing", async () => {
    const url = await sendAndGetImageUrl();
    await rm(path.join(storageDir, "message-images"), { recursive: true });

    const res = await createUnauthenticatedAgent().get(`/api${url}`);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, message: "Image not found" });
  });
});
