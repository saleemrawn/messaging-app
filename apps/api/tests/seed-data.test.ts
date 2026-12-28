import { describe, expect, test } from "vitest";
import {
  CONTACTS_PER_USER,
  MAX_GROUP_MEMBERS,
  MAX_GROUP_MESSAGES,
  MAX_MESSAGES_PER_CONVERSATION,
  MIN_GROUP_MEMBERS,
  MIN_GROUP_MESSAGES,
  UNREAD_PER_USER,
  buildAnchors,
  buildContacts,
  buildConversation,
  buildGroup,
  buildGroups,
  buildPairs,
  buildSeed,
  buildUsers,
  seedAvatarBaseName,
} from "../prisma/seed-data.ts";
import type { SeedConversation } from "../src/demo/seed-types.ts";

// Randomised builders: repeat each property check to cover many shapes.
const RUNS = 50;
const NOW = new Date(2026, 5, 15, 14, 30);
const MINUTE_MS = 60_000;

function startOfDay(date: Date): Date {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  return start;
}

function trailingRunLength({ messages }: SeedConversation): number {
  const last = messages.at(-1);
  let count = 0;
  for (const message of [...messages].reverse()) {
    if (message.senderIndex !== last?.senderIndex) break;
    count += 1;
  }
  return count;
}

describe("seed data builders", () => {
  test("buildUsers creates unique usernames and emails", () => {
    const users = buildUsers(4);

    expect(users).toHaveLength(4);
    expect(new Set(users.map((u) => u.username)).size).toBe(4);
    expect(new Set(users.map((u) => u.email)).size).toBe(4);
    for (const user of users) {
      expect(user.username).toMatch(/^[a-z0-9]+$/);
    }
  });

  test("buildPairs returns every unordered pair once", () => {
    expect(buildPairs(4)).toEqual([
      [0, 1],
      [0, 2],
      [0, 3],
      [1, 2],
      [1, 3],
      [2, 3],
    ]);
  });

  test("conversations have 1 to 5 messages from the pair, oldest first, ending at the anchor", () => {
    for (let run = 0; run < RUNS; run++) {
      const anchor = new Date(NOW.getTime() - 2 * 60 * MINUTE_MS);
      const conversation = buildConversation([1, 3], anchor, NOW);
      const { messages } = conversation;

      expect(messages.length).toBeGreaterThanOrEqual(1);
      expect(messages.length).toBeLessThanOrEqual(MAX_MESSAGES_PER_CONVERSATION);
      expect(messages.at(-1)?.createdAt).toEqual(anchor);
      for (const [i, message] of messages.entries()) {
        expect([1, 3]).toContain(message.senderIndex);
        expect(message.content.length).toBeGreaterThan(0);
        if (i > 0) {
          expect(message.createdAt.getTime()).toBeGreaterThan(
            messages[i - 1]?.createdAt.getTime() ?? Infinity,
          );
        }
      }
    }
  });

  test("unread counts match the messages the recipient hasn't read", () => {
    for (let run = 0; run < RUNS; run++) {
      const conversation = buildConversation([0, 2], NOW, NOW);
      const { messages, unreadCounts, pair } = conversation;
      const lastSender = messages.at(-1)?.senderIndex;
      const partner = pair.find((index) => index !== lastSender);
      const unreadMessages = messages.filter((m) => m.readAt === null);

      expect(unreadCounts[lastSender ?? -1]).toBe(0);
      expect([0, trailingRunLength(conversation)]).toContain(
        unreadCounts[partner ?? -1],
      );
      expect(unreadMessages).toHaveLength(unreadCounts[partner ?? -1] ?? -1);
      for (const message of unreadMessages) {
        expect(message.senderIndex).toBe(lastSender);
      }
    }
  });

  test("read receipts are never in the future and follow the message", () => {
    for (let run = 0; run < RUNS; run++) {
      for (const message of buildConversation([0, 1], NOW, NOW).messages) {
        if (message.readAt === null) continue;
        expect(message.readAt.getTime()).toBeGreaterThanOrEqual(
          message.createdAt.getTime(),
        );
        expect(message.readAt.getTime()).toBeLessThanOrEqual(NOW.getTime());
      }
    }
  });

  test("anchors are distinct and cover today, yesterday and older dates", () => {
    for (let run = 0; run < RUNS; run++) {
      const anchors = buildAnchors(6, NOW);
      const today = startOfDay(NOW).getTime();
      const yesterday = today - 24 * 60 * MINUTE_MS;

      expect(new Set(anchors.map((a) => a.getTime())).size).toBe(6);
      expect(anchors.every((a) => a.getTime() <= NOW.getTime())).toBe(true);
      expect(anchors.some((a) => a.getTime() >= today)).toBe(true);
      expect(
        anchors.some((a) => a.getTime() >= yesterday && a.getTime() < today),
      ).toBe(true);
      expect(anchors.some((a) => a.getTime() < yesterday)).toBe(true);
    }
  });

  test("anchors put 3 conversations today and 2 yesterday", () => {
    for (let run = 0; run < RUNS; run++) {
      const anchors = buildAnchors(10, NOW);
      const today = startOfDay(NOW).getTime();
      const yesterday = today - 24 * 60 * MINUTE_MS;

      expect(anchors.filter((a) => a.getTime() >= today)).toHaveLength(3);
      expect(
        anchors.filter((a) => a.getTime() >= yesterday && a.getTime() < today),
      ).toHaveLength(2);
      expect(new Set(anchors.map((a) => a.getTime())).size).toBe(10);
    }
  });

  test("the today anchor stays on today just after midnight", () => {
    const justAfterMidnight = new Date(2026, 5, 15, 0, 1);
    for (let run = 0; run < RUNS; run++) {
      const todayAnchor = buildAnchors(6, justAfterMidnight).at(0);

      expect(todayAnchor?.getTime()).toBeGreaterThanOrEqual(
        startOfDay(justAfterMidnight).getTime(),
      );
    }
  });

  test("buildSeed gives 21 users 20 conversations each, 5 of them unread", () => {
    const { users, conversations } = buildSeed(21, NOW);

    expect(users).toHaveLength(21);
    expect(conversations).toHaveLength(210);
    const times = conversations.map((c) => c.messages.at(-1)?.createdAt.getTime());
    expect(new Set(times).size).toBe(210);
    for (const userIndex of users.keys()) {
      const own = conversations.filter(({ pair }) => pair.includes(userIndex));
      const unread = own.filter((c) => (c.unreadCounts[userIndex] ?? 0) > 0);
      expect(own).toHaveLength(20);
      expect(unread).toHaveLength(UNREAD_PER_USER);
    }
  });

  test("buildSeed needs enough users to leave some conversations read", () => {
    expect(() => buildSeed(4, NOW)).toThrow(/more than/i);
  });

  test("buildConversation forces unread or read tails when asked", () => {
    for (let run = 0; run < RUNS; run++) {
      const unread = buildConversation([0, 1], NOW, NOW, 1);
      expect(unread.unreadCounts[1]).toBeGreaterThanOrEqual(1);
      expect(unread.unreadCounts[0]).toBe(0);
      expect(unread.messages.at(-1)?.senderIndex).toBe(0);

      const read = buildConversation([0, 1], NOW, NOW, null);
      expect(read.unreadCounts[0]).toBe(0);
      expect(read.unreadCounts[1]).toBe(0);
    }
  });
});

describe("seed group and contact builders", () => {
  test("buildGroups makes named and unnamed groups of 3 to 6 distinct members", () => {
    for (let run = 0; run < RUNS; run++) {
      const groups = buildGroups(21, NOW);

      expect(groups.map((g) => g.name)).toEqual([
        "Weekend plans",
        "Book club",
        "Project Falcon",
        null,
      ]);
      for (const { memberIndexes, messages } of groups) {
        expect(memberIndexes.length).toBeGreaterThanOrEqual(MIN_GROUP_MEMBERS);
        expect(memberIndexes.length).toBeLessThanOrEqual(MAX_GROUP_MEMBERS);
        expect(new Set(memberIndexes).size).toBe(memberIndexes.length);
        expect(messages.length).toBeGreaterThanOrEqual(MIN_GROUP_MESSAGES);
        expect(messages.length).toBeLessThanOrEqual(MAX_GROUP_MESSAGES);
        for (const message of messages) {
          expect(memberIndexes).toContain(message.senderIndex);
        }
        const times = messages.map((m) => m.createdAt.getTime());
        expect(times).toEqual([...times].sort((a, b) => a - b));
      }
    }
  });

  test("group reads skip the sender and match each member's unread count", () => {
    for (let run = 0; run < RUNS; run++) {
      const group = buildGroup(null, [0, 1, 2, 3], NOW, NOW);

      for (const member of group.memberIndexes) {
        const unread = group.messages.filter(
          (m) =>
            m.senderIndex !== member &&
            !m.reads.some(({ userIndex }) => userIndex === member),
        );
        expect(group.unreadCounts[member]).toBe(unread.length);
      }
      for (const message of group.messages) {
        const readers = message.reads.map(({ userIndex }) => userIndex);
        expect(readers).not.toContain(message.senderIndex);
        for (const { readAt } of message.reads) {
          expect(readAt.getTime()).toBeGreaterThanOrEqual(
            message.createdAt.getTime(),
          );
          expect(readAt.getTime()).toBeLessThanOrEqual(NOW.getTime());
        }
      }
    }
  });

  test("a member has read everything before their own latest message", () => {
    for (let run = 0; run < RUNS; run++) {
      const { memberIndexes, messages } = buildGroup(null, [0, 1, 2], NOW, NOW);

      for (const member of memberIndexes) {
        const lastSent = messages.findLastIndex(
          (m) => m.senderIndex === member,
        );
        // -1 (never sent) would make slice() check all but the last message
        if (lastSent < 0) continue;
        messages.slice(0, lastSent).forEach((message) => {
          if (message.senderIndex === member) return;
          expect(message.reads.map(({ userIndex }) => userIndex)).toContain(
            member,
          );
        });
      }
    }
  });

  test("buildContacts gives everyone the next users on the circle", () => {
    const contacts = buildContacts(21);

    expect(contacts).toHaveLength(21 * CONTACTS_PER_USER);
    expect(contacts).toContainEqual([20, 0]);
    for (const [owner, contact] of contacts) {
      expect(contact).not.toBe(owner);
    }
    const keys = contacts.map(
      ([owner, contact]) => `${String(owner)}-${String(contact)}`,
    );
    expect(new Set(keys).size).toBe(keys.length);
  });

  test("buildContacts never gives a user themselves in a small seed", () => {
    expect(buildContacts(3)).toEqual([
      [0, 1],
      [0, 2],
      [1, 2],
      [1, 0],
      [2, 0],
      [2, 1],
    ]);
  });

  test("buildSeed includes the groups and contacts", () => {
    const { groups, contacts } = buildSeed(21, NOW);

    expect(groups).toHaveLength(4);
    expect(contacts).toHaveLength(21 * CONTACTS_PER_USER);
  });
});

describe("seedAvatarBaseName", () => {
  test("numbers seed photos from 01 by user index", () => {
    expect(seedAvatarBaseName(0)).toBe("seed-01");
    expect(seedAvatarBaseName(8)).toBe("seed-09");
    expect(seedAvatarBaseName(20)).toBe("seed-21");
  });
});
