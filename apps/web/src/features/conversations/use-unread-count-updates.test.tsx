import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { act, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { API_URL, server } from "../../test/server.ts";
import { renderRoute } from "../../test/render-route.tsx";
import { UPDATE_CHECK_INTERVAL_MS } from "./update-check-config.ts";

const currentUser = {
  id: 1,
  username: "johndoe01",
  firstName: "John",
  lastName: "Doe",
  email: "john.doe01@email.com",
};

// Long enough for a request to finish and its result to be handled.
const SETTLE_MS = 50;

// The caller's unread total, which the test raises as messages "arrive".
function mockApi() {
  let unreadCount = 0;
  const requests = { me: 0, unreadCount: 0 };
  server.use(
    http.get(`${API_URL}/auth/me`, () => {
      requests.me += 1;
      return HttpResponse.json({ success: true, data: currentUser });
    }),
    http.get(`${API_URL}/conversations/unread-count`, () => {
      requests.unreadCount += 1;
      return HttpResponse.json({ success: true, data: { unreadCount } });
    }),
    http.get(`${API_URL}/contacts`, () =>
      HttpResponse.json({ success: true, data: [] }),
    ),
  );
  return {
    requests,
    setUnreadCount(count: number) {
      unreadCount = count;
    },
  };
}

function getMessagesNavLink() {
  const nav = screen.getByRole("navigation", { name: /main/i });
  return within(nav).getByRole("link", { name: /^messages/i });
}

// waitFor polls with setInterval, which is faked here, so wait in real time.
async function settle() {
  await act(() => new Promise((resolve) => setTimeout(resolve, SETTLE_MS)));
}

// The heading can appear just before the router is idle, and a check that runs
// while it is still busy is skipped, so let it settle first.
async function renderContactsPage() {
  renderRoute("/contacts");
  await screen.findByRole("heading", { level: 1, name: "Contacts" });
  await settle();
}

function advanceToNextCheck() {
  act(() => {
    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS);
  });
}

describe("nav unread total updates", () => {
  beforeEach(() => {
    // Only the interval is faked, so MSW and RTL keep real time.
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    // jsdom reports a hidden document by default.
    vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test("shows new unread messages on another page after the interval", async () => {
    const api = mockApi();
    await renderContactsPage();
    expect(
      within(getMessagesNavLink()).queryByText(/unread/i),
    ).not.toBeInTheDocument();

    api.setUnreadCount(3);
    advanceToNextCheck();

    expect(
      await within(getMessagesNavLink()).findByText("3 unread messages"),
    ).toBeInTheDocument();
  });

  test("doesn't reload the page when the count is unchanged", async () => {
    const api = mockApi();
    await renderContactsPage();
    const meRequestsBefore = api.requests.me;

    advanceToNextCheck();
    await settle();

    expect(api.requests.unreadCount).toBe(2);
    expect(api.requests.me).toBe(meRequestsBefore);
  });

  test("keeps the page and the shown count when a check fails", async () => {
    mockApi();
    await renderContactsPage();
    server.use(
      http.get(`${API_URL}/conversations/unread-count`, () =>
        HttpResponse.json({ success: false }, { status: 500 }),
      ),
    );

    advanceToNextCheck();
    await settle();

    expect(
      screen.getByRole("heading", { level: 1, name: "Contacts" }),
    ).toBeInTheDocument();
  });

  test("leaves the messages page to its own check", async () => {
    const api = mockApi();
    server.use(
      http.get(`${API_URL}/conversations`, () =>
        HttpResponse.json({ success: true, data: [] }),
      ),
    );
    renderRoute("/conversations");
    await screen.findByRole("heading", { level: 1, name: "Messages" });
    const unreadRequestsBefore = api.requests.unreadCount;

    advanceToNextCheck();
    await settle();

    expect(api.requests.unreadCount).toBe(unreadRequestsBefore);
  });
});
