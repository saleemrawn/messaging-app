import { describe, expect, test } from "vitest";
import type { ConversationSummary } from "../types.ts";
import { getMessagePreview } from "./message-preview.ts";

const CURRENT_USER_ID = 1;

function buildConversation(
  latestMessage: ConversationSummary["latestMessage"],
): ConversationSummary {
  return {
    id: 1,
    updatedAt: "2026-01-01T20:10:00.000Z",
    unreadCount: 0,
    isGroup: false,
    name: null,
    participants: [
      { id: 2, firstName: "Aisha", lastName: "Doe", avatarUrl: null },
    ],
    latestMessage,
  };
}

describe("getMessagePreview", () => {
  test("prefixes the caller's own message with You", () => {
    const conversation = buildConversation({
      id: 1,
      content: "See you soon",
      createdAt: "2026-01-01T20:10:00.000Z",
      senderId: CURRENT_USER_ID,
      imageCount: 0,
      senderFirstName: "John",
    });

    expect(getMessagePreview(conversation, CURRENT_USER_ID)).toBe(
      "You: See you soon",
    );
  });

  test("prefixes someone else's message with their first name", () => {
    const conversation = buildConversation({
      id: 2,
      content: "On my way",
      createdAt: "2026-01-01T20:10:00.000Z",
      senderId: 2,
      imageCount: 0,
      senderFirstName: "Aisha",
    });

    expect(getMessagePreview(conversation, CURRENT_USER_ID)).toBe(
      "Aisha: On my way",
    );
  });

  test.each([
    [1, "Aisha: Photo"],
    [3, "Aisha: 3 photos"],
  ])("describes %i images sent without text", (imageCount, expected) => {
    const conversation = buildConversation({
      id: 4,
      content: "",
      imageCount,
      createdAt: "2026-01-01T20:10:00.000Z",
      senderId: 2,
      senderFirstName: "Aisha",
    });

    expect(getMessagePreview(conversation, CURRENT_USER_ID)).toBe(expected);
  });

  test("prefers the caption of a message with images", () => {
    const conversation = buildConversation({
      id: 5,
      content: "Our trip",
      imageCount: 2,
      createdAt: "2026-01-01T20:10:00.000Z",
      senderId: 2,
      senderFirstName: "Aisha",
    });

    expect(getMessagePreview(conversation, CURRENT_USER_ID)).toBe(
      "Aisha: Our trip",
    );
  });

  test("names a sender who is no longer a member", () => {
    const conversation = buildConversation({
      id: 3,
      content: "Bye all",
      createdAt: "2026-01-01T20:10:00.000Z",
      senderId: 9,
      imageCount: 0,
      senderFirstName: "Jane",
    });

    expect(getMessagePreview(conversation, CURRENT_USER_ID)).toBe(
      "Jane: Bye all",
    );
  });

  test("says there are no messages for an empty conversation", () => {
    expect(getMessagePreview(buildConversation(null), CURRENT_USER_ID)).toBe(
      "No messages yet",
    );
  });
});
