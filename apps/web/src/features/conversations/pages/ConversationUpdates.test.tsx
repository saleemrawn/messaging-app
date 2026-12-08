import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import {
  API_URL,
  holdRequest,
  server,
  unreadCountHandler,
} from "../../../test/server.ts";
import { renderRoute } from "../../../test/render-route.tsx";
import { findToast } from "../../../test/toasts.ts";
import { setViewport } from "../../../test/media-query.ts";
import type { ConversationDetail, ConversationSummary } from "../types.ts";
import {
  buildDirectConversation,
  buildMessage,
  toConversationSummary,
} from "../test-fixtures.ts";
import { UPDATE_CHECK_INTERVAL_MS } from "../update-check-config.ts";

const currentUser = {
  id: 1,
  username: "johndoe01",
  firstName: "John",
  lastName: "Doe",
  email: "john.doe01@email.com",
};

const john = { id: 1, firstName: "John", lastName: "Doe" };
const aisha = {
  id: 2,
  firstName: "Aisha",
  lastName: "Khan",
  email: "aisha.khan@email.com",
  avatarUrl: null,
};
const phillipe = {
  id: 3,
  firstName: "Phillipe",
  lastName: "Doe",
  email: "phillipe.doe@email.com",
  avatarUrl: null,
};

const REFRESH_ERROR = "Couldn't refresh. Please try again.";
// Long enough for a failed request to finish rejecting.
const SETTLE_MS = 50;

function todayAt(hours: number, minutes: number): string {
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
}

// Conversation 1 (with Aisha) is the newest; conversation 2 (with Phillipe) is older.
function buildConversations(): ConversationDetail[] {
  return [
    buildDirectConversation({
      id: 1,
      updatedAt: todayAt(10, 0),
      participant: aisha,
      messages: [
        buildMessage({
          id: 1,
          content: "Hi Aisha",
          createdAt: todayAt(10, 0),
          sender: john,
        }),
      ],
    }),
    buildDirectConversation({
      id: 2,
      updatedAt: todayAt(9, 0),
      participant: phillipe,
      messages: [
        buildMessage({
          id: 2,
          content: "Morning John",
          createdAt: todayAt(9, 0),
          sender: phillipe,
        }),
      ],
    }),
  ];
}

// An in-memory backend whose data the test changes between checks, standing in
// for other people's activity.
function mockApi() {
  let details = buildConversations();
  const unreadCounts = new Map<number, number>();
  const receiptRequests: number[] = [];
  let listRequestCount = 0;
  let nextMessageId = 100;

  const toSummary = (detail: ConversationDetail): ConversationSummary =>
    toConversationSummary(detail, unreadCounts.get(detail.id) ?? 0);
  const notFound = () =>
    HttpResponse.json({ success: false }, { status: 404 });

  server.use(
    http.get(`${API_URL}/auth/me`, () =>
      HttpResponse.json({ success: true, data: currentUser }),
    ),
    http.get(`${API_URL}/conversations`, () => {
      listRequestCount += 1;
      return HttpResponse.json({ success: true, data: details.map(toSummary) });
    }),
    unreadCountHandler(() =>
      [...unreadCounts.values()].reduce((sum, count) => sum + count, 0),
    ),
    http.get(`${API_URL}/contacts`, () =>
      HttpResponse.json({ success: true, data: [] }),
    ),
    http.get(`${API_URL}/conversations/:id`, ({ params }) => {
      const detail = details.find(({ id }) => id === Number(params.id));
      return detail
        ? HttpResponse.json({ success: true, data: detail })
        : notFound();
    }),
    http.post(
      `${API_URL}/conversations/:id/messages/receipts`,
      ({ params }) => {
        const id = Number(params.id);
        receiptRequests.push(id);
        if (!details.some((detail) => detail.id === id)) return notFound();
        unreadCounts.set(id, 0);
        return HttpResponse.json({ success: true, data: [] }, { status: 201 });
      },
    ),
  );

  return {
    receiptRequests,
    listRequestCount: () => listRequestCount,
    // Someone else sends a message, moving the conversation to the top.
    receiveMessage(conversationId: number, content: string) {
      const target = details.find(({ id }) => id === conversationId);
      if (!target) throw new Error(`No conversation ${String(conversationId)}`);
      const sender = target.participants[0] ?? aisha;
      const now = new Date().toISOString();
      const updated = {
        ...target,
        updatedAt: now,
        messages: [
          ...target.messages,
          buildMessage({ id: nextMessageId++, content, createdAt: now, sender }),
        ],
      };
      details = [updated, ...details.filter(({ id }) => id !== conversationId)];
      unreadCounts.set(
        conversationId,
        (unreadCounts.get(conversationId) ?? 0) + 1,
      );
    },
    // The caller loses access, e.g. after being removed from it.
    removeConversation(conversationId: number) {
      details = details.filter(({ id }) => id !== conversationId);
      unreadCounts.delete(conversationId);
    },
  };
}

function getRefreshButton() {
  return screen.getByRole("button", { name: /tap to refresh|refreshing/i });
}

async function findViewerHeading(name: string) {
  return screen.findByRole("heading", { level: 2, name });
}

function getMessageLog() {
  return screen.getByRole("log", { name: /^messages$/i });
}

function getListPanel() {
  return screen.getByRole("tabpanel");
}

function setDocumentHidden(isHidden: boolean) {
  vi.spyOn(document, "hidden", "get").mockReturnValue(isHidden);
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(
    isHidden ? "hidden" : "visible",
  );
}

describe("Tap to refresh", () => {
  test("shows a message that arrived in the open conversation and marks it read", async () => {
    const api = mockApi();
    const user = userEvent.setup();
    renderRoute("/conversations/1");
    await findViewerHeading("Aisha Khan");

    api.receiveMessage(1, "Are you there?");
    await user.click(getRefreshButton());

    expect(
      await within(getMessageLog()).findByText("Are you there?"),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(api.receiptRequests).toEqual([1, 1]);
    });
    expect(within(getListPanel()).queryByText(/unread/i)).not.toBeInTheDocument();
  });

  test("updates the list and the nav unread total for other conversations", async () => {
    const api = mockApi();
    const user = userEvent.setup();
    renderRoute("/conversations/1");
    await findViewerHeading("Aisha Khan");

    api.receiveMessage(2, "Lunch?");
    await user.click(getRefreshButton());

    expect(await within(getListPanel()).findByText("Phillipe: Lunch?")).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: /main/i });
    expect(within(nav).getByText("1 unread message")).toBeInTheDocument();
    // Moved to the top of the list.
    expect(
      within(getListPanel()).getAllByRole("listitem")[0],
    ).toHaveTextContent("Phillipe Doe");
  });

  test("says it is refreshing while the check is in progress", async () => {
    mockApi();
    const user = userEvent.setup();
    renderRoute("/conversations/1");
    await findViewerHeading("Aisha Khan");
    const release = holdRequest("get", "/conversations");

    await user.click(getRefreshButton());

    expect(getRefreshButton()).toHaveAccessibleName("Refreshing…");
    expect(getRefreshButton()).toHaveAttribute("aria-disabled", "true");
    release();
    await waitFor(() => {
      expect(getRefreshButton()).toHaveAccessibleName("Tap to refresh");
    });
  });

  test("does not reload the page when nothing has changed", async () => {
    const api = mockApi();
    const user = userEvent.setup();
    renderRoute("/conversations/1");
    await findViewerHeading("Aisha Khan");
    const requestsBefore = api.listRequestCount();

    await user.click(getRefreshButton());

    await waitFor(() => {
      expect(getRefreshButton()).toHaveAccessibleName("Tap to refresh");
    });
    // Only the check's own request; no reload, so no new read receipt.
    expect(api.listRequestCount()).toBe(requestsBefore + 1);
    expect(api.receiptRequests).toEqual([1]);
  });

  test("shows an error toast and keeps the page when the check fails", async () => {
    mockApi();
    const user = userEvent.setup();
    renderRoute("/conversations/1");
    await findViewerHeading("Aisha Khan");
    server.use(
      http.get(`${API_URL}/conversations`, () =>
        HttpResponse.json({ success: false }, { status: 500 }),
      ),
    );

    await user.click(getRefreshButton());

    expect(await findToast(REFRESH_ERROR)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Aisha Khan" })).toBeInTheDocument();
    expect(getRefreshButton()).toHaveAccessibleName("Tap to refresh");
  });

  test("leaves a conversation the caller can no longer open", async () => {
    const api = mockApi();
    const user = userEvent.setup();
    const { router } = renderRoute("/conversations/1");
    await findViewerHeading("Aisha Khan");

    api.removeConversation(1);
    await user.click(getRefreshButton());

    expect(await findViewerHeading("Phillipe Doe")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/conversations/2");
  });

  test("refreshes the list screen on mobile", async () => {
    setViewport("mobile");
    const api = mockApi();
    const user = userEvent.setup();
    renderRoute("/conversations");
    await screen.findByRole("heading", { level: 1, name: "Messages" });

    api.receiveMessage(2, "Lunch?");
    await user.click(getRefreshButton());

    expect(await within(getListPanel()).findByText("Phillipe: Lunch?")).toBeInTheDocument();
    expect(api.receiptRequests).toEqual([]);
  });
});

describe("automatic update check", () => {
  beforeEach(() => {
    // Only the interval is faked, so MSW, user-event and waitFor keep real time.
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    // jsdom reports a hidden document by default.
    setDocumentHidden(false);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function advanceToNextCheck() {
    act(() => {
      vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS);
    });
  }

  test("picks up a new message after the interval", async () => {
    const api = mockApi();
    renderRoute("/conversations/1");
    await findViewerHeading("Aisha Khan");

    api.receiveMessage(1, "Are you there?");
    advanceToNextCheck();

    expect(
      await within(getMessageLog()).findByText("Are you there?"),
    ).toBeInTheDocument();
  });

  test("keeps checking with a conversation open full screen on mobile", async () => {
    setViewport("mobile");
    const api = mockApi();
    renderRoute("/conversations/1");
    await findViewerHeading("Aisha Khan");

    api.receiveMessage(1, "Are you there?");
    advanceToNextCheck();

    expect(
      await within(getMessageLog()).findByText("Are you there?"),
    ).toBeInTheDocument();
  });

  test("skips checks while the tab is hidden and checks when it is shown", async () => {
    const api = mockApi();
    renderRoute("/conversations/1");
    await findViewerHeading("Aisha Khan");
    const requestsBefore = api.listRequestCount();
    setDocumentHidden(true);

    api.receiveMessage(1, "Are you there?");
    advanceToNextCheck();
    await act(() => Promise.resolve());

    expect(api.listRequestCount()).toBe(requestsBefore);
    expect(api.receiptRequests).toEqual([1]);

    setDocumentHidden(false);
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    expect(
      await within(getMessageLog()).findByText("Are you there?"),
    ).toBeInTheDocument();
  });

  test("fails silently, keeping the page, when a check fails", async () => {
    mockApi();
    renderRoute("/conversations/1");
    await findViewerHeading("Aisha Khan");
    let markChecked: () => void = () => undefined;
    const checked = new Promise<void>((resolve) => {
      markChecked = resolve;
    });
    server.use(
      http.get(`${API_URL}/conversations`, () => {
        markChecked();
        return HttpResponse.error();
      }),
    );

    advanceToNextCheck();

    // waitFor polls with setInterval, which is faked here, so wait for the
    // request directly, then give the failure time to settle.
    await act(async () => {
      await checked;
      await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    });
    expect(screen.queryByText(REFRESH_ERROR)).not.toBeInTheDocument();
    expect(getRefreshButton()).toHaveAccessibleName("Tap to refresh");
    expect(screen.getByRole("heading", { level: 2, name: "Aisha Khan" })).toBeInTheDocument();
  });
});
