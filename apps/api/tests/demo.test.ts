import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import request from "supertest";
import { app, createApp } from "../src/app.ts";
import { prisma } from "../src/lib/prisma.ts";
import {
  ACCOUNT_LIMIT,
  LOGIN_ATTEMPTS_BY_IP_LIMIT,
} from "../src/rate-limit/rate-limit-config.ts";
import { DEMO_PEOPLE, VISITOR, buildDemo } from "../src/demo/demo-data.ts";
import { resetDemo } from "../src/demo/demo-reset-repository.ts";
import { createAuthenticatedAgentAs } from "./helpers/auth.ts";
import {
  populateConversation,
  populateGroupConversation,
  populateMessage,
  populateUser,
  populateUserAccount,
  populateUserConversation,
  resetDbTables,
} from "./helpers/database.ts";

const JOHN_ID = 1;
const JOHN_EMAIL = "john.doe01@email.com";
const DEMO_FORBIDDEN = {
  success: false,
  message: "This isn't available in the demo",
};

interface Row {
  id: number;
}
const dataOf = (res: request.Response) =>
  (res.body as { data: Row[] }).data;

async function createDemoAgent() {
  const agent = request.agent(app);
  await agent.post("/api/auth/demo").expect(200);
  return agent;
}

async function findDemoIds() {
  const accounts = await prisma.userAccount.findMany({
    where: { isDemo: true },
    orderBy: { id: "asc" },
    select: { id: true, username: true },
  });
  const visitor = accounts.find(({ username }) => username === "demo");
  const other = accounts.find(({ username }) => username !== "demo");
  if (!visitor || !other) throw new Error("The demo isn't set up");
  return {
    visitorId: visitor.id,
    otherId: other.id,
    all: accounts.map(({ id }) => id),
  };
}

// Everything the real accounts own, to compare before and after.
const readRealData = async () => ({
  accounts: await prisma.userAccount.findMany({
    where: { isDemo: false },
    include: { user: true },
    orderBy: { id: "asc" },
  }),
  conversations: await prisma.conversation.findMany({
    where: { userConversations: { some: { userAccount: { isDemo: false } } } },
    include: { userConversations: true, messages: true },
    orderBy: { id: "asc" },
  }),
  contacts: await prisma.contact.findMany({
    where: { userAccount: { isDemo: false } },
    orderBy: { id: "asc" },
  }),
});

beforeEach(async () => {
  await resetDbTables();
  await populateUser();
  await populateUserAccount();
  await populateConversation();
  await populateUserConversation();
  await populateMessage();
  await populateGroupConversation();
});

describe("buildDemo", () => {
  test("keeps every message in the past, oldest first", () => {
    const now = new Date("2026-06-12T12:00:00Z");
    const { conversations, groups } = buildDemo(now);

    for (const { messages } of [...conversations, ...groups]) {
      const times = messages.map(({ createdAt }) => createdAt.getTime());
      expect(times).toEqual([...times].sort((a, b) => a - b));
      expect(times.at(-1)).toBeLessThan(now.getTime());
    }
  });

  test("only leaves messages from other people unread", () => {
    const { conversations, groups } = buildDemo(new Date());

    for (const { messages, unreadCounts } of [...conversations, ...groups]) {
      const unread = unreadCounts[VISITOR];
      const tail = unread === 0 ? [] : messages.slice(-unread);
      expect(tail.every(({ senderIndex }) => senderIndex !== VISITOR)).toBe(
        true,
      );
    }
  });
});

describe("resetDemo", () => {
  test("creates the demo without changing real accounts", async () => {
    const before = await readRealData();

    await resetDemo();

    expect(await readRealData()).toEqual(before);
    const { all } = await findDemoIds();
    expect(all).toHaveLength(DEMO_PEOPLE.length);
  });

  test("puts the demo back, keeping its account ids", async () => {
    await resetDemo();
    const { all, visitorId } = await findDemoIds();
    const agent = await createDemoAgent();
    const [first] = dataOf(await agent.get("/api/conversations"));
    const countBefore = await prisma.message.count();
    await agent
      .post(`/api/conversations/${String(first.id)}/messages`)
      .send({ content: "Left by a visitor" })
      .expect(201);
    await agent
      .post("/api/conversations/groups")
      .send({ memberIds: all.filter((id) => id !== visitorId).slice(0, 2) })
      .expect(201);
    const before = await readRealData();

    await resetDemo();

    expect(await readRealData()).toEqual(before);
    expect((await findDemoIds()).all).toEqual(all);
    expect(await prisma.message.count()).toBe(countBefore);
    expect(
      await prisma.message.count({ where: { content: "Left by a visitor" } }),
    ).toBe(0);
    // Still signed in, with the starting conversations.
    const { conversations, groups } = buildDemo(new Date());
    expect(dataOf(await agent.get("/api/conversations"))).toHaveLength(
      conversations.length + groups.length,
    );
  });

  test("refuses to take over a real account", async () => {
    await prisma.userAccount.update({
      where: { id: JOHN_ID },
      data: { username: "demo" },
    });
    const before = await readRealData();

    await expect(resetDemo()).rejects.toThrow(/already use/);

    expect(await readRealData()).toEqual(before);
    expect(await prisma.userAccount.count({ where: { isDemo: true } })).toBe(0);
  });

  test("deletes nothing if a real account is in a demo conversation", async () => {
    await resetDemo();
    const { visitorId } = await findDemoIds();
    const { conversationId } = await prisma.userConversation.findFirstOrThrow({
      where: { userAccountId: visitorId },
    });
    await prisma.userConversation.create({
      data: { userAccountId: JOHN_ID, conversationId },
    });
    const countBefore = await prisma.message.count();

    await expect(resetDemo()).rejects.toThrow(/Real accounts are in demo/);

    expect(await prisma.message.count()).toBe(countBefore);
  });
});

describe("POST /api/auth/demo", () => {
  test("signs a visitor in to the demo account", async () => {
    await resetDemo();
    const agent = await createDemoAgent();

    const res = await agent.get("/api/auth/me");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      data: { username: "demo", firstName: "Demo", isDemo: true },
    });
  });

  test("returns 404 when the demo isn't set up", async () => {
    const res = await request(app).post("/api/auth/demo");

    expect(res.status).toBe(404);
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  test("never signs in to a real account named demo", async () => {
    await prisma.userAccount.update({
      where: { id: JOHN_ID },
      data: { username: "demo" },
    });

    const res = await request(app).post("/api/auth/demo");

    expect(res.status).toBe(404);
  });

  test("limits attempts per IP", async () => {
    await resetDemo();
    for (let i = 0; i < LOGIN_ATTEMPTS_BY_IP_LIMIT.points; i++) {
      await request(app).post("/api/auth/demo").expect(200);
    }

    const res = await request(app).post("/api/auth/demo");

    expect(res.status).toBe(429);
  });
});

describe("resetting the demo on sign-in", () => {
  const MINUTE_MS = 60_000;
  const HOUR_MS = 60 * MINUTE_MS;
  const LEFT_BEHIND = "Left by a visitor";

  // Sign-ins touch the visitor's account, and resets touch every demo account.
  const setLastSignIn = (msAgo: number) =>
    prisma.userAccount.updateMany({
      where: { username: "demo" },
      data: { updatedAt: new Date(Date.now() - msAgo) },
    });
  const setLastReset = (msAgo: number) =>
    prisma.userAccount.updateMany({
      where: { isDemo: true, username: { not: "demo" } },
      data: { updatedAt: new Date(Date.now() - msAgo) },
    });
  const countLeftBehind = () =>
    prisma.message.count({ where: { content: LEFT_BEHIND } });
  const findNewestConversationId = async () => {
    const { _max } = await prisma.conversation.aggregate({ _max: { id: true } });
    return _max.id ?? 0;
  };

  beforeEach(async () => {
    await resetDemo();
    const agent = await createDemoAgent();
    const [first] = dataOf(await agent.get("/api/conversations"));
    await agent
      .post(`/api/conversations/${String(first.id)}/messages`)
      .send({ content: LEFT_BEHIND })
      .expect(201);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("clears what visitors left once their sessions are over", async () => {
    await setLastSignIn(HOUR_MS + 2 * MINUTE_MS);
    const before = await readRealData();

    const agent = await createDemoAgent();

    expect(await countLeftBehind()).toBe(0);
    expect(await readRealData()).toEqual(before);
    const { conversations, groups } = buildDemo(new Date());
    expect(dataOf(await agent.get("/api/conversations"))).toHaveLength(
      conversations.length + groups.length,
    );
  });

  test("changes nothing while someone may still be signed in", async () => {
    await setLastSignIn(HOUR_MS - 2 * MINUTE_MS);
    await setLastReset(23 * HOUR_MS);

    await createDemoAgent();

    expect(await countLeftBehind()).toBe(1);
  });

  test("counts every sign-in as activity", async () => {
    await setLastSignIn(HOUR_MS - 2 * MINUTE_MS);
    const start = Date.now();

    await createDemoAgent();

    const visitor = await prisma.userAccount.findUniqueOrThrow({
      where: { username: "demo" },
    });
    expect(visitor.updatedAt.getTime()).toBeGreaterThanOrEqual(start);
  });

  test("resets a busy demo once a day", async () => {
    await setLastSignIn(MINUTE_MS);
    await setLastReset(24 * HOUR_MS + MINUTE_MS);

    await createDemoAgent();

    expect(await countLeftBehind()).toBe(0);
  });

  test("resets only once when visitors sign in together", async () => {
    await setLastSignIn(2 * HOUR_MS);
    const newestBefore = await findNewestConversationId();
    const { conversations, groups } = buildDemo(new Date());

    await Promise.all([createDemoAgent(), createDemoAgent(), createDemoAgent()]);

    expect(await findNewestConversationId()).toBe(
      newestBefore + conversations.length + groups.length,
    );
  });

  test("keeps the demo's photos", async () => {
    const readPhotos = () =>
      prisma.user.findMany({
        where: { userAccount: { isDemo: true } },
        orderBy: { id: "asc" },
        select: { id: true, avatarKey: true },
      });
    await resetDemo(["avatars/seed-01.jpg", "avatars/seed-02.jpg"]);
    const before = await readPhotos();
    await setLastSignIn(2 * HOUR_MS);

    await createDemoAgent();

    expect(before[0]?.avatarKey).toBe("avatars/seed-01.jpg");
    expect(await countLeftBehind()).toBe(0);
    expect(await readPhotos()).toEqual(before);
  });

  test("still signs the visitor in when the reset fails", async () => {
    const logError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const { visitorId } = await findDemoIds();
    const { conversationId } = await prisma.userConversation.findFirstOrThrow({
      where: { userAccountId: visitorId },
    });
    // Makes the reset refuse to run.
    await prisma.userConversation.create({
      data: { userAccountId: JOHN_ID, conversationId },
    });
    await setLastSignIn(2 * HOUR_MS);

    const agent = await createDemoAgent();

    await agent.get("/api/auth/me").expect(200);
    expect(await countLeftBehind()).toBe(1);
    expect(logError).toHaveBeenCalledOnce();
  });
});

describe("what the demo account can do", () => {
  beforeEach(async () => {
    await resetDemo();
  });

  test("sends text messages", async () => {
    const agent = await createDemoAgent();
    const [first] = dataOf(await agent.get("/api/conversations"));

    const res = await agent
      .post(`/api/conversations/${String(first.id)}/messages`)
      .send({ content: "Hello" });

    expect(res.status).toBe(201);
  });

  test("can't send images", async () => {
    const agent = await createDemoAgent();
    const [first] = dataOf(await agent.get("/api/conversations"));

    const res = await agent
      .post(`/api/conversations/${String(first.id)}/messages`)
      .field("content", "Hello")
      .attach("images", Buffer.from("not read"), "a.png");

    expect(res.status).toBe(403);
    expect(res.body).toEqual(DEMO_FORBIDDEN);
  });

  test("can't change or delete its account or photo", async () => {
    const agent = await createDemoAgent();
    const { visitorId } = await findDemoIds();
    const account = `/api/users/${String(visitorId)}`;

    const responses = [
      await agent
        .put(account)
        .send({ firstName: "New", lastName: "Name", email: "new@email.com" }),
      await agent.delete(account),
      await agent.put(`${account}/avatar`),
      await agent.delete(`${account}/avatar`),
    ];

    for (const res of responses) {
      expect(res.status).toBe(403);
      expect(res.body).toEqual(DEMO_FORBIDDEN);
    }
  });

  test("is rate limited per visitor, not all together", async () => {
    const proxiedApp = createApp({ trustProxy: 1 });
    const login = await request(proxiedApp).post("/api/auth/demo");
    const cookie = login.headers["set-cookie"] ?? "";
    const getMe = (ip: string) =>
      request(proxiedApp)
        .get("/api/auth/me")
        .set("Cookie", cookie)
        .set("X-Forwarded-For", ip);
    for (let i = 0; i < ACCOUNT_LIMIT.points; i++) await getMe("203.0.113.1");

    expect((await getMe("203.0.113.1")).status).toBe(429);
    expect((await getMe("203.0.113.2")).status).toBe(200);
  });
});

describe("keeping demo and real accounts apart", () => {
  beforeEach(async () => {
    await resetDemo();
  });

  test("the demo account can only look up demo users", async () => {
    const agent = await createDemoAgent();
    const { otherId } = await findDemoIds();
    const other = await prisma.user.findFirstOrThrow({
      where: { userAccount: { id: otherId } },
    });

    const found = await agent
      .get("/api/users/lookup")
      .query({ email: other.email });

    expect(found.status).toBe(200);
    expect(found.body).toMatchObject({ data: { id: otherId } });
    await agent.get("/api/users/lookup").query({ email: JOHN_EMAIL }).expect(404);
  });

  test("the demo account can't contact real users", async () => {
    const agent = await createDemoAgent();

    await agent.post("/api/contacts").send({ contactId: JOHN_ID }).expect(404);
    await agent
      .post("/api/conversations")
      .send({ recipientId: JOHN_ID, content: "Hi" })
      .expect(404);
    await agent
      .post("/api/conversations/groups")
      .send({ memberIds: [JOHN_ID, 2] })
      .expect(400);
  });

  test("real users can't look up or contact demo users", async () => {
    const agent = createAuthenticatedAgentAs(JOHN_ID);
    const { visitorId, otherId } = await findDemoIds();

    for (const id of [visitorId, otherId]) {
      await agent.post("/api/contacts").send({ contactId: id }).expect(404);
      await agent
        .post("/api/conversations")
        .send({ recipientId: id, content: "Hi" })
        .expect(404);
    }
    await agent
      .get("/api/users/lookup")
      .query({ email: DEMO_PEOPLE[VISITOR]?.email })
      .expect(404);
  });
});
