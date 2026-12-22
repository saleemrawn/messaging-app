import {
  body,
  param,
  type Meta,
  type ValidationChain,
} from "express-validator";
import { getUploadedImages } from "../message-image/message-image-upload-middleware.ts";
import {
  MAX_GROUP_MEMBERS,
  MAX_GROUP_NAME_LENGTH,
} from "./conversation-config.ts";

const intBodyValidator = (field: string) => {
  return body(field)
    .trim()
    .notEmpty()
    .withMessage(`${field} is required`)
    .isInt()
    .withMessage(`Invalid ${field}, expected number`)
    .toInt();
};

const recipientIdValidator = intBodyValidator("recipientId");

const conversationIdValidator = param("id")
  .trim()
  .notEmpty()
  .withMessage("Conversation ID is required")
  .isInt()
  .withMessage("Invalid conversation ID, expected number")
  .toInt();

const MAX_CONTENT_LENGTH = 5000;
const CONTENT_LENGTH_MESSAGE =
  "Message must be between 1 and 5,000 characters";

// A factory because validation chains are mutable: .optional() on a shared
// chain would make it optional everywhere it's used.
const buildContentValidator = (chain: ValidationChain = body("content")) =>
  chain
    .trim()
    .notEmpty()
    .withMessage("Message required")
    .isLength({ min: 1, max: MAX_CONTENT_LENGTH })
    .withMessage(CONTENT_LENGTH_MESSAGE);

const hasImages = (_value: unknown, { req }: Meta): boolean =>
  getUploadedImages(req).length > 0;
const hasNoImages = (value: unknown, meta: Meta): boolean =>
  !hasImages(value, meta);

// Text is required unless the message has images, where it's a caption.
const messageContentValidators = [
  buildContentValidator(body("content").if(hasNoImages)),
  body("content")
    .if(hasImages)
    .trim()
    .isLength({ max: MAX_CONTENT_LENGTH })
    .withMessage(CONTENT_LENGTH_MESSAGE),
];
// A new conversation may start empty; content that is given is still checked.
const optionalContentValidator = buildContentValidator().optional();

const getConversationByIdValidators = [conversationIdValidator];
const deleteConversationValidators = [conversationIdValidator];
const addMessageReceiptsValidators = [conversationIdValidator];
const unarchiveConversationValidators = [conversationIdValidator];

// Everyone but the creator, who is always a member.
const MIN_NEW_GROUP_MEMBERS = 2;
const MAX_NEW_GROUP_MEMBERS = MAX_GROUP_MEMBERS - 1;

const hasNoDuplicates = (values: unknown[]): boolean =>
  new Set(values.map(String)).size === values.length;

const buildMemberIdsValidators = (min: number, max: number) => [
  body("memberIds")
    .isArray({ min, max })
    .withMessage(`Choose between ${String(min)} and ${String(max)} members`)
    .bail()
    .custom(hasNoDuplicates)
    .withMessage("Each member can only be added once"),
  body("memberIds.*")
    .isInt({ min: 1 })
    .withMessage("Invalid member ID, expected number")
    .toInt(),
];

// Optional, and null or blank means unnamed.
const buildGroupNameValidator = () =>
  body("name")
    .optional({ values: "null" })
    .isString()
    .withMessage("Group name must be text")
    .trim()
    .isLength({ max: MAX_GROUP_NAME_LENGTH })
    .withMessage(
      `Group name must be at most ${String(MAX_GROUP_NAME_LENGTH)} characters`,
    );

const createGroupValidators = [
  ...buildMemberIdsValidators(MIN_NEW_GROUP_MEMBERS, MAX_NEW_GROUP_MEMBERS),
  buildGroupNameValidator(),
  optionalContentValidator,
];

const renameGroupValidators = [
  conversationIdValidator,
  // Required, so a request that forgets the name can't clear it by accident.
  body("name")
    .custom((value: unknown) => value === null || typeof value === "string")
    .withMessage("Group name is required (null clears it)"),
  buildGroupNameValidator(),
];

const addGroupMembersValidators = [
  conversationIdValidator,
  ...buildMemberIdsValidators(1, MAX_NEW_GROUP_MEMBERS),
];

const leaveGroupValidators = [conversationIdValidator];

const createConversationValidators = [
  optionalContentValidator,
  recipientIdValidator,
];

// Checked before the upload is parsed; the content only exists after it.
const conversationIdValidators = [conversationIdValidator];
const addMessageToConversationValidators = messageContentValidators;

export {
  createGroupValidators,
  renameGroupValidators,
  addGroupMembersValidators,
  leaveGroupValidators,
  getConversationByIdValidators,
  deleteConversationValidators,
  createConversationValidators,
  conversationIdValidators,
  addMessageToConversationValidators,
  addMessageReceiptsValidators,
  unarchiveConversationValidators,
};
