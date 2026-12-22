import {
  populateConversation,
  populateGroupConversation,
  populateMessage,
  populateUser,
  populateUserAccount,
  populateUserConversation,
  resetDbTables,
} from "./helpers/database.ts";
import { beforeEach, describe, expect, test } from "vitest";
import { isoDateString } from "./helpers/types.ts";
import { prisma } from "../src/lib/prisma.ts";
import {
  createAuthenticatedAgentAs,
  createUnauthenticatedAgent,
} from "./helpers/auth.ts";

// Conversations 1 (John-Aisha) and 2 (John-Phillipe), then group 3 "Weekend
// plans" of John, Aisha and Phillipe. John's contacts are Aisha, Phillipe and
// Jane.
beforeEach(async () => {
  await resetDbTables();
  await populateUser();
  await populateUserAccount();
  await populateConversation();
  await populateUserConversation();
  await populateMessage();
  await populateGroupConversation();
});

const john = { id: 1, firstName: "John", lastName: "Doe", avatarUrl: null };
const aisha = { id: 2, firstName: "Aisha", lastName: "Doe", avatarUrl: null };
const phillipe = {
  id: 3,
  firstName: "Phillipe",
  lastName: "Doe",
  avatarUrl: null,
};

const withEmail = <T extends { firstName: string }>(person: T) => ({
  ...person,
  email: `${person.firstName.toLowerCase()}.doe01@email.com`,
});

const GROUP_ID = 3;

interface ListedConversation {
  id: number;
  unreadCount: number;
}

const listOf = async (accountId: number): Promise<ListedConversation[]> => {
  const res = await createAuthenticatedAgentAs(accountId)
    .get("/api/conversations")
    .expect(200);
  return (res.body as { data: ListedConversation[] }).data;
};

const listedIds = async (accountId: number): Promise<number[]> =>
  (await listOf(accountId)).map(({ id }) => id);

const unreadTotalOf = async (accountId: number): Promise<number> => {
  const res = await createAuthenticatedAgentAs(accountId)
    .get("/api/conversations/unread-count")
    .expect(200);
  return (res.body as { data: { unreadCount: number } }).data.unreadCount;
};

const groupMemberCount = () =>
  prisma.userConversation.count({
    where: { conversationId: GROUP_ID, deletedAt: null },
  });

describe("group conversations", () => {
  test.each([
    ["post", "/api/conversations/groups"],
    ["patch", "/api/conversations/3"],
    ["post", "/api/conversations/3/members"],
    ["post", "/api/conversations/3/leave"],
  ] as const)("%s %s returns 401 without a token", async (method, path) => {
    await createUnauthenticatedAgent()[method](path).expect(401);
  });

  describe("create group route", () => {
    test("creates a group with the chosen contacts", async () => {
      const res = await createAuthenticatedAgentAs(1)
        .post("/api/conversations/groups")
        .send({ memberIds: [3, 2], name: "Book club", content: "Welcome!" });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({ success: true, data: { id: 4 } });

      const aishaList = await listOf(2);
      expect(aishaList.at(0)).toEqual({
        id: 4,
        isGroup: true,
        name: "Book club",
        updatedAt: isoDateString(),
        unreadCount: 1,
        participants: [john, phillipe],
        latestMessage: {
          id: 7,
          content: "Welcome!",
          createdAt: isoDateString(),
          senderId: 1,
          imageCount: 0,
          senderFirstName: "John",
        },
      });
    });

    test("hides an empty group from the other members until its first message", async () => {
      const johnAgent = createAuthenticatedAgentAs(1);
      await johnAgent
        .post("/api/conversations/groups")
        .send({ memberIds: [2, 3] })
        .expect(201);

      expect(await listedIds(1)).toContain(4);
      expect(await listedIds(2)).not.toContain(4);

      await johnAgent
        .post("/api/conversations/4/messages")
        .send({ content: "Hi both" })
        .expect(201);

      expect(await listedIds(2)).toContain(4);
      expect(await listedIds(3)).toContain(4);
    });

    test("always creates a new group, even with the same members", async () => {
      const johnAgent = createAuthenticatedAgentAs(1);
      const first = await johnAgent
        .post("/api/conversations/groups")
        .send({ memberIds: [2, 3] });
      const second = await johnAgent
        .post("/api/conversations/groups")
        .send({ memberIds: [2, 3] });

      expect(first.body).toEqual({ success: true, data: { id: 4 } });
      expect(second.body).toEqual({ success: true, data: { id: 5 } });
    });

    test.each([
      ["  Trip  ", "Trip"],
      ["   ", null],
      [null, null],
    ])("stores the name %j as %j", async (name, stored) => {
      await createAuthenticatedAgentAs(1)
        .post("/api/conversations/groups")
        .send({ memberIds: [2, 3], name })
        .expect(201);

      const group = await prisma.conversation.findUniqueOrThrow({
        where: { id: 4 },
      });
      expect(group).toMatchObject({ isGroup: true, name: stored });
    });

    test("returns 400 when a member isn't one of the caller's contacts", async () => {
      // Aisha has no contacts
      const res = await createAuthenticatedAgentAs(2)
        .post("/api/conversations/groups")
        .send({ memberIds: [1, 3] });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        success: false,
        message: "You can only add your contacts to a group",
      });
      expect(await prisma.conversation.count()).toBe(3);
    });

    test("returns 400 for a contact whose account was deleted", async () => {
      await createAuthenticatedAgentAs(4).delete("/api/users/4").expect(200);

      const res = await createAuthenticatedAgentAs(1)
        .post("/api/conversations/groups")
        .send({ memberIds: [2, 4] });

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        message: "You can only add your contacts to a group",
      });
    });

    test("returns 400 when the caller adds themselves", async () => {
      const res = await createAuthenticatedAgentAs(1)
        .post("/api/conversations/groups")
        .send({ memberIds: [1, 2] });

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ success: false });
    });

    test.each([
      [
        "too few members",
        { memberIds: [2] },
        "Choose between 2 and 49 members",
      ],
      ["no members", {}, "Choose between 2 and 49 members"],
      [
        "too many members",
        { memberIds: Array.from({ length: 50 }, (_, i) => i + 2) },
        "Choose between 2 and 49 members",
      ],
      [
        "duplicate members",
        { memberIds: [2, 2] },
        "Each member can only be added once",
      ],
      [
        "an invalid member ID",
        { memberIds: [2, "abc"] },
        "Invalid member ID, expected number",
      ],
      [
        "a name that's too long",
        { memberIds: [2, 3], name: "a".repeat(101) },
        "Group name must be at most 100 characters",
      ],
      ["empty content", { memberIds: [2, 3], content: "" }, "Message required"],
    ])("returns a validation error for %s", async (_case, body, msg) => {
      const res = await createAuthenticatedAgentAs(1)
        .post("/api/conversations/groups")
        .send(body);

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        success: false,
        errors: expect.arrayContaining([
          expect.objectContaining({ msg }),
        ]) as unknown,
      });
      expect(await prisma.conversation.count()).toBe(3);
    });
  });

  describe("listing and reading a group", () => {
    test("lists the group with every other member", async () => {
      const [newest] = await listOf(1);

      expect(newest).toEqual({
        id: GROUP_ID,
        isGroup: true,
        name: "Weekend plans",
        updatedAt: "2026-01-01T22:10:00.000Z",
        unreadCount: 0,
        participants: [aisha, phillipe],
        latestMessage: {
          id: 6,
          content: "I'm in",
          createdAt: "2026-01-01T22:10:00.000Z",
          senderId: 2,
          imageCount: 0,
          senderFirstName: "Aisha",
        },
      });
    });

    test("shows each message's sender and who has read it", async () => {
      await createAuthenticatedAgentAs(3)
        .post("/api/conversations/3/messages/receipts")
        .expect(201);

      const res = await createAuthenticatedAgentAs(2).get(
        "/api/conversations/3",
      );

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        success: true,
        data: {
          id: GROUP_ID,
          isGroup: true,
          name: "Weekend plans",
          updatedAt: "2026-01-01T22:10:00.000Z",
          participants: [withEmail(john), withEmail(phillipe)],
          messages: [
            {
              id: 5,
              content: "Hiking on Saturday?",
              createdAt: "2026-01-01T22:00:00.000Z",
              senderId: 1,
              sender: john,
              images: [],
              readBy: [3],
            },
            {
              id: 6,
              content: "I'm in",
              createdAt: "2026-01-01T22:10:00.000Z",
              senderId: 2,
              sender: aisha,
              images: [],
              readBy: [3],
            },
          ],
        },
      });
    });

    test("keeps a former member's messages but drops them from the members", async () => {
      await createAuthenticatedAgentAs(2)
        .post("/api/conversations/3/leave")
        .expect(200);

      const res = await createAuthenticatedAgentAs(1).get(
        "/api/conversations/3",
      );

      expect(res.body).toMatchObject({
        data: {
          participants: [withEmail(phillipe)],
          messages: [{ sender: john }, { sender: aisha }],
        },
      });
      expect((await listOf(1)).at(0)).toMatchObject({
        participants: [phillipe],
        latestMessage: { senderId: 2, senderFirstName: "Aisha" },
      });
    });

    test("a group with no other members left has no participants", async () => {
      await createAuthenticatedAgentAs(2).post("/api/conversations/3/leave");
      await createAuthenticatedAgentAs(3).post("/api/conversations/3/leave");

      expect((await listOf(1)).at(0)).toMatchObject({
        id: GROUP_ID,
        participants: [],
      });
    });

    test("starting a conversation with someone you only share a group with creates a two-person one", async () => {
      // Aisha and Phillipe share group 3 but have no conversation of their own
      const res = await createAuthenticatedAgentAs(2)
        .post("/api/conversations")
        .send({ recipientId: 3, content: "Hey" });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({ success: true, data: { id: 4 } });
    });
  });

  describe("sending to a group", () => {
    test("raises the unread count of every other current member", async () => {
      await createAuthenticatedAgentAs(1)
        .post("/api/conversations/3/messages")
        .send({ content: "See you at 9" })
        .expect(201);

      expect(await unreadTotalOf(1)).toBe(0);
      expect(await unreadTotalOf(2)).toBe(1);
      expect(await unreadTotalOf(3)).toBe(3);
    });

    test("skips members who have left", async () => {
      await createAuthenticatedAgentAs(2).post("/api/conversations/3/leave");

      await createAuthenticatedAgentAs(1)
        .post("/api/conversations/3/messages")
        .send({ content: "Just us now" })
        .expect(201);

      const aishaMembership = await prisma.userConversation.findUniqueOrThrow({
        where: {
          userAccountId_conversationId: {
            userAccountId: 2,
            conversationId: GROUP_ID,
          },
        },
      });
      expect(aishaMembership).toMatchObject({
        unreadCount: 0,
        deletedAt: expect.any(Date) as unknown,
      });
      expect(await listedIds(2)).not.toContain(GROUP_ID);
    });

    test("brings the group back for a member who archived it", async () => {
      const aishaAgent = createAuthenticatedAgentAs(2);
      await aishaAgent.delete("/api/conversations/3").expect(200);
      expect(await listedIds(2)).not.toContain(GROUP_ID);

      await createAuthenticatedAgentAs(3)
        .post("/api/conversations/3/messages")
        .send({ content: "Still on?" })
        .expect(201);

      expect(await listedIds(2)).toContain(GROUP_ID);
    });
  });

  describe("rename group route", () => {
    test("any member can rename the group", async () => {
      const res = await createAuthenticatedAgentAs(3)
        .patch("/api/conversations/3")
        .send({ name: "  Hiking trip " });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ success: true, data: { id: GROUP_ID } });
      expect((await listOf(1)).at(0)).toMatchObject({ name: "Hiking trip" });
    });

    test.each([[null], [""], ["   "]])(
      "clears the name with %j",
      async (name) => {
        await createAuthenticatedAgentAs(1)
          .patch("/api/conversations/3")
          .send({ name })
          .expect(200);

        expect((await listOf(1)).at(0)).toMatchObject({ name: null });
      },
    );

    test("requires a name in the body", async () => {
      const res = await createAuthenticatedAgentAs(1)
        .patch("/api/conversations/3")
        .send({});

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        errors: [
          expect.objectContaining({
            msg: "Group name is required (null clears it)",
          }),
        ],
      });
    });

    test("returns a validation error for a name that's too long", async () => {
      const res = await createAuthenticatedAgentAs(1)
        .patch("/api/conversations/3")
        .send({ name: "a".repeat(101) });

      expect(res.status).toBe(400);
    });

    test("returns 400 for a two-person conversation", async () => {
      const res = await createAuthenticatedAgentAs(1)
        .patch("/api/conversations/1")
        .send({ name: "Us" });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        success: false,
        message: "This conversation isn't a group",
      });
    });

    test("returns 404 for someone who isn't a member", async () => {
      const res = await createAuthenticatedAgentAs(4)
        .patch("/api/conversations/3")
        .send({ name: "Mine now" });

      expect(res.status).toBe(404);
      expect(
        await prisma.conversation.findUniqueOrThrow({ where: { id: 3 } }),
      ).toMatchObject({ name: "Weekend plans" });
    });
  });

  describe("add group members route", () => {
    test("adds the caller's contacts to the group", async () => {
      const res = await createAuthenticatedAgentAs(1)
        .post("/api/conversations/3/members")
        .send({ memberIds: [4] });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ success: true, data: { id: GROUP_ID } });

      const janeView = await createAuthenticatedAgentAs(4)
        .get("/api/conversations/3")
        .expect(200);
      expect(janeView.body).toMatchObject({
        data: {
          participants: [
            withEmail(aisha),
            withEmail(john),
            withEmail(phillipe),
          ],
        },
      });
      expect(await listedIds(4)).toContain(GROUP_ID);
    });

    test("restores a member who left", async () => {
      await createAuthenticatedAgentAs(2).post("/api/conversations/3/leave");

      await createAuthenticatedAgentAs(1)
        .post("/api/conversations/3/members")
        .send({ memberIds: [2] })
        .expect(200);

      await createAuthenticatedAgentAs(2)
        .get("/api/conversations/3")
        .expect(200);
      expect(await listedIds(2)).toContain(GROUP_ID);
    });

    test("skips people who are already members", async () => {
      await createAuthenticatedAgentAs(1)
        .post("/api/conversations/3/members")
        .send({ memberIds: [1, 2, 3] })
        .expect(200);

      expect(await groupMemberCount()).toBe(3);
      // Phillipe's unread messages are untouched
      expect(await unreadTotalOf(3)).toBe(2);
    });

    test("keeps an empty group hidden from a new member until its first message", async () => {
      const agent = createAuthenticatedAgentAs(1);
      await agent
        .post("/api/conversations/groups")
        .send({ memberIds: [2, 3] })
        .expect(201);
      await agent
        .post("/api/conversations/4/members")
        .send({ memberIds: [4] })
        .expect(200);

      expect(await listedIds(4)).not.toContain(4);
    });

    test("returns 400 when someone isn't the caller's contact", async () => {
      // Aisha has no contacts
      const res = await createAuthenticatedAgentAs(2)
        .post("/api/conversations/3/members")
        .send({ memberIds: [4] });

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        message: "You can only add your contacts to a group",
      });
      expect(await groupMemberCount()).toBe(3);
    });

    test("returns 400 when the group would grow past 50 members", async () => {
      // Accounts 5-52 as John's contacts: 3 members + 48 would be 51
      const extraIds = Array.from({ length: 48 }, (_, i) => i + 5);
      await prisma.user.createMany({
        data: extraIds.map((id) => ({
          firstName: "Extra",
          lastName: String(id),
          email: `extra${String(id)}@email.com`,
        })),
      });
      await prisma.userAccount.createMany({
        data: extraIds.map((id) => ({
          username: `extra${String(id)}`,
          password: "unused",
          userId: id,
        })),
      });
      await prisma.contact.createMany({
        data: extraIds.map((contactAccountId) => ({
          userAccountId: 1,
          contactAccountId,
        })),
      });
      const agent = createAuthenticatedAgentAs(1);

      const tooMany = await agent
        .post("/api/conversations/3/members")
        .send({ memberIds: extraIds });
      expect(tooMany.status).toBe(400);
      expect(tooMany.body).toEqual({
        success: false,
        message: "Groups can have at most 50 members",
      });
      expect(await groupMemberCount()).toBe(3);

      await agent
        .post("/api/conversations/3/members")
        .send({ memberIds: extraIds.slice(0, 47) })
        .expect(200);
      expect(await groupMemberCount()).toBe(50);
    });

    test("returns 400 for a two-person conversation", async () => {
      const res = await createAuthenticatedAgentAs(1)
        .post("/api/conversations/1/members")
        .send({ memberIds: [4] });

      expect(res.status).toBe(400);
      expect(
        await prisma.userConversation.count({ where: { conversationId: 1 } }),
      ).toBe(2);
    });

    test("returns 404 for someone who isn't a member", async () => {
      const res = await createAuthenticatedAgentAs(4)
        .post("/api/conversations/3/members")
        .send({ memberIds: [1] });

      expect(res.status).toBe(404);
    });

    test("returns a validation error without members", async () => {
      const res = await createAuthenticatedAgentAs(1)
        .post("/api/conversations/3/members")
        .send({ memberIds: [] });

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        errors: [
          expect.objectContaining({ msg: "Choose between 1 and 49 members" }),
        ],
      });
    });
  });

  describe("leave group route", () => {
    test("removes the group for the caller only", async () => {
      const aishaAgent = createAuthenticatedAgentAs(2);

      const res = await aishaAgent.post("/api/conversations/3/leave");

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ success: true, data: { id: GROUP_ID } });
      expect(await listedIds(2)).not.toContain(GROUP_ID);
      await aishaAgent.get("/api/conversations/3").expect(404);
      await aishaAgent
        .post("/api/conversations/3/messages")
        .send({ content: "Wait" })
        .expect(404);
      expect(await listedIds(1)).toContain(GROUP_ID);
      expect(await listedIds(3)).toContain(GROUP_ID);
    });

    test("drops the group's unread messages from the caller's total", async () => {
      expect(await unreadTotalOf(3)).toBe(2);

      await createAuthenticatedAgentAs(3)
        .post("/api/conversations/3/leave")
        .expect(200);

      expect(await unreadTotalOf(3)).toBe(0);
    });

    test("returns 404 when leaving twice", async () => {
      const aishaAgent = createAuthenticatedAgentAs(2);
      await aishaAgent.post("/api/conversations/3/leave").expect(200);

      await aishaAgent.post("/api/conversations/3/leave").expect(404);
    });

    test("returns 400 for a two-person conversation", async () => {
      const res = await createAuthenticatedAgentAs(1).post(
        "/api/conversations/1/leave",
      );

      expect(res.status).toBe(400);
      expect(await listedIds(1)).toContain(1);
    });

    test("returns 404 for someone who isn't a member", async () => {
      await createAuthenticatedAgentAs(4)
        .post("/api/conversations/3/leave")
        .expect(404);
    });
  });
});
