import { Router } from "express";
import { handleValidationErrors } from "../middleware/validation-error-middleware.ts";
import {
  getConversationByIdValidators,
  deleteConversationValidators,
  createConversationValidators,
  conversationIdValidators,
  addMessageToConversationValidators,
  addMessageReceiptsValidators,
  unarchiveConversationValidators,
  createGroupValidators,
  renameGroupValidators,
  addGroupMembersValidators,
  leaveGroupValidators,
} from "./conversation-validators.ts";
import {
  getConversationsByUserAccountId,
  getUnreadCount,
  getArchivedConversations,
  getConversationById,
  createConversation,
  deleteConversation,
  requireConversationMember,
  addMessageToConversation,
  addMessageReceipts,
  unarchiveConversation,
} from "./conversation-controllers.ts";
import {
  createGroup,
  renameGroup,
  addGroupMembers,
  leaveGroup,
} from "./group-controllers.ts";
import { messageImageUpload } from "../message-image/message-image-upload-middleware.ts";
import { requireAuth } from "../auth/require-auth.ts";
import {
  accountRateLimit,
  sendMessageRateLimit,
} from "../rate-limit/rate-limit-middleware.ts";

const router = Router();

router.use(requireAuth, accountRateLimit);
router.get("/", getConversationsByUserAccountId);
// Before "/:id", whose integer validator would reject these static segments.
router.get("/unread-count", getUnreadCount);
router.get("/archived", getArchivedConversations);
router.get(
  "/:id",
  getConversationByIdValidators,
  handleValidationErrors,
  getConversationById,
);

router.post(
  "/",
  createConversationValidators,
  handleValidationErrors,
  createConversation,
);

router.post(
  "/groups",
  createGroupValidators,
  handleValidationErrors,
  createGroup,
);

// Renames a group; the only field a member can change.
router.patch(
  "/:id",
  renameGroupValidators,
  handleValidationErrors,
  renameGroup,
);

router.post(
  "/:id/members",
  addGroupMembersValidators,
  handleValidationErrors,
  addGroupMembers,
);

router.post(
  "/:id/leave",
  leaveGroupValidators,
  handleValidationErrors,
  leaveGroup,
);

router.delete(
  "/:id",
  deleteConversationValidators,
  handleValidationErrors,
  deleteConversation,
);

router.post(
  "/:id/unarchive",
  unarchiveConversationValidators,
  handleValidationErrors,
  unarchiveConversation,
);

// JSON for text only, or multipart with up to four "images" files and an
// optional "content" caption.
router.post(
  "/:id/messages",
  sendMessageRateLimit,
  conversationIdValidators,
  handleValidationErrors,
  requireConversationMember,
  messageImageUpload,
  addMessageToConversationValidators,
  handleValidationErrors,
  addMessageToConversation,
);

router.post(
  "/:id/messages/receipts",
  addMessageReceiptsValidators,
  handleValidationErrors,
  addMessageReceipts,
);

export default router;
