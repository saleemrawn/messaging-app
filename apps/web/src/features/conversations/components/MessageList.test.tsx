import { describe, expect, test } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import MessageList from "./MessageList.tsx";
import { buildDirectConversation, buildMessage } from "../test-fixtures.ts";
import type { ConversationDetail } from "../types.ts";

const john = { id: 1, firstName: "John", lastName: "Doe" };
const aisha = {
  id: 2,
  firstName: "Aisha",
  lastName: "Khan",
  email: "aisha.khan@email.com",
  avatarUrl: null,
};

const CONTENT_HEIGHT = 2000;
const VIEWPORT_HEIGHT = 500;

function buildConversation(messageCount: number): ConversationDetail {
  return buildDirectConversation({
    id: 1,
    updatedAt: "2026-12-08T09:00:00.000Z",
    participant: aisha,
    messages: Array.from({ length: messageCount }, (_, index) =>
      buildMessage({
        id: index + 1,
        content: `Message ${String(index + 1)}`,
        createdAt: "2026-12-08T09:00:00.000Z",
        sender: index % 2 === 0 ? aisha : john,
      }),
    ),
  });
}

function withMessage(
  conversation: ConversationDetail,
  sender: typeof john | typeof aisha,
): ConversationDetail {
  const id = conversation.messages.length + 1;
  return {
    ...conversation,
    messages: [
      ...conversation.messages,
      buildMessage({
        id,
        content: `Message ${String(id)}`,
        createdAt: "2026-12-08T09:05:00.000Z",
        sender,
      }),
    ],
  };
}

// jsdom has no layout: give the log fixed dimensions and a scrollTop that
// keeps what is set, clamped like a browser's.
function stubScrollMetrics(element: HTMLElement) {
  let scrollTop = 0;
  Object.defineProperty(element, "scrollHeight", { value: CONTENT_HEIGHT });
  Object.defineProperty(element, "clientHeight", { value: VIEWPORT_HEIGHT });
  Object.defineProperty(element, "scrollTop", {
    get: () => scrollTop,
    set: (value: number) => {
      scrollTop = Math.min(value, CONTENT_HEIGHT - VIEWPORT_HEIGHT);
    },
  });
}

function renderList(conversation: ConversationDetail) {
  const result = render(
    <MessageList conversation={conversation} currentUserId={john.id} />,
  );
  const log = screen.getByRole("log", { name: /^messages$/i });
  stubScrollMetrics(log);
  const rerenderWith = (next: ConversationDetail) => {
    result.rerender(
      <MessageList conversation={next} currentUserId={john.id} />,
    );
  };
  return { log, rerenderWith };
}

function scrollTo(log: HTMLElement, top: number) {
  log.scrollTop = top;
  fireEvent.scroll(log);
}

const BOTTOM = CONTENT_HEIGHT - VIEWPORT_HEIGHT;

describe("MessageList scrolling", () => {
  test("follows a new message when the user is near the bottom", () => {
    const conversation = buildConversation(3);
    const { log, rerenderWith } = renderList(conversation);
    scrollTo(log, BOTTOM - 20);

    rerenderWith(withMessage(conversation, aisha));

    expect(log.scrollTop).toBe(BOTTOM);
  });

  test("keeps the position when the user has scrolled up to read history", () => {
    const conversation = buildConversation(3);
    const { log, rerenderWith } = renderList(conversation);
    scrollTo(log, 100);

    rerenderWith(withMessage(conversation, aisha));

    expect(log.scrollTop).toBe(100);
  });

  test("always shows the user's own new message", () => {
    const conversation = buildConversation(3);
    const { log, rerenderWith } = renderList(conversation);
    scrollTo(log, 100);

    rerenderWith(withMessage(conversation, john));

    expect(log.scrollTop).toBe(BOTTOM);
  });
});
