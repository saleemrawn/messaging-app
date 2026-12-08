const CONVERSATIONS_PATH = "/conversations";

// The messages page with a conversation open.
const CONVERSATION_PATH = `${CONVERSATIONS_PATH}/:conversationId`;

// Route pattern of the messages page. With no id, split view selects the
// newest conversation and single-column view shows the list.
const MESSAGES_ROUTE_PATH = `${CONVERSATION_PATH}?`;

// Resource route: its loader looks up recipients, its action starts a
// conversation. The static segment outranks MESSAGES_ROUTE_PATH's param.
const NEW_CONVERSATION_PATH = `${CONVERSATIONS_PATH}/new`;

// Resource route whose loader lists the caller's saved contacts for the new
// conversation dialog. Two segments deep, so it never matches the page route.
const NEW_CONVERSATION_CONTACTS_PATH = `${NEW_CONVERSATION_PATH}/contacts`;

// Resource route whose action archives the conversation. One segment deeper
// than MESSAGES_ROUTE_PATH, so the two never match the same URL.
const ARCHIVE_CONVERSATION_PATH = `${CONVERSATIONS_PATH}/:conversationId/archive`;

// Resource route whose action saves the conversation's recipient as a contact.
// One segment deeper than MESSAGES_ROUTE_PATH, like the archive route.
const ADD_RECIPIENT_CONTACT_PATH = `${CONVERSATIONS_PATH}/:conversationId/contact`;

// Resource routes for the group details dialog: renaming, adding members and
// leaving. One segment deeper than MESSAGES_ROUTE_PATH, like the archive route.
const RENAME_GROUP_PATH = `${CONVERSATIONS_PATH}/:conversationId/name`;
const GROUP_MEMBERS_PATH = `${CONVERSATIONS_PATH}/:conversationId/members`;
const LEAVE_GROUP_PATH = `${CONVERSATIONS_PATH}/:conversationId/leave`;
// Saves a group member as a contact. Under the members route but two segments
// deeper than MESSAGES_ROUTE_PATH, so neither matches the other's URLs.
const GROUP_MEMBER_CONTACT_PATH = `${GROUP_MEMBERS_PATH}/contact`;

// Top-level rather than under CONVERSATIONS_PATH, where the Messages nav link
// would match it and show as active too.
const ARCHIVE_PATH = "/archive";

function conversationPath(id: number): string {
  return `${CONVERSATIONS_PATH}/${String(id)}`;
}

function archiveConversationPath(id: number): string {
  return `${conversationPath(id)}/archive`;
}

function addRecipientContactPath(id: number): string {
  return `${conversationPath(id)}/contact`;
}

function renameGroupPath(id: number): string {
  return `${conversationPath(id)}/name`;
}

function groupMembersPath(id: number): string {
  return `${conversationPath(id)}/members`;
}

function groupMemberContactPath(id: number): string {
  return `${groupMembersPath(id)}/contact`;
}

function leaveGroupPath(id: number): string {
  return `${conversationPath(id)}/leave`;
}

export {
  GROUP_MEMBER_CONTACT_PATH,
  GROUP_MEMBERS_PATH,
  LEAVE_GROUP_PATH,
  RENAME_GROUP_PATH,
  groupMemberContactPath,
  groupMembersPath,
  leaveGroupPath,
  renameGroupPath,
  ADD_RECIPIENT_CONTACT_PATH,
  ARCHIVE_CONVERSATION_PATH,
  ARCHIVE_PATH,
  CONVERSATION_PATH,
  CONVERSATIONS_PATH,
  MESSAGES_ROUTE_PATH,
  NEW_CONVERSATION_CONTACTS_PATH,
  NEW_CONVERSATION_PATH,
  addRecipientContactPath,
  archiveConversationPath,
  conversationPath,
};
