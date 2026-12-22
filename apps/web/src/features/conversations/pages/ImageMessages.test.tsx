import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { API_URL, holdRequest, server } from "../../../test/server.ts";
import { renderRoute } from "../../../test/render-route.tsx";
import { findToast } from "../../../test/toasts.ts";
import {
  buildDirectConversation,
  buildImage,
  buildMessage,
  toConversationSummary,
} from "../test-fixtures.ts";
import type { ConversationDetail, MessageImage } from "../types.ts";

const currentUser = {
  id: 1,
  username: "johndoe01",
  firstName: "John",
  lastName: "Doe",
  email: "john.doe@email.com",
  avatarUrl: null,
};
const aisha = {
  id: 2,
  firstName: "Aisha",
  lastName: "Khan",
  email: "aisha.khan@email.com",
  avatarUrl: null,
};
const SENT_AT = "2026-12-22T09:00:00.000Z";
const MAX_BYTES = 10 * 1024 * 1024;

function buildConversation(
  id: number,
  images: MessageImage[] = [],
  content = "Hi John",
): ConversationDetail {
  return buildDirectConversation({
    id,
    updatedAt: SENT_AT,
    participant: aisha,
    messages: [
      buildMessage({ id, content, createdAt: SENT_AT, sender: aisha, images }),
    ],
  });
}

interface SentRequest {
  contentType: string;
  // Read as text: undici's formData() rejects jsdom's File.
  body: string;
}

// Two conversations. A sent message comes back as one image from the caller.
function mockApi({
  conversation = buildConversation(1),
  sendStatus = 201,
}: { conversation?: ConversationDetail; sendStatus?: number } = {}) {
  let details = [conversation, buildConversation(2)];
  const sent: SentRequest[] = [];

  server.use(
    http.get(`${API_URL}/auth/me`, () =>
      HttpResponse.json({ success: true, data: currentUser }),
    ),
    http.get(`${API_URL}/contacts`, () =>
      HttpResponse.json({ success: true, data: [] }),
    ),
    http.get(`${API_URL}/conversations`, () =>
      HttpResponse.json({
        success: true,
        data: details.map((detail) => toConversationSummary(detail)),
      }),
    ),
    http.get(`${API_URL}/conversations/:id`, ({ params }) =>
      HttpResponse.json({
        success: true,
        data: details.find(({ id }) => id === Number(params.id)),
      }),
    ),
    http.post(`${API_URL}/conversations/:id/messages/receipts`, () =>
      HttpResponse.json({ success: true, data: [] }, { status: 201 }),
    ),
    http.post(`${API_URL}/conversations/:id/messages`, async ({ request }) => {
      sent.push({
        contentType: request.headers.get("content-type") ?? "",
        body: await request.text(),
      });
      if (sendStatus !== 201) {
        return HttpResponse.json(
          { success: false, message: "Could not send" },
          { status: sendStatus },
        );
      }
      const message = buildMessage({
        id: 100,
        content: "",
        createdAt: SENT_AT,
        sender: currentUser,
        images: [buildImage(50)],
      });
      details = details.map((detail) =>
        detail.id === 1
          ? { ...detail, messages: [...detail.messages, message] }
          : detail,
      );
      return HttpResponse.json({ success: true, data: {} }, { status: 201 });
    }),
  );

  return { sent };
}

function makeFile(name: string, type = "image/png", size = 8): File {
  return new File([new Uint8Array(size)], name, { type });
}

async function openConversation(options?: Parameters<typeof mockApi>[0]) {
  const api = mockApi(options);
  // Lets the tests offer files the picker's `accept` would filter out.
  const user = userEvent.setup({ applyAccept: false });
  const { router } = renderRoute("/conversations/1");
  await screen.findByRole("heading", { level: 2, name: "Aisha Khan" });
  return { ...api, user, router };
}

const getFileInput = () => screen.getByLabelText("Attach images");
const getTextbox = () => screen.getByRole("textbox", { name: "Message" });
const getSendButton = () => screen.getByRole("button", { name: "Send" });
const queryPreviews = () =>
  screen.queryByRole("list", { name: "Attached images" });
const getPreviewNames = () =>
  within(screen.getByRole("list", { name: "Attached images" }))
    .getAllByRole("img")
    .map((image) => image.getAttribute("alt"));
const getViewer = () => screen.getByRole("dialog");

const originalCreateObjectURL = URL.createObjectURL.bind(URL);
const originalRevokeObjectURL = URL.revokeObjectURL.bind(URL);
const revokeObjectURL = vi.fn();

beforeEach(() => {
  let count = 0;
  URL.createObjectURL = vi.fn(() => {
    count += 1;
    return `blob:preview-${String(count)}`;
  });
  revokeObjectURL.mockClear();
  URL.revokeObjectURL = revokeObjectURL;
});

afterEach(() => {
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
});

describe("attaching images", () => {
  test("previews the chosen images and removes one", async () => {
    const { user } = await openConversation();

    await user.upload(getFileInput(), [makeFile("a.png"), makeFile("b.png")]);
    expect(getPreviewNames()).toEqual(["a.png", "b.png"]);

    await user.click(screen.getByRole("button", { name: "Remove a.png" }));

    expect(getPreviewNames()).toEqual(["b.png"]);
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:preview-1");
    expect(getTextbox()).toHaveFocus();
  });

  test("attaches images dropped on the conversation", async () => {
    await openConversation();
    const log = screen.getByRole("log", { name: "Messages" });
    const dataTransfer = { files: [makeFile("a.png")], types: ["Files"] };

    fireEvent.dragEnter(log, { dataTransfer });
    expect(screen.getByText("Drop images to attach")).toBeInTheDocument();
    fireEvent.drop(log, { dataTransfer });

    expect(getPreviewNames()).toEqual(["a.png"]);
    expect(screen.queryByText("Drop images to attach")).not.toBeInTheDocument();
  });

  test("ignores dragged text", async () => {
    await openConversation();
    const log = screen.getByRole("log", { name: "Messages" });

    fireEvent.dragEnter(log, {
      dataTransfer: { files: [], types: ["text/plain"] },
    });

    expect(screen.queryByText("Drop images to attach")).not.toBeInTheDocument();
  });

  test("keeps the first four images and explains the limit", async () => {
    const { user } = await openConversation();

    await user.upload(
      getFileInput(),
      ["a", "b", "c", "d", "e"].map((name) => makeFile(`${name}.png`)),
    );

    expect(getPreviewNames()).toEqual(["a.png", "b.png", "c.png", "d.png"]);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "You can send up to 4 images at once",
    );
  });

  test.each([
    [makeFile("a.gif", "image/gif"), "Images must be JPG, PNG or WebP files"],
    [
      makeFile("big.png", "image/png", MAX_BYTES + 1),
      "Image must be 10 MB or smaller",
    ],
  ])("leaves out an unusable file but keeps the rest", async (bad, error) => {
    const { user } = await openConversation();

    await user.upload(getFileInput(), [bad, makeFile("ok.png")]);

    expect(getPreviewNames()).toEqual(["ok.png"]);
    expect(screen.getByRole("alert")).toHaveTextContent(error);
  });

  test("frees the previews and drops the draft on leaving", async () => {
    const { user } = await openConversation();
    await user.upload(getFileInput(), makeFile("a.png"));

    await user.click(
      within(screen.getByRole("tabpanel")).getAllByRole("link")[1],
    );

    await waitFor(() => {
      expect(queryPreviews()).not.toBeInTheDocument();
    });
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:preview-1");
  });
});

describe("sending images", () => {
  test("sends images with a caption, then clears the composer", async () => {
    const { user, sent } = await openConversation();
    await user.upload(getFileInput(), [makeFile("a.png"), makeFile("b.png")]);
    await user.type(getTextbox(), "Our trip");

    await user.click(getSendButton());

    expect(
      await screen.findByRole("img", { name: "Photo from you" }),
    ).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    expect(sent[0].contentType).toMatch(/^multipart\/form-data; boundary=/);
    expect(sent[0].body).toContain('name="content"\r\n\r\nOur trip');
    expect(sent[0].body.match(/name="images"; filename="/g)).toHaveLength(2);
    expect(queryPreviews()).not.toBeInTheDocument();
    expect(getTextbox()).toHaveValue("");
    expect(getTextbox()).toHaveFocus();
  });

  test("sends an image without text", async () => {
    const { user, sent } = await openConversation();
    await user.upload(getFileInput(), makeFile("a.png"));

    await user.click(getSendButton());

    await screen.findByRole("img", { name: "Photo from you" });
    expect(sent[0].body).not.toContain('name="content"');
    expect(screen.getByText("You: Photo")).toBeInTheDocument();
  });

  test("shows progress and locks the attachments while sending", async () => {
    const { user } = await openConversation();
    await user.upload(getFileInput(), makeFile("a.png"));
    const release = holdRequest("post", "/conversations/1/messages");

    await user.click(getSendButton());

    expect(
      await screen.findByRole("progressbar", { name: "Upload progress" }),
    ).toBeInTheDocument();
    expect(getFileInput()).toBeDisabled();
    expect(screen.getByRole("button", { name: "Remove a.png" })).toBeDisabled();
    expect(getSendButton()).toHaveAttribute("aria-disabled", "true");

    release();
    await waitFor(() => {
      expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    });
  });

  test("keeps the text and images when sending fails", async () => {
    const { user } = await openConversation({ sendStatus: 500 });
    await user.upload(getFileInput(), makeFile("a.png"));
    await user.type(getTextbox(), "Our trip");

    await user.click(getSendButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not send",
    );
    expect(getPreviewNames()).toEqual(["a.png"]);
    expect(getTextbox()).toHaveValue("Our trip");
    expect(getFileInput()).toBeEnabled();
  });

  test("reports a failure with a toast after leaving the conversation", async () => {
    const { user } = await openConversation({ sendStatus: 500 });
    await user.upload(getFileInput(), makeFile("a.png"));
    const release = holdRequest("post", "/conversations/1/messages");
    await user.click(getSendButton());

    await user.click(
      within(screen.getByRole("tabpanel")).getAllByRole("link")[1],
    );
    await waitFor(() => {
      expect(queryPreviews()).not.toBeInTheDocument();
    });
    release();

    expect(await findToast("Could not send")).toBeInTheDocument();
  });

  test("goes to login when the session has expired", async () => {
    const { user, router } = await openConversation({ sendStatus: 401 });
    await user.upload(getFileInput(), makeFile("a.png"));
    server.use(
      http.get(`${API_URL}/auth/me`, () =>
        HttpResponse.json({ success: false }, { status: 401 }),
      ),
    );

    await user.click(getSendButton());

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/login");
    });
  });
});

describe("viewing images", () => {
  const threeImages = [buildImage(1), buildImage(2), buildImage(3)];

  test("shows images with their caption, size and API address", async () => {
    await openConversation({
      conversation: buildConversation(1, [buildImage(1)], "Look at this"),
    });

    const image = screen.getByRole("img", { name: "Photo from Aisha" });
    expect(image).toHaveAttribute(
      "src",
      `${API_URL}/message-images/photo-1.webp?expires=1&signature=a`,
    );
    expect(image).toHaveAttribute("width", "400");
    expect(image).toHaveAttribute("height", "300");
    expect(
      within(screen.getByRole("log")).getByText("Look at this"),
    ).toBeInTheDocument();
  });

  test("shows a note when an image can't be loaded", async () => {
    await openConversation({
      conversation: buildConversation(1, [buildImage(1)]),
    });

    fireEvent.error(screen.getByRole("img", { name: "Photo from Aisha" }));

    expect(screen.getByText("Photo unavailable")).toBeInTheDocument();
  });

  test("opens the clicked image and steps through the rest", async () => {
    const { user } = await openConversation({
      conversation: buildConversation(1, threeImages),
    });

    await user.click(
      screen.getByRole("button", { name: "Photo 2 of 3 from Aisha" }),
    );
    const viewer = getViewer();
    expect(viewer).toHaveAccessibleName("Photo 2 of 3 from Aisha");

    await user.click(within(viewer).getByRole("button", { name: /next/i }));
    expect(within(viewer).getByText("3 of 3")).toBeInTheDocument();
    expect(within(viewer).getByRole("button", { name: /next/i })).toHaveAttribute(
      "aria-disabled",
      "true",
    );

    await user.click(within(viewer).getByRole("button", { name: /close/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("works from the keyboard", async () => {
    const { user } = await openConversation({
      conversation: buildConversation(1, threeImages),
    });
    screen.getByRole("button", { name: "Photo 1 of 3 from Aisha" }).focus();

    await user.keyboard("{Enter}");
    within(getViewer()).getByRole("button", { name: /close/i }).focus();
    await user.keyboard("{ArrowLeft}");
    expect(within(getViewer()).getByText("1 of 3")).toBeInTheDocument();
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
    expect(within(getViewer()).getByText("3 of 3")).toBeInTheDocument();
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("a lone image has no previous or next", async () => {
    const { user } = await openConversation({
      conversation: buildConversation(1, [buildImage(1)]),
    });

    await user.click(screen.getByRole("button", { name: "Photo from Aisha" }));

    expect(
      within(getViewer()).queryByRole("button", { name: /next|previous/i }),
    ).not.toBeInTheDocument();
  });
});
