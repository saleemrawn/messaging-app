import { describe, expect, test } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { API_URL, server, unreadCountHandler } from "../../../test/server.ts";
import { renderRoute } from "../../../test/render-route.tsx";
import { findToast } from "../../../test/toasts.ts";
import type { Contact } from "../../contacts/types.ts";
import type { ConversationDetail } from "../types.ts";
import {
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
  avatarUrl: null,
};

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
const jane = {
  id: 4,
  firstName: "Jane",
  lastName: "Smith",
  email: "jane.smith@email.com",
  avatarUrl: null,
};
// Left the group, but their message stays.
const omar = { id: 5, firstName: "Omar", lastName: "Ali" };

const GROUP_PATH = "/conversations/7";

function todayAt(hours: number, minutes: number): string {
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
}

function buildGroup(): ConversationDetail {
  return buildGroupConversation({
    id: 7,
    name: "Weekend plans",
    updatedAt: todayAt(10, 30),
    participants: [aisha, phillipe],
    messages: [
      buildMessage({
        id: 1,
        content: "I can't make it, sorry",
        createdAt: todayAt(9, 0),
        sender: omar,
      }),
      buildMessage({
        id: 2,
        content: "Hiking on Saturday?",
        createdAt: todayAt(10, 0),
        sender: currentUser,
        readBy: [2, 3],
      }),
      buildMessage({
        id: 3,
        content: "I'm in",
        createdAt: todayAt(10, 10),
        sender: aisha,
      }),
      buildMessage({
        id: 4,
        content: "Meet at 9?",
        createdAt: todayAt(10, 20),
        sender: currentUser,
        readBy: [2, 5],
      }),
      buildMessage({
        id: 5,
        content: "Bring snacks",
        createdAt: todayAt(10, 30),
        sender: currentUser,
      }),
    ],
  });
}

interface MockApiOptions {
  contacts?: Contact[];
  renameStatus?: number;
  addMembersStatus?: number;
  leaveStatus?: number;
  addContactStatus?: number;
}

const failure = (status: number, message: string) =>
  HttpResponse.json({ success: false, message }, { status });

// An in-memory backend holding one group: renaming, adding members and leaving
// change it like the real API.
function mockApi({
  contacts: initialContacts = [aisha, jane],
  renameStatus = 200,
  addMembersStatus = 200,
  leaveStatus = 200,
  addContactStatus = 201,
}: MockApiOptions = {}) {
  let group: ConversationDetail | null = buildGroup();
  let contacts = initialContacts;
  const addContactBodies: unknown[] = [];
  const renameBodies: unknown[] = [];
  const addMembersBodies: unknown[] = [];
  const sentBodies: unknown[] = [];
  let leaveRequests = 0;

  server.use(
    http.get(`${API_URL}/auth/me`, () =>
      HttpResponse.json({ success: true, data: currentUser }),
    ),
    http.get(`${API_URL}/conversations`, () =>
      HttpResponse.json({
        success: true,
        data: group ? [toConversationSummary(group)] : [],
      }),
    ),
    unreadCountHandler(),
    http.get(`${API_URL}/contacts`, () =>
      HttpResponse.json({ success: true, data: contacts }),
    ),
    http.post(`${API_URL}/contacts`, async ({ request }) => {
      const body = (await request.json()) as { contactId: number };
      addContactBodies.push(body);
      if (addContactStatus !== 201) {
        return failure(addContactStatus, "Couldn't save that contact");
      }
      const added = [aisha, phillipe, jane].find(
        ({ id }) => id === body.contactId,
      );
      if (added) contacts = [...contacts, added];
      return HttpResponse.json({ success: true, data: added }, { status: 201 });
    }),
    http.get(`${API_URL}/conversations/:id`, () =>
      group
        ? HttpResponse.json({ success: true, data: group })
        : failure(404, "Conversation not found"),
    ),
    http.post(`${API_URL}/conversations/:id/messages/receipts`, () =>
      HttpResponse.json({ success: true, data: [] }, { status: 201 }),
    ),
    http.post(`${API_URL}/conversations/:id/messages`, async ({ request }) => {
      sentBodies.push(await request.json());
      return HttpResponse.json(
        { success: true, data: { id: 7 } },
        { status: 201 },
      );
    }),
    http.patch(`${API_URL}/conversations/:id`, async ({ request }) => {
      const body = (await request.json()) as { name: string | null };
      renameBodies.push(body);
      if (renameStatus !== 200 || !group) {
        return failure(renameStatus, "Couldn't save that name");
      }
      group = { ...group, name: body.name };
      return HttpResponse.json({ success: true, data: { id: 7 } });
    }),
    http.post(`${API_URL}/conversations/:id/members`, async ({ request }) => {
      const body = (await request.json()) as { memberIds: number[] };
      addMembersBodies.push(body);
      if (addMembersStatus !== 200 || !group) {
        return failure(addMembersStatus, "Groups can have at most 50 members");
      }
      const added = contacts.filter(({ id }) => body.memberIds.includes(id));
      group = { ...group, participants: [...group.participants, ...added] };
      return HttpResponse.json({ success: true, data: { id: 7 } });
    }),
    http.post(`${API_URL}/conversations/:id/leave`, () => {
      leaveRequests += 1;
      if (leaveStatus !== 200) return failure(leaveStatus, "Something broke");
      group = null;
      return HttpResponse.json({ success: true, data: { id: 7 } });
    }),
  );

  return {
    renameBodies,
    addMembersBodies,
    sentBodies,
    addContactBodies,
    getLeaveRequests: () => leaveRequests,
  };
}

async function openGroup() {
  const user = userEvent.setup();
  const rendered = renderRoute(GROUP_PATH);
  await screen.findByRole("heading", { level: 2, name: "Weekend plans" });
  return { user, ...rendered };
}

async function openDetails() {
  const opened = await openGroup();
  await opened.user.click(
    screen.getByRole("button", { name: "Group details" }),
  );
  const dialog = screen.getByRole("dialog", { name: "Group details" });
  return { ...opened, dialog };
}

function expectMembers(dialog: HTMLElement, names: string[]) {
  const list = within(dialog).getByRole("list", { name: /^members/i });
  const items = within(list).getAllByRole("listitem");
  expect(items).toHaveLength(names.length);
  names.forEach((name, index) => {
    expect(items[index]).toHaveTextContent(name);
  });
}

function getSentMessage(content: string): HTMLElement {
  const log = screen.getByRole("log", { name: "Messages" });
  const item = within(log)
    .getAllByRole("listitem")
    .find((li) => li.textContent.includes(content));
  if (!item) throw new Error(`No message "${content}"`);
  return item;
}

describe("group conversation", () => {
  test("lists the group by name with both avatars and the sender's name", async () => {
    mockApi();
    await openGroup();

    const panel = screen.getByRole("tabpanel");
    const [row] = within(panel).getAllByRole("listitem");
    expect(row).toHaveTextContent("Weekend plans");
    expect(row).toHaveTextContent("You: Bring snacks");
    expect(within(row).getByTestId("group-avatar")).toBeInTheDocument();
  });

  test("shows the member count and Group details instead of Add contact", async () => {
    mockApi();
    await openGroup();

    expect(screen.getByText("3 members")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Group details" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /add contact/i }),
    ).not.toBeInTheDocument();
  });

  test("names the sender of each received message, including former members", async () => {
    mockApi();
    await openGroup();

    expect(getSentMessage("I'm in")).toHaveTextContent("Aisha Khan");
    expect(getSentMessage("I can't make it, sorry")).toHaveTextContent(
      "Omar Ali",
    );
  });

  test("counts how many current members have read each sent message", async () => {
    mockApi();
    await openGroup();

    const allRead = getSentMessage("Hiking on Saturday?");
    expect(within(allRead).getByText("2/2 read")).toBeInTheDocument();
    expect(
      within(allRead).getByText("Read by 2 of 2 members"),
    ).toBeInTheDocument();
    // Omar (5) left, so only Aisha counts
    expect(
      within(getSentMessage("Meet at 9?")).getByText("1/2 read"),
    ).toBeInTheDocument();
    expect(
      within(getSentMessage("Bring snacks")).getByText("0/2 read"),
    ).toBeInTheDocument();
  });

  test("sends only the message content", async () => {
    const { sentBodies } = mockApi();
    const { user } = await openGroup();

    await user.type(
      screen.getByRole("textbox", { name: "Message" }),
      "See you all{Enter}",
    );

    await waitFor(() => {
      expect(sentBodies).toEqual([{ content: "See you all" }]);
    });
  });
});

describe("group details dialog", () => {
  test("lists you and the other members", async () => {
    mockApi();
    const { dialog } = await openDetails();

    expectMembers(dialog, ["John Doe (you)", "Aisha Khan", "Phillipe Doe"]);
  });

  test("shows each member's email under their name", async () => {
    mockApi();
    const { dialog } = await openDetails();

    expectMembers(dialog, [currentUser.email, aisha.email, phillipe.email]);
  });

  test("offers Add contact only for members who aren't your contacts", async () => {
    mockApi({ contacts: [aisha, jane] });
    const { dialog } = await openDetails();

    const list = within(dialog).getByRole("list", { name: /^members/i });
    expect(
      within(list).getByRole("button", { name: "Add Phillipe Doe to contacts" }),
    ).toBeInTheDocument();
    expect(within(list).getAllByRole("button")).toHaveLength(1);
  });

  test("adds a member to your contacts and keeps the dialog open", async () => {
    const { addContactBodies } = mockApi({ contacts: [aisha, jane] });
    const { user, dialog } = await openDetails();
    const button = within(dialog).getByRole("button", {
      name: "Add Phillipe Doe to contacts",
    });

    await user.click(button);

    await waitFor(() => {
      expect(button).toHaveTextContent("Added");
    });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveFocus();
    expect(addContactBodies).toEqual([{ contactId: 3 }]);
    expect(screen.getByRole("dialog", { name: "Group details" })).toBe(dialog);

    await user.click(button);
    expect(addContactBodies).toHaveLength(1);
  });

  test("shows an add contact failure inside the dialog", async () => {
    mockApi({ contacts: [aisha, jane], addContactStatus: 500 });
    const { user, dialog } = await openDetails();

    await user.click(
      within(dialog).getByRole("button", {
        name: "Add Phillipe Doe to contacts",
      }),
    );

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Couldn't save that contact",
    );
    expect(
      within(dialog).getByRole("button", {
        name: "Add Phillipe Doe to contacts",
      }),
    ).not.toHaveAttribute("aria-disabled", "true");
  });

  test("closes on Escape and returns focus to the Group details button", async () => {
    mockApi();
    const { user } = await openDetails();

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Group details" })).toHaveFocus();
  });

  test("renames the group", async () => {
    const { renameBodies } = mockApi();
    const { user, dialog } = await openDetails();

    const input = within(dialog).getByLabelText("Group name");
    expect(input).toHaveValue("Weekend plans");
    await user.clear(input);
    await user.type(input, "  Hiking trip ");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(
      await within(dialog).findByText("Group name saved"),
    ).toBeInTheDocument();
    expect(renameBodies).toEqual([{ name: "Hiking trip" }]);
    expect(
      await screen.findByText("Hiking trip", { selector: "h2" }),
    ).toBeInTheDocument();
  });

  test("clearing the name falls back to the members' first names", async () => {
    const { renameBodies } = mockApi();
    const { user, dialog } = await openDetails();

    await user.clear(within(dialog).getByLabelText("Group name"));
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(
      await screen.findByText("Aisha, Phillipe", { selector: "h2" }),
    ).toBeInTheDocument();
    expect(renameBodies).toEqual([{ name: null }]);
  });

  test("shows a rename failure inside the dialog", async () => {
    mockApi({ renameStatus: 400 });
    const { user, dialog } = await openDetails();

    await user.type(within(dialog).getByLabelText("Group name"), "!");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Couldn't save that name",
    );
  });

  test("adds contacts who aren't members yet", async () => {
    const { addMembersBodies } = mockApi({ contacts: [aisha, jane] });
    const { user, dialog } = await openDetails();

    await user.click(
      within(dialog).getByRole("button", { name: "Add members" }),
    );
    const contacts = await within(dialog).findByRole("list", {
      name: "Contacts",
    });
    // Aisha is already in the group
    expect(within(contacts).getAllByRole("button")).toHaveLength(1);
    const addButton = within(dialog).getByRole("button", {
      name: "Add to group",
    });
    expect(addButton).toBeDisabled();

    await user.click(
      within(contacts).getByRole("button", { name: /jane smith/i }),
    );
    await user.click(addButton);

    await waitFor(() => {
      expectMembers(dialog, [
        "John Doe (you)",
        "Aisha Khan",
        "Phillipe Doe",
        "Jane Smith",
      ]);
    });
    expect(addMembersBodies).toEqual([{ memberIds: [4] }]);
    expect(
      within(dialog).queryByRole("list", { name: "Contacts" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("4 members")).toBeInTheDocument();
  });

  test("says when every contact is already a member", async () => {
    mockApi({ contacts: [aisha] });
    const { user, dialog } = await openDetails();

    await user.click(
      within(dialog).getByRole("button", { name: "Add members" }),
    );

    expect(
      await within(dialog).findByText("All your contacts are already members"),
    ).toBeInTheDocument();
  });

  test("shows an add members failure inside the dialog", async () => {
    mockApi({ addMembersStatus: 400 });
    const { user, dialog } = await openDetails();
    await user.click(
      within(dialog).getByRole("button", { name: "Add members" }),
    );
    await user.click(
      await within(dialog).findByRole("button", { name: /jane smith/i }),
    );

    await user.click(
      within(dialog).getByRole("button", { name: "Add to group" }),
    );

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Groups can have at most 50 members",
    );
  });

  test("asks before leaving, then returns to the list", async () => {
    const { getLeaveRequests } = mockApi();
    const { user, dialog, router } = await openDetails();

    await user.click(
      within(dialog).getByRole("button", { name: "Leave group" }),
    );
    expect(
      within(dialog).getByRole("button", { name: "Cancel" }),
    ).toHaveFocus();
    expect(getLeaveRequests()).toBe(0);

    await user.click(within(dialog).getByRole("button", { name: "Leave" }));

    expect(await findToast("You left the group")).toBeInTheDocument();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/conversations");
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(getLeaveRequests()).toBe(1);
  });

  test("cancelling the leave confirmation keeps the group", async () => {
    const { getLeaveRequests } = mockApi();
    const { user, dialog } = await openDetails();

    await user.click(
      within(dialog).getByRole("button", { name: "Leave group" }),
    );
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(
      within(dialog).getByRole("button", { name: "Leave group" }),
    ).toBeInTheDocument();
    expect(getLeaveRequests()).toBe(0);
  });

  test("shows a leave failure inside the dialog", async () => {
    mockApi({ leaveStatus: 500 });
    const { user, dialog, router } = await openDetails();

    await user.click(
      within(dialog).getByRole("button", { name: "Leave group" }),
    );
    await user.click(within(dialog).getByRole("button", { name: "Leave" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Something broke",
    );
    expect(router.state.location.pathname).toBe(GROUP_PATH);
  });
});
