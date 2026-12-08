import { describe, expect, test } from "vitest";
import {
  buildDirectConversation,
  buildMessage,
  toConversationSummary,
} from "../test-fixtures.ts";
import type { ConversationDetail } from "../types.ts";
import {
  hasConversationUpdates,
  type ConversationSnapshot,
} from "./has-conversation-updates.ts";

const john = { id: 1, firstName: "John", lastName: "Doe" };
const aisha = {
  id: 2,
  firstName: "Aisha",
  lastName: "Khan",
  email: "aisha.khan@email.com",
  avatarUrl: null,
};

function buildConversation(
  overrides: Partial<ConversationDetail> = {},
): ConversationDetail {
  return {
    ...buildDirectConversation({
      id: 1,
      updatedAt: "2026-12-08T09:00:00.000Z",
      participant: aisha,
      messages: [
        buildMessage({
          id: 1,
          content: "Hi Aisha",
          createdAt: "2026-12-08T09:00:00.000Z",
          sender: john,
        }),
      ],
    }),
    ...overrides,
  };
}

function snapshotOf(
  conversation: ConversationDetail,
  unreadCount = 0,
): ConversationSnapshot {
  return {
    conversations: [toConversationSummary(conversation, unreadCount)],
    conversation,
  };
}

describe("hasConversationUpdates", () => {
  test("returns false when nothing changed", () => {
    const conversation = buildConversation();

    expect(
      hasConversationUpdates(snapshotOf(conversation), snapshotOf(conversation)),
    ).toBe(false);
  });

  test("returns false for equal data in different objects", () => {
    expect(
      hasConversationUpdates(
        snapshotOf(buildConversation()),
        snapshotOf(buildConversation()),
      ),
    ).toBe(false);
  });

  test("returns true when an unread count changes", () => {
    const conversation = buildConversation();

    expect(
      hasConversationUpdates(
        snapshotOf(conversation),
        snapshotOf(conversation, 1),
      ),
    ).toBe(true);
  });

  test("returns true when the open conversation gets a message", () => {
    const current = buildConversation();
    const fresh = buildConversation({
      messages: [
        ...current.messages,
        buildMessage({
          id: 2,
          content: "Hi John",
          createdAt: "2026-12-08T09:05:00.000Z",
          sender: aisha,
        }),
      ],
    });

    expect(
      hasConversationUpdates(snapshotOf(current), snapshotOf(fresh)),
    ).toBe(true);
  });

  test("returns true when a message is read", () => {
    const current = buildConversation();
    const fresh = buildConversation({
      messages: current.messages.map((message) => ({
        ...message,
        readBy: [aisha.id],
      })),
    });

    expect(
      hasConversationUpdates(snapshotOf(current), snapshotOf(fresh)),
    ).toBe(true);
  });

  test("returns true when a conversation is added to the list", () => {
    const conversation = buildConversation();
    const other = buildConversation({ id: 2 });
    const fresh: ConversationSnapshot = {
      conversations: [
        toConversationSummary(other),
        toConversationSummary(conversation),
      ],
      conversation,
    };

    expect(hasConversationUpdates(snapshotOf(conversation), fresh)).toBe(true);
  });

  test("compares the list alone when no conversation is open", () => {
    const summary = toConversationSummary(buildConversation());

    expect(
      hasConversationUpdates(
        { conversations: [summary], conversation: null },
        { conversations: [summary], conversation: null },
      ),
    ).toBe(false);
  });
});
