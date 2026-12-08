import { body, param } from "express-validator";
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

// A factory because validation chains are mutable: .optional() on a shared
// chain would make it optional everywhere it's used.
const buildContentValidator = () =>
  body("content")
    .trim()
    .notEmpty()
    .withMessage("Message required")
    .isLength({ min: 1, max: 5000 })
    .withMessage("Message must be between 1 and 5,000 characters");

const contentValidator = buildContentValidator();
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

const addMessageToConversationValidators = [
  conversationIdValidator,
  contentValidator,
];

export {
  createGroupValidators,
  renameGroupValidators,
  addGroupMembersValidators,
  leaveGroupValidators,
  getConversationByIdValidators,
  deleteConversationValidators,
  createConversationValidators,
  addMessageToConversationValidators,
  addMessageReceiptsValidators,
  unarchiveConversationValidators,
};
