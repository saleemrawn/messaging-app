import { describe, expect, test } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { API_URL, server, unreadCountHandler } from "../../../test/server.ts";
import { renderRoute } from "../../../test/render-route.tsx";
import type { ConversationDetail, Recipient } from "../types.ts";
import {
  buildDirectConversation,
  buildGroupConversation,
  buildMessage,
  toConversationSummary,
} from "../test-fixtures.ts";

const currentUser = {
  id: 1,
  username: "johndoe01",
  firstName: "John",
  lastName: "Doe",
  email: "john.doe01@email.com",
};

const aisha: Recipient = {
  id: 2,
  firstName: "Aisha",
  lastName: "Khan",
  email: "aisha.khan@email.com",
  avatarUrl: null,
};

const jane: Recipient = {
  id: 4,
  firstName: "Jane",
  lastName: "Smith",
  email: "jane.smith@email.com",
  avatarUrl: null,
};

// Lets the dialog's debounce elapse before asserting that nothing was sent.
const PAST_DEBOUNCE_MS = 500;

interface MockApiOptions {
  createStatus?: number;
  createGroupStatus?: number;
  contacts?: Recipient[];
  contactsStatus?: number;
}

function makeContacts(count: number): Recipient[] {
  return Array.from({ length: count }, (_, index) => ({
    id: 10 + index,
    firstName: "Contact",
    lastName: String(index + 1),
    email: `contact${String(index + 1)}@email.com`,
    avatarUrl: null,
  }));
}

// An in-memory backend with one conversation (with Aisha). Lookup knows Aisha
// and Jane; creating a conversation or a group prepends an empty one, like the
// real API. The saved contacts list is empty unless given.
function mockApi({
  createStatus = 201,
  createGroupStatus = 201,
  contacts = [],
  contactsStatus = 200,
}: MockApiOptions = {}) {
  let details: ConversationDetail[] = [
    buildDirectConversation({
      id: 1,
      updatedAt: "2026-01-01T09:00:00.000Z",
      participant: aisha,
      messages: [
        buildMessage({
          id: 1,
          content: "Hi John",
          createdAt: "2026-01-01T09:00:00.000Z",
          sender: aisha,
        }),
      ],
    }),
  ];
  const lookupEmails: string[] = [];
  const createBodies: unknown[] = [];
  const createGroupBodies: unknown[] = [];
  const toSummary = (detail: ConversationDetail) =>
    toConversationSummary(detail);

  server.use(
    http.get(`${API_URL}/auth/me`, () =>
      HttpResponse.json({ success: true, data: currentUser }),
    ),
    http.get(`${API_URL}/conversations`, () =>
      HttpResponse.json({ success: true, data: details.map(toSummary) }),
    ),
    unreadCountHandler(),
    http.get(`${API_URL}/conversations/:id`, ({ params }) => {
      const detail = details.find(({ id }) => id === Number(params.id));
      return detail
        ? HttpResponse.json({ success: true, data: detail })
        : HttpResponse.json({ success: false }, { status: 404 });
    }),
    http.post(`${API_URL}/conversations/:id/messages/receipts`, () =>
      HttpResponse.json({ success: true, data: [] }, { status: 201 }),
    ),
    http.get(`${API_URL}/contacts`, () =>
      contactsStatus === 200
        ? HttpResponse.json({ success: true, data: contacts })
        : HttpResponse.json(
            { success: false, message: "Something broke" },
            { status: contactsStatus },
          ),
    ),
    http.get(`${API_URL}/users/lookup`, ({ request }) => {
      const email = new URL(request.url).searchParams.get("email") ?? "";
      lookupEmails.push(email);
      const found = [aisha, jane].find(
        (recipient) => recipient.email === email.toLowerCase(),
      );
      return found
        ? HttpResponse.json({ success: true, data: found })
        : HttpResponse.json(
            { success: false, message: "User not found" },
            { status: 404 },
          );
    }),
    http.post(`${API_URL}/conversations/groups`, async ({ request }) => {
      const body = (await request.json()) as {
        memberIds: number[];
        name?: string;
      };
      createGroupBodies.push(body);
      if (createGroupStatus !== 201) {
        return HttpResponse.json(
          {
            success: false,
            message: "You can only add your contacts to a group",
          },
          { status: createGroupStatus },
        );
      }
      const created = buildGroupConversation({
        id: 4,
        updatedAt: new Date().toISOString(),
        name: body.name ?? null,
        participants: [aisha, jane].filter(({ id }) =>
          body.memberIds.includes(id),
        ),
      });
      details = [created, ...details];
      return HttpResponse.json(
        { success: true, data: { id: created.id } },
        { status: 201 },
      );
    }),
    http.post(`${API_URL}/conversations`, async ({ request }) => {
      const body = (await request.json()) as { recipientId: number };
      createBodies.push(body);
      if (createStatus !== 201) {
        return HttpResponse.json(
          { success: false, message: "Something broke" },
          { status: createStatus },
        );
      }
      const created = buildDirectConversation({
        id: 3,
        updatedAt: new Date().toISOString(),
        participant: jane,
      });
      details = [created, ...details];
      return HttpResponse.json(
        { success: true, data: { id: created.id } },
        { status: 201 },
      );
    }),
  );

  return { lookupEmails, createBodies, createGroupBodies };
}

async function openDialog() {
  const user = userEvent.setup();
  const rendered = renderRoute("/conversations/1");
  await screen.findByRole("heading", { level: 2, name: "Aisha Khan" });

  await user.click(screen.getByRole("button", { name: "New conversation" }));
  const dialog = screen.getByRole("dialog", { name: "New conversation" });
  return { user, dialog, ...rendered };
}

function getEmailInput(dialog: HTMLElement) {
  return within(dialog).getByLabelText("To");
}

function getSubmitButton(dialog: HTMLElement, name: string | RegExp) {
  return within(dialog).getByRole("button", { name });
}

function getChipNames(dialog: HTMLElement): string[] {
  const chips = within(dialog).queryByRole("list", { name: "Selected people" });
  return chips
    ? within(chips)
        .getAllByRole("listitem")
        .map((chip) => chip.textContent)
    : [];
}

async function findContactsSection(dialog: HTMLElement) {
  return within(dialog).findByRole("region", { name: "Contacts" });
}

interface ScrollMetrics {
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
}

// jsdom has no layout, so scroll metrics are set by hand.
function scrollTo(
  element: HTMLElement,
  { scrollTop, clientHeight, scrollHeight }: ScrollMetrics,
) {
  Object.defineProperty(element, "clientHeight", {
    configurable: true,
    value: clientHeight,
  });
  Object.defineProperty(element, "scrollHeight", {
    configurable: true,
    value: scrollHeight,
  });
  element.scrollTop = scrollTop;
  fireEvent.scroll(element);
}

describe("new conversation dialog", () => {
  test("opens from the add button with the email field focused", async () => {
    mockApi();

    const { dialog } = await openDialog();

    expect(getEmailInput(dialog)).toHaveFocus();
    expect(
      within(dialog).getByText("Enter their full email address"),
    ).toBeInTheDocument();
  });

  test("closes from the close button and returns focus to the add button", async () => {
    mockApi();
    const { user, dialog } = await openDialog();

    await user.click(within(dialog).getByRole("button", { name: "Close" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "New conversation" }),
    ).toHaveFocus();
  });

  test("closes on Escape", async () => {
    mockApi();
    const { user } = await openDialog();

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("doesn't look up an incomplete email address", async () => {
    const { lookupEmails } = mockApi();
    const { user, dialog } = await openDialog();

    await user.type(getEmailInput(dialog), "jane.smith@email");
    await new Promise((resolve) => setTimeout(resolve, PAST_DEBOUNCE_MS));

    expect(lookupEmails).toEqual([]);
    expect(
      within(dialog).getByText("Enter their full email address"),
    ).toBeInTheDocument();
  });

  test("says when no user has the email address", async () => {
    mockApi();
    const { user, dialog } = await openDialog();

    await user.type(getEmailInput(dialog), "nobody@email.com");

    expect(
      await within(dialog).findByText("No user found with that email address"),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("list", { name: "Search results" }),
    ).not.toBeInTheDocument();
  });

  test("says when the email is the user's own, without looking it up", async () => {
    const { lookupEmails } = mockApi();
    const { user, dialog } = await openDialog();

    await user.type(getEmailInput(dialog), "John.Doe01@email.com");
    await new Promise((resolve) => setTimeout(resolve, PAST_DEBOUNCE_MS));

    expect(
      within(dialog).getByText("That's your own email address"),
    ).toBeInTheDocument();
    expect(lookupEmails).toEqual([]);
  });

  test("looks up only the finished address once typing pauses", async () => {
    const { lookupEmails } = mockApi();
    const { user, dialog } = await openDialog();

    await user.type(getEmailInput(dialog), "jane.smith@email.com");
    await within(dialog).findByRole("button", { name: /jane smith/i });

    expect(lookupEmails).toEqual(["jane.smith@email.com"]);
  });

  test("starts a conversation with the selected recipient and opens it", async () => {
    const { createBodies } = mockApi();
    const { user, dialog, router } = await openDialog();

    await user.type(getEmailInput(dialog), "jane.smith@email.com");
    const option = await within(dialog).findByRole("button", {
      name: /jane smith.*jane\.smith@email\.com/i,
    });
    await user.click(option);
    expect(option).toHaveAttribute("aria-pressed", "true");
    await user.click(getSubmitButton(dialog, "Start conversation"));

    expect(
      await screen.findByRole("heading", { level: 2, name: "Jane Smith" }),
    ).toBeInTheDocument();
    expect(createBodies).toEqual([{ recipientId: 4 }]);
    expect(router.state.location.pathname).toBe("/conversations/3");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    const panel = screen.getByRole("tabpanel");
    const rows = within(panel).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Jane Smith");
    expect(rows[0]).toHaveTextContent("No messages yet");
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveFocus();
  });

  test("adds a found recipient with Enter and clears the field for the next", async () => {
    const { createBodies } = mockApi();
    const { user, dialog, router } = await openDialog();

    await user.type(getEmailInput(dialog), "jane.smith@email.com");
    await within(dialog).findByRole("button", { name: /jane smith/i });
    await user.keyboard("{Enter}");

    expect(getEmailInput(dialog)).toHaveValue("");
    expect(getChipNames(dialog)).toEqual(["Jane Smith"]);
    await user.click(getSubmitButton(dialog, "Start conversation"));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/conversations/3");
    });
    expect(createBodies).toEqual([{ recipientId: 4 }]);
  });

  test("opens the existing conversation instead of starting another", async () => {
    const { createBodies } = mockApi();
    const { user, dialog, router } = await openDialog();
    const { key: keyBefore } = router.state.location;

    await user.type(getEmailInput(dialog), "Aisha.Khan@email.com");
    await user.click(
      await within(dialog).findByRole("button", { name: /aisha khan/i }),
    );
    await user.click(getSubmitButton(dialog, "Message"));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(router.state.location.pathname).toBe("/conversations/1");
    expect(router.state.location.key).not.toBe(keyBefore);
    expect(createBodies).toEqual([]);
  });

  test("shows an error and stays open when the conversation can't be created", async () => {
    mockApi({ createStatus: 500 });
    const { user, dialog, router } = await openDialog();

    await user.type(getEmailInput(dialog), "jane.smith@email.com");
    await user.click(
      await within(dialog).findByRole("button", { name: /jane smith/i }),
    );
    await user.click(getSubmitButton(dialog, "Start conversation"));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Something broke",
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/conversations/1");
  });
});

describe("new conversation dialog contacts", () => {
  test("lists the saved contacts under the email field", async () => {
    mockApi({ contacts: [aisha, jane] });
    const { dialog } = await openDialog();

    const section = await findContactsSection(dialog);
    const options = await within(section).findAllByRole("button");

    expect(options).toHaveLength(2);
    expect(options[0]).toHaveAccessibleName(
      /aisha khan.*aisha\.khan@email\.com/i,
    );
    expect(options[1]).toHaveAccessibleName(
      /jane smith.*jane\.smith@email\.com/i,
    );
    for (const option of options) {
      expect(option).toHaveAttribute("aria-pressed", "false");
    }
    expect(
      getEmailInput(dialog).compareDocumentPosition(section) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  test("opens the existing conversation with a contact", async () => {
    const { createBodies } = mockApi({ contacts: [aisha, jane] });
    const { user, dialog, router } = await openDialog();
    const { key: keyBefore } = router.state.location;

    const section = await findContactsSection(dialog);
    await user.click(
      await within(section).findByRole("button", { name: /aisha khan/i }),
    );
    await user.click(getSubmitButton(dialog, "Message"));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(router.state.location.pathname).toBe("/conversations/1");
    expect(router.state.location.key).not.toBe(keyBefore);
    expect(createBodies).toEqual([]);
  });

  test("starts a conversation with a contact who has none", async () => {
    const { createBodies } = mockApi({ contacts: [aisha, jane] });
    const { user, dialog, router } = await openDialog();

    const section = await findContactsSection(dialog);
    await user.click(
      await within(section).findByRole("button", { name: /jane smith/i }),
    );
    await user.click(getSubmitButton(dialog, "Start conversation"));

    expect(
      await screen.findByRole("heading", { level: 2, name: "Jane Smith" }),
    ).toBeInTheDocument();
    expect(createBodies).toEqual([{ recipientId: 4 }]);
    expect(router.state.location.pathname).toBe("/conversations/3");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("narrows the list to a searched contact instead of listing them twice", async () => {
    const { createBodies } = mockApi({ contacts: [aisha, jane] });
    const { user, dialog, router } = await openDialog();
    const section = await findContactsSection(dialog);
    await within(section).findByRole("button", { name: /aisha khan/i });

    await user.type(getEmailInput(dialog), "jane.smith@email.com");

    await waitFor(() => {
      expect(within(section).getAllByRole("button")).toHaveLength(1);
    });
    expect(within(section).getByRole("button")).toHaveAccessibleName(
      /jane smith/i,
    );
    expect(
      within(dialog).queryByRole("list", { name: "Search results" }),
    ).not.toBeInTheDocument();

    await user.keyboard("{Enter}");
    await user.click(getSubmitButton(dialog, "Start conversation"));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/conversations/3");
    });
    expect(createBodies).toEqual([{ recipientId: 4 }]);
  });

  test("keeps a searched user who isn't a contact as a separate result", async () => {
    mockApi({ contacts: [aisha] });
    const { user, dialog } = await openDialog();
    const section = await findContactsSection(dialog);
    await within(section).findByRole("button", { name: /aisha khan/i });

    await user.type(getEmailInput(dialog), "jane.smith@email.com");

    const results = await within(dialog).findByRole("list", {
      name: "Search results",
    });
    expect(
      within(results).getByRole("button", { name: /jane smith/i }),
    ).toBeInTheDocument();
    const contactButtons = within(section).getAllByRole("button");
    expect(contactButtons).toHaveLength(1);
    expect(contactButtons[0]).toHaveAccessibleName(/aisha khan/i);
  });

  test("restores the full list when the search is cleared", async () => {
    mockApi({ contacts: [aisha, jane] });
    const { user, dialog } = await openDialog();
    const section = await findContactsSection(dialog);
    await within(section).findByRole("button", { name: /aisha khan/i });
    await user.type(getEmailInput(dialog), "jane.smith@email.com");
    await waitFor(() => {
      expect(within(section).getAllByRole("button")).toHaveLength(1);
    });

    await user.clear(getEmailInput(dialog));

    expect(within(section).getAllByRole("button")).toHaveLength(2);
  });

  test("says when there are no saved contacts", async () => {
    mockApi({ contacts: [] });
    const { dialog } = await openDialog();

    const section = await findContactsSection(dialog);

    expect(
      await within(section).findByText("No saved contacts yet"),
    ).toBeInTheDocument();
  });

  test("says when the contacts can't be loaded and still searches by email", async () => {
    mockApi({ contactsStatus: 500 });
    const { user, dialog } = await openDialog();

    const section = await findContactsSection(dialog);
    expect(
      await within(section).findByText("Couldn't load your contacts"),
    ).toBeInTheDocument();

    await user.type(getEmailInput(dialog), "jane.smith@email.com");
    expect(
      await within(dialog).findByRole("button", { name: /jane smith/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  test("doesn't fade the list when every contact fits", async () => {
    mockApi({ contacts: makeContacts(5) });
    const { dialog } = await openDialog();

    const section = await findContactsSection(dialog);
    await within(section).findAllByRole("button");

    expect(
      within(section).queryByTestId("contacts-scroll-fade"),
    ).not.toBeInTheDocument();
  });

  test("fades the bottom of a longer list until it is scrolled to the end", async () => {
    mockApi({ contacts: makeContacts(6) });
    const { dialog } = await openDialog();

    const section = await findContactsSection(dialog);
    const list = await within(section).findByRole("list", {
      name: "Contacts",
    });
    expect(within(list).getAllByRole("listitem")).toHaveLength(6);
    expect(
      within(section).getByTestId("contacts-scroll-fade"),
    ).toBeInTheDocument();

    scrollTo(list, { scrollTop: 40, clientHeight: 320, scrollHeight: 384 });
    expect(
      within(section).getByTestId("contacts-scroll-fade"),
    ).toBeInTheDocument();

    scrollTo(list, { scrollTop: 64, clientHeight: 320, scrollHeight: 384 });
    expect(
      within(section).queryByTestId("contacts-scroll-fade"),
    ).not.toBeInTheDocument();
  });
});

describe("new conversation dialog groups", () => {
  test("can't start anything until someone is selected", async () => {
    mockApi({ contacts: [aisha, jane] });
    const { dialog } = await openDialog();
    await findContactsSection(dialog);

    expect(getSubmitButton(dialog, "Start conversation")).toBeDisabled();
    expect(
      within(dialog).queryByLabelText(/group name/i),
    ).not.toBeInTheDocument();
  });

  test("selecting a second person reveals the group options and creates the group", async () => {
    const { createBodies, createGroupBodies } = mockApi({
      contacts: [aisha, jane],
    });
    const { user, dialog, router } = await openDialog();
    const section = await findContactsSection(dialog);

    await user.click(
      await within(section).findByRole("button", { name: /aisha khan/i }),
    );
    expect(getSubmitButton(dialog, "Message")).toBeEnabled();

    await user.click(
      within(section).getByRole("button", { name: /jane smith/i }),
    );

    expect(
      screen.getByRole("dialog", { name: "New group" }),
    ).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(/group name/i), "Book club");
    await user.click(getSubmitButton(dialog, "Create group"));

    expect(
      await screen.findByRole("heading", { level: 2, name: "Book club" }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/conversations/4");
    expect(createGroupBodies).toEqual([
      { memberIds: [2, 4], name: "Book club" },
    ]);
    expect(createBodies).toEqual([]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("leaves out a blank group name", async () => {
    const { createGroupBodies } = mockApi({ contacts: [aisha, jane] });
    const { user, dialog } = await openDialog();
    const section = await findContactsSection(dialog);
    await user.click(
      await within(section).findByRole("button", { name: /aisha khan/i }),
    );
    await user.click(
      within(section).getByRole("button", { name: /jane smith/i }),
    );

    await user.type(within(dialog).getByLabelText(/group name/i), "   ");
    await user.click(getSubmitButton(dialog, "Create group"));

    await waitFor(() => {
      expect(createGroupBodies).toEqual([{ memberIds: [2, 4] }]);
    });
  });

  test("deselecting back to one person hides the group options", async () => {
    mockApi({ contacts: [aisha, jane] });
    const { user, dialog } = await openDialog();
    const section = await findContactsSection(dialog);
    const aishaOption = await within(section).findByRole("button", {
      name: /aisha khan/i,
    });
    await user.click(aishaOption);
    await user.click(
      within(section).getByRole("button", { name: /jane smith/i }),
    );
    expect(within(dialog).getByLabelText(/group name/i)).toBeInTheDocument();

    await user.click(aishaOption);

    expect(aishaOption).toHaveAttribute("aria-pressed", "false");
    expect(
      within(dialog).queryByLabelText(/group name/i),
    ).not.toBeInTheDocument();
    expect(getSubmitButton(dialog, "Start conversation")).toBeEnabled();
    expect(
      screen.getByRole("dialog", { name: "New conversation" }),
    ).toBeInTheDocument();
  });

  test("keeps selections while searching and removes them with their chips", async () => {
    mockApi({ contacts: [aisha, jane] });
    const { user, dialog } = await openDialog();
    const section = await findContactsSection(dialog);
    await user.click(
      await within(section).findByRole("button", { name: /aisha khan/i }),
    );

    await user.type(getEmailInput(dialog), "jane.smith@email.com");
    await waitFor(() => {
      expect(within(section).getAllByRole("button")).toHaveLength(1);
    });
    await user.click(
      within(section).getByRole("button", { name: /jane smith/i }),
    );
    expect(getChipNames(dialog)).toEqual(["Aisha Khan", "Jane Smith"]);

    await user.click(
      within(dialog).getByRole("button", { name: "Remove Aisha Khan" }),
    );

    expect(getChipNames(dialog)).toEqual(["Jane Smith"]);
  });

  test("won't create a group with someone who isn't a contact", async () => {
    const { createGroupBodies } = mockApi({ contacts: [aisha] });
    const { user, dialog } = await openDialog();
    const section = await findContactsSection(dialog);
    await user.click(
      await within(section).findByRole("button", { name: /aisha khan/i }),
    );

    await user.type(getEmailInput(dialog), "jane.smith@email.com");
    const results = await within(dialog).findByRole("list", {
      name: "Search results",
    });
    await user.click(
      within(results).getByRole("button", { name: /jane smith/i }),
    );

    const createButton = getSubmitButton(dialog, "Create group");
    expect(createButton).toBeDisabled();
    expect(createButton).toHaveAccessibleDescription(
      "Groups can only include your contacts. Add Jane Smith as a contact first.",
    );
    expect(createGroupBodies).toEqual([]);
  });

  test("shows an error and stays open when the group can't be created", async () => {
    mockApi({ contacts: [aisha, jane], createGroupStatus: 400 });
    const { user, dialog, router } = await openDialog();
    const section = await findContactsSection(dialog);
    await user.click(
      await within(section).findByRole("button", { name: /aisha khan/i }),
    );
    await user.click(
      within(section).getByRole("button", { name: /jane smith/i }),
    );

    await user.click(getSubmitButton(dialog, "Create group"));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "You can only add your contacts to a group",
    );
    expect(router.state.location.pathname).toBe("/conversations/1");
  });
});
