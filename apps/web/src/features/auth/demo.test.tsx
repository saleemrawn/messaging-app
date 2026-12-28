import { afterEach, describe, expect, test, vi } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { API_URL, holdRequest, server } from "../../test/server.ts";
import { renderRoute } from "../../test/render-route.tsx";
import {
  buildDirectConversation,
  toConversationSummary,
} from "../conversations/test-fixtures.ts";

const demoUser = {
  id: 8,
  username: "demo",
  firstName: "Demo",
  lastName: "Visitor",
  email: "demo@messgr.example",
  avatarUrl: null,
  isDemo: true,
};

const conversation = buildDirectConversation({
  id: 1,
  updatedAt: "2026-06-12T10:00:00.000Z",
  participant: {
    id: 1,
    firstName: "Maya",
    lastName: "Bennett",
    email: "maya@messgr.example",
    avatarUrl: null,
  },
  messages: [],
});

// Logged out until the demo login succeeds.
function mockApi({ isLoggedIn = false } = {}) {
  let hasSession = isLoggedIn;
  server.use(
    http.get(`${API_URL}/auth/me`, () =>
      hasSession
        ? HttpResponse.json({ success: true, data: demoUser })
        : HttpResponse.json({ success: false }, { status: 401 }),
    ),
    http.post(`${API_URL}/auth/demo`, () => {
      hasSession = true;
      return HttpResponse.json({ success: true });
    }),
    http.get(`${API_URL}/contacts`, () =>
      HttpResponse.json({ success: true, data: [] }),
    ),
    http.get(`${API_URL}/conversations`, () =>
      HttpResponse.json({
        success: true,
        data: [toConversationSummary(conversation, 0)],
      }),
    ),
    http.get(`${API_URL}/conversations/1`, () =>
      HttpResponse.json({ success: true, data: conversation }),
    ),
    http.post(`${API_URL}/conversations/1/messages/receipts`, () =>
      HttpResponse.json({ success: true, data: [] }, { status: 201 }),
    ),
  );
}

describe("Try the demo", () => {
  test("opens the app without signing up", async () => {
    mockApi();
    const user = userEvent.setup();
    const { router } = renderRoute("/login");

    await user.click(await screen.findByRole("button", { name: "Try the demo" }));

    expect(
      await screen.findByRole("heading", { level: 2, name: "Maya Bennett" }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/conversations/1");
  });

  test("shows the API's message when the demo isn't available", async () => {
    mockApi();
    server.use(
      http.post(`${API_URL}/auth/demo`, () =>
        HttpResponse.json(
          { success: false, message: "The demo isn't available right now" },
          { status: 404 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderRoute("/login");

    await user.click(await screen.findByRole("button", { name: "Try the demo" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The demo isn't available right now",
    );
    expect(screen.getByRole("button", { name: "Try the demo" })).toBeEnabled();
  });
});

describe("a slow demo", () => {
  const SLOW_DELAY_MS = 4_000;
  const SLOW_MESSAGE = /getting the demo ready/i;

  afterEach(() => {
    vi.useRealTimers();
  });

  test("explains the wait, until the demo opens", async () => {
    mockApi();
    const release = holdRequest("post", "/auth/demo");
    renderRoute("/login");
    const button = await screen.findByRole("button", { name: "Try the demo" });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    fireEvent.click(button);
    act(() => {
      vi.advanceTimersByTime(SLOW_DELAY_MS - 1);
    });
    expect(screen.queryByText(SLOW_MESSAGE)).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1);
    });

    expect(screen.getByText(SLOW_MESSAGE)).toHaveRole("status");
    expect(button).toHaveTextContent("Opening the demo…");

    vi.useRealTimers();
    release();
    expect(
      await screen.findByRole("heading", { level: 2, name: "Maya Bennett" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(SLOW_MESSAGE)).not.toBeInTheDocument();
  });

  test("drops the message when opening the demo fails", async () => {
    mockApi();
    server.use(
      http.post(`${API_URL}/auth/demo`, () =>
        HttpResponse.json(
          { success: false, message: "The demo isn't available right now" },
          { status: 404 },
        ),
      ),
    );
    const release = holdRequest("post", "/auth/demo");
    renderRoute("/login");
    const button = await screen.findByRole("button", { name: "Try the demo" });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.click(button);
    act(() => {
      vi.advanceTimersByTime(SLOW_DELAY_MS);
    });
    expect(screen.getByText(SLOW_MESSAGE)).toBeInTheDocument();

    vi.useRealTimers();
    release();

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText(SLOW_MESSAGE)).not.toBeInTheDocument();
    });
  });
});

describe("the demo account", () => {
  test("can't attach images, and is told messages are shared", async () => {
    mockApi({ isLoggedIn: true });
    renderRoute("/conversations/1");
    const viewer = await screen.findByRole("region", { name: "Maya Bennett" });

    expect(
      within(viewer).getByRole("textbox", { name: "Message" }),
    ).toHaveAccessibleDescription(/other visitors can read what you send/);
    expect(
      within(viewer).queryByLabelText("Attach images"),
    ).not.toBeInTheDocument();
  });

  test("ignores images dropped on a conversation", async () => {
    const createObjectURL = vi.fn(() => "blob:preview");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL }));
    mockApi({ isLoggedIn: true });
    renderRoute("/conversations/1");
    const viewer = await screen.findByRole("region", { name: "Maya Bennett" });

    fireEvent.drop(viewer, {
      dataTransfer: {
        types: ["Files"],
        files: [new File(["x"], "a.png", { type: "image/png" })],
      },
    });

    expect(createObjectURL).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  test("can't edit its profile", async () => {
    mockApi({ isLoggedIn: true });
    renderRoute("/profile");

    const profile = await screen.findByRole("region", { name: "Profile" });

    expect(within(profile).getByText(/shares this demo account/)).toBeInTheDocument();
    expect(
      within(profile).queryByRole("button", { name: "Edit profile" }),
    ).not.toBeInTheDocument();
  });
});
