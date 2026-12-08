import { redirect, replace, type ActionFunctionArgs } from "react-router";
import {
  isUnauthorizedError,
  parseApiError,
} from "../../shared/api/api-errors.ts";
import {
  addGroupMembers,
  archiveConversation,
  createConversation,
  createGroup,
  leaveGroup,
  renameGroup,
  sendMessage,
  unarchiveConversation,
} from "./conversation-service.ts";
import { CONVERSATIONS_PATH, conversationPath } from "./paths.ts";
import { addContact } from "../contacts/contacts-service.ts";
import {
  showErrorToast,
  showSuccessToast,
} from "../../shared/utils/toast.ts";

const EMPTY_MESSAGE_ERROR = "Message can't be empty";
const SEND_FAILED_ERROR = "Couldn't send your message. Please try again.";
const CREATE_FAILED_ERROR =
  "Couldn't start the conversation. Please try again.";
const UNARCHIVE_FAILED_ERROR =
  "Couldn't unarchive the conversation. Please try again.";
const ARCHIVE_FAILED_ERROR =
  "Couldn't archive the conversation. Please try again.";
const ADD_CONTACT_FAILED_ERROR = "Couldn't add the contact. Please try again.";
const RENAME_FAILED_ERROR = "Couldn't rename the group. Please try again.";
const ADD_MEMBERS_FAILED_ERROR = "Couldn't add them to the group. Please try again.";
const NO_MEMBERS_ERROR = "Choose at least one contact to add";
const LEAVE_FAILED_ERROR = "Couldn't leave the group. Please try again.";
const LEFT_GROUP_MESSAGE = "You left the group";
const UNARCHIVED_MESSAGE = "Conversation moved to Messages";
const ARCHIVED_MESSAGE = "Conversation archived";

type SendMessageResult = { ok: true } | { ok: false; error: string };
// These actions report failures with a toast, so the result only says whether
// it worked.
interface ActionOutcome {
  ok: boolean;
}
type UnarchiveConversationResult = ActionOutcome;
// Success redirects to the next conversation, so data only carries a failure.
interface ArchiveConversationResult {
  ok: false;
}
type AddRecipientContactResult = ActionOutcome;
// Success redirects to the conversation, so only failures carry data.
interface CreateConversationResult {
  ok: false;
  error: string;
}
// Group dialog forms show failures inline: a toast would sit under the modal.
type GroupFormResult = { ok: true } | { ok: false; error: string };
// Success redirects to the list, so only failures carry data.
interface LeaveGroupResult {
  ok: false;
  error: string;
}

function formString(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function isPositiveInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

// Every value of a repeated id field, or null if any isn't a valid id.
function formIds(formData: FormData, name: string): number[] | null {
  const ids = formData
    .getAll(name)
    .map((value) => (typeof value === "string" ? Number(value) : NaN));
  return ids.every(isPositiveInteger) ? ids : null;
}

function errorMessage(error: unknown, fallback: string): string {
  return parseApiError(error).message ?? fallback;
}

// Posts the composer's message. The router revalidates the page loader
// afterwards, which refreshes both the conversation and the list.
async function sendMessageAction({
  params,
  request,
}: ActionFunctionArgs): Promise<SendMessageResult | Response> {
  const formData = await request.formData();
  const content = formString(formData, "content").trim();
  const conversationId = Number(params.conversationId);

  if (!content) return { ok: false, error: EMPTY_MESSAGE_ERROR };
  if (!isPositiveInteger(conversationId)) {
    return { ok: false, error: SEND_FAILED_ERROR };
  }

  try {
    await sendMessage(conversationId, { content });
    return { ok: true };
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) return redirect("/login");
    const { message, fieldErrors } = parseApiError(error);
    return {
      ok: false,
      error: fieldErrors.content ?? message ?? SEND_FAILED_ERROR,
    };
  }
}

// Starts (or reopens) a two-person conversation with one recipient, or starts
// a group with two or more, optionally named. The redirect navigates the page
// there and revalidates its loader, which refreshes the conversation list and
// the viewer together.
async function createConversationAction({
  request,
}: ActionFunctionArgs): Promise<CreateConversationResult | Response> {
  const formData = await request.formData();
  const recipientIds = formIds(formData, "recipientId");
  const name = formString(formData, "name").trim();
  if (!recipientIds || recipientIds.length === 0) {
    return { ok: false, error: CREATE_FAILED_ERROR };
  }
  const [firstRecipientId] = recipientIds;

  try {
    const id =
      recipientIds.length === 1
        ? await createConversation(firstRecipientId)
        : await createGroup({
            memberIds: recipientIds,
            ...(name && { name }),
          });
    return redirect(conversationPath(id));
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) return redirect("/login");
    return { ok: false, error: errorMessage(error, CREATE_FAILED_ERROR) };
  }
}

// Moves an archived conversation back to the Messages list. The router
// revalidates every loader afterwards, which drops the row from the archive and
// refreshes the sidebar's unread total.
async function unarchiveConversationAction({
  request,
}: ActionFunctionArgs): Promise<UnarchiveConversationResult | Response> {
  const formData = await request.formData();
  const conversationId = Number(formString(formData, "conversationId"));
  if (!isPositiveInteger(conversationId)) {
    showErrorToast(UNARCHIVE_FAILED_ERROR);
    return { ok: false };
  }

  try {
    await unarchiveConversation(conversationId);
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) return redirect("/login");
    showErrorToast(UNARCHIVE_FAILED_ERROR);
    return { ok: false };
  }

  showSuccessToast(UNARCHIVED_MESSAGE);
  return { ok: true };
}

// Moves the open conversation to the archive, then opens the one the viewer
// chose to show next. Replacing the history entry keeps Back from returning to
// the archived conversation. The redirect revalidates every loader, which drops
// it from the list and refreshes the sidebar's unread total.
async function archiveConversationAction({
  params,
  request,
}: ActionFunctionArgs): Promise<ArchiveConversationResult | Response> {
  const formData = await request.formData();
  const conversationId = Number(params.conversationId);
  const nextConversationId = Number(formString(formData, "nextConversationId"));
  if (!isPositiveInteger(conversationId)) {
    showErrorToast(ARCHIVE_FAILED_ERROR);
    return { ok: false };
  }

  try {
    await archiveConversation(conversationId);
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) return redirect("/login");
    showErrorToast(ARCHIVE_FAILED_ERROR);
    return { ok: false };
  }

  showSuccessToast(ARCHIVED_MESSAGE);
  // Without a next conversation the messages page picks the newest, if any.
  return replace(
    isPositiveInteger(nextConversationId)
      ? conversationPath(nextConversationId)
      : CONVERSATIONS_PATH,
  );
}

// Saves the open conversation's recipient as a contact. The router revalidates
// the page loader afterwards, which marks the recipient as added.
async function addRecipientContactAction({
  request,
}: ActionFunctionArgs): Promise<AddRecipientContactResult | Response> {
  const formData = await request.formData();
  const recipientId = Number(formString(formData, "recipientId"));
  if (!isPositiveInteger(recipientId)) {
    showErrorToast(ADD_CONTACT_FAILED_ERROR);
    return { ok: false };
  }

  try {
    await addContact(recipientId);
    // No success toast: the button turning into "Added to Contacts" says it.
    return { ok: true };
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) return redirect("/login");
    showErrorToast(ADD_CONTACT_FAILED_ERROR);
    return { ok: false };
  }
}

// Renames the open group; a blank name clears it. The router revalidates the
// page loader afterwards, which shows the new title.
async function renameGroupAction({
  params,
  request,
}: ActionFunctionArgs): Promise<GroupFormResult | Response> {
  const formData = await request.formData();
  const conversationId = Number(params.conversationId);
  const name = formString(formData, "name").trim();
  if (!isPositiveInteger(conversationId)) {
    return { ok: false, error: RENAME_FAILED_ERROR };
  }

  try {
    await renameGroup(conversationId, name || null);
    return { ok: true };
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) return redirect("/login");
    const { message, fieldErrors } = parseApiError(error);
    return {
      ok: false,
      error: fieldErrors.name ?? message ?? RENAME_FAILED_ERROR,
    };
  }
}

// Adds the chosen contacts to the open group. The router revalidates the page
// loader afterwards, which lists them as members.
async function addGroupMembersAction({
  params,
  request,
}: ActionFunctionArgs): Promise<GroupFormResult | Response> {
  const formData = await request.formData();
  const conversationId = Number(params.conversationId);
  const memberIds = formIds(formData, "memberId");
  if (!isPositiveInteger(conversationId) || !memberIds) {
    return { ok: false, error: ADD_MEMBERS_FAILED_ERROR };
  }
  if (memberIds.length === 0) return { ok: false, error: NO_MEMBERS_ERROR };

  try {
    await addGroupMembers(conversationId, memberIds);
    return { ok: true };
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) return redirect("/login");
    return { ok: false, error: errorMessage(error, ADD_MEMBERS_FAILED_ERROR) };
  }
}

// Saves a member of the open group as a contact. The router revalidates the
// page loader afterwards, which marks them as a contact. The dialog shows the
// outcome on the member's row, so there's no toast.
async function addMemberContactAction({
  request,
}: ActionFunctionArgs): Promise<GroupFormResult | Response> {
  const formData = await request.formData();
  const contactId = Number(formString(formData, "contactId"));
  if (!isPositiveInteger(contactId)) {
    return { ok: false, error: ADD_CONTACT_FAILED_ERROR };
  }

  try {
    await addContact(contactId);
    return { ok: true };
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) return redirect("/login");
    return { ok: false, error: errorMessage(error, ADD_CONTACT_FAILED_ERROR) };
  }
}

// Leaves the open group and returns to the list, replacing the history entry
// so Back doesn't land on a group the caller can no longer open. The dialog
// unmounts with the navigation, so the toast isn't hidden behind it.
async function leaveGroupAction({
  params,
}: ActionFunctionArgs): Promise<LeaveGroupResult | Response> {
  const conversationId = Number(params.conversationId);
  if (!isPositiveInteger(conversationId)) {
    return { ok: false, error: LEAVE_FAILED_ERROR };
  }

  try {
    await leaveGroup(conversationId);
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) return redirect("/login");
    return { ok: false, error: errorMessage(error, LEAVE_FAILED_ERROR) };
  }

  showSuccessToast(LEFT_GROUP_MESSAGE);
  return replace(CONVERSATIONS_PATH);
}

export {
  renameGroupAction,
  addGroupMembersAction,
  addMemberContactAction,
  leaveGroupAction,
  sendMessageAction,
  createConversationAction,
  unarchiveConversationAction,
  archiveConversationAction,
  addRecipientContactAction,
};
export type {
  GroupFormResult,
  LeaveGroupResult,
  SendMessageResult,
  CreateConversationResult,
  UnarchiveConversationResult,
  ArchiveConversationResult,
  AddRecipientContactResult,
};
