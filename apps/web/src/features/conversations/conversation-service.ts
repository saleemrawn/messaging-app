import { api } from "../../shared/api/client.ts";
import type { ApiResponse } from "../../shared/api/types.ts";
import type {
  ConversationDetail,
  ConversationSummary,
  NewGroup,
  NewMessage,
} from "./types.ts";

const PERCENT = 100;

// The caller's conversations, newest first, as ordered by the API.
async function getConversations(): Promise<ConversationSummary[]> {
  const res = await api.get<ApiResponse<ConversationSummary[]>>(
    "/conversations",
  );
  return res.data.success ? (res.data.data ?? []) : [];
}

// The caller's archived conversations, newest first.
async function getArchivedConversations(): Promise<ConversationSummary[]> {
  const res = await api.get<ApiResponse<ConversationSummary[]>>(
    "/conversations/archived",
  );
  return res.data.success ? (res.data.data ?? []) : [];
}

// Moves the conversation from the caller's archive back to their list.
async function unarchiveConversation(id: number): Promise<void> {
  await api.post<ApiResponse<unknown>>(
    `/conversations/${String(id)}/unarchive`,
  );
}

// Moves the conversation from the caller's list to their archive. The other
// members keep it.
async function archiveConversation(id: number): Promise<void> {
  await api.delete<ApiResponse<unknown>>(`/conversations/${String(id)}`);
}

// Total unread messages across all of the caller's conversations.
async function getUnreadCount(): Promise<number> {
  const res = await api.get<ApiResponse<{ unreadCount: number }>>(
    "/conversations/unread-count",
  );
  return res.data.success ? (res.data.data?.unreadCount ?? 0) : 0;
}

// One conversation as the caller sees it, messages oldest first.
async function getConversation(id: number): Promise<ConversationDetail> {
  const res = await api.get<ApiResponse<ConversationDetail>>(
    `/conversations/${String(id)}`,
  );
  if (!res.data.success || !res.data.data) {
    throw new Error(`Conversation ${String(id)} could not be loaded`);
  }
  return res.data.data;
}

// Adds read receipts for everyone else's messages and resets the caller's
// unread count. Safe to repeat.
async function markConversationRead(id: number): Promise<void> {
  await api.post<ApiResponse<unknown>>(
    `/conversations/${String(id)}/messages/receipts`,
  );
}

function toMessageFormData({ content, images }: NewMessage): FormData {
  const formData = new FormData();
  if (content) formData.append("content", content);
  for (const image of images) formData.append("images", image, image.name);
  return formData;
}

// Text goes as JSON; images as multipart, reporting progress as a whole
// percentage when the browser knows the total size.
async function sendMessage(
  id: number,
  message: NewMessage,
  onProgress?: (percent: number) => void,
): Promise<void> {
  const path = `/conversations/${String(id)}/messages`;
  if (message.images.length === 0) {
    const { content } = message;
    await api.post<ApiResponse<unknown>, { content: string }>(path, {
      content,
    });
    return;
  }

  await api.post<ApiResponse<unknown>, FormData>(
    path,
    toMessageFormData(message),
    {
      onUploadProgress: ({ loaded, total }) => {
        if (total) onProgress?.(Math.round((loaded / total) * PERCENT));
      },
    },
  );
}

// Starts a conversation with the recipient, or returns the one the caller
// already has with them. Resolves to its id.
async function createConversation(recipientId: number): Promise<number> {
  const res = await api.post<
    ApiResponse<{ id: number }>,
    { recipientId: number }
  >("/conversations", { recipientId });
  if (!res.data.success || !res.data.data) {
    throw new Error("Conversation could not be created");
  }
  return res.data.data.id;
}

// Starts a new group of the caller and the chosen contacts. Resolves to its id.
async function createGroup(group: NewGroup): Promise<number> {
  const res = await api.post<ApiResponse<{ id: number }>, NewGroup>(
    "/conversations/groups",
    group,
  );
  if (!res.data.success || !res.data.data) {
    throw new Error("Group could not be created");
  }
  return res.data.data.id;
}

// Renames a group; null clears the name.
async function renameGroup(id: number, name: string | null): Promise<void> {
  await api.patch<ApiResponse<unknown>, { name: string | null }>(
    `/conversations/${String(id)}`,
    { name },
  );
}

// Adds the caller's contacts to the group. People already in it are skipped.
async function addGroupMembers(id: number, memberIds: number[]): Promise<void> {
  await api.post<ApiResponse<unknown>, { memberIds: number[] }>(
    `/conversations/${String(id)}/members`,
    { memberIds },
  );
}

// Ends the caller's membership; the others keep the group.
async function leaveGroup(id: number): Promise<void> {
  await api.post<ApiResponse<unknown>>(`/conversations/${String(id)}/leave`);
}

export {
  addGroupMembers,
  createConversation,
  createGroup,
  leaveGroup,
  renameGroup,
  getConversations,
  getArchivedConversations,
  archiveConversation,
  unarchiveConversation,
  getUnreadCount,
  getConversation,
  markConversationRead,
  sendMessage,
};
