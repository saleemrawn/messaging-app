import type { Request, Response } from "express";
import { matchedData, type ValidationError } from "express-validator";
import type { ApiResponse } from "../types/api-types.ts";
import type {
  AddGroupMembersReqBody,
  AddGroupMembersValidatedReq,
  CreateGroupReqBody,
  CreateGroupResBody,
  CreateGroupValidatedReq,
  GroupReqParams,
  GroupResBody,
  LeaveGroupValidatedReq,
  RenameGroupReqBody,
  RenameGroupValidatedReq,
} from "../types/conversation-types.ts";
import type { UserAccount } from "../../generated/prisma/client.ts";
import { getAuthenticatedUserAccountId } from "../auth/auth-helpers.ts";
import * as groupRepository from "./group-repository.ts";
import * as contactRepository from "../contact/contact-repository.ts";
import { MAX_GROUP_MEMBERS } from "./conversation-config.ts";

type GroupResponse = Response<ApiResponse<GroupResBody, ValidationError[]>>;

const CONVERSATION_NOT_FOUND = {
  success: false,
  message: "Conversation not found",
} as const;

const NOT_A_GROUP = {
  success: false,
  message: "This conversation isn't a group",
} as const;

const NOT_CONTACTS = {
  success: false,
  message: "You can only add your contacts to a group",
} as const;

const GROUP_FULL = {
  success: false,
  message: `Groups can have at most ${String(MAX_GROUP_MEMBERS)} members`,
} as const;

// A blank name means unnamed.
const toGroupName = (name: string | null | undefined): string | null =>
  name === "" ? null : (name ?? null);

const areAllContacts = async (
  userAccountId: UserAccount["id"],
  memberIds: UserAccount["id"][],
): Promise<boolean> => {
  const contactIds = await contactRepository.findContactIds(
    userAccountId,
    memberIds,
  );
  return memberIds.every((id) => contactIds.has(id));
};

// 404 unless the caller is a current member, 400 unless it's a group. True
// when the request may go ahead.
const requireGroupMembership = async (
  conversationId: number,
  userAccountId: UserAccount["id"],
  res: GroupResponse,
): Promise<boolean> => {
  const conversation = await groupRepository.findMemberConversation(
    conversationId,
    userAccountId,
  );
  if (!conversation) {
    res.status(404).json(CONVERSATION_NOT_FOUND);
    return false;
  }
  if (!conversation.isGroup) {
    res.status(400).json(NOT_A_GROUP);
    return false;
  }
  return true;
};

// Always creates a new group of the caller and their chosen contacts.
const createGroup = async (
  req: Request<object, object, CreateGroupReqBody, object>,
  res: Response<ApiResponse<CreateGroupResBody, ValidationError[]>>,
) => {
  const { memberIds, name, content }: CreateGroupValidatedReq =
    matchedData(req);
  const creatorId = getAuthenticatedUserAccountId(req);

  if (memberIds.includes(creatorId)) {
    res.status(400).json({
      success: false,
      message: "You're already in the group; choose other members",
    });
    return;
  }

  if (!(await areAllContacts(creatorId, memberIds))) {
    res.status(400).json(NOT_CONTACTS);
    return;
  }

  const { id } = await groupRepository.createGroupConversation({
    creatorId,
    memberIds,
    name: toGroupName(name),
    content,
  });

  res.status(201).json({ success: true, data: { id } });
};

// Any member can rename the group; a null or blank name clears it.
const renameGroup = async (
  req: Request<GroupReqParams, object, RenameGroupReqBody, object>,
  res: GroupResponse,
) => {
  const { id, name }: RenameGroupValidatedReq = matchedData(req);
  const userAccountId = getAuthenticatedUserAccountId(req);

  if (!(await requireGroupMembership(id, userAccountId, res))) return;

  if (!(await groupRepository.renameGroup(id, toGroupName(name)))) {
    res.status(404).json(CONVERSATION_NOT_FOUND);
    return;
  }

  res.status(200).json({ success: true, data: { id } });
};

// Any member can add their contacts. People already in the group are skipped,
// so repeating a request is harmless.
const addGroupMembers = async (
  req: Request<GroupReqParams, object, AddGroupMembersReqBody, object>,
  res: GroupResponse,
) => {
  const { id, memberIds }: AddGroupMembersValidatedReq = matchedData(req);
  const userAccountId = getAuthenticatedUserAccountId(req);

  if (!(await requireGroupMembership(id, userAccountId, res))) return;

  const others = memberIds.filter((memberId) => memberId !== userAccountId);
  if (!(await areAllContacts(userAccountId, others))) {
    res.status(400).json(NOT_CONTACTS);
    return;
  }

  const result = await groupRepository.addGroupMembers(id, others);
  if (!result.ok) {
    res.status(400).json(GROUP_FULL);
    return;
  }

  res.status(200).json({ success: true, data: { id } });
};

const leaveGroup = async (
  req: Request<GroupReqParams, object, object, object>,
  res: GroupResponse,
) => {
  const { id }: LeaveGroupValidatedReq = matchedData(req);
  const userAccountId = getAuthenticatedUserAccountId(req);

  if (!(await requireGroupMembership(id, userAccountId, res))) return;

  if (!(await groupRepository.leaveGroup(id, userAccountId))) {
    res.status(404).json(CONVERSATION_NOT_FOUND);
    return;
  }

  res.status(200).json({ success: true, data: { id } });
};

export { createGroup, renameGroup, addGroupMembers, leaveGroup };
