import { describe, expect, test } from "vitest";
import type { ConversationDetailParticipant } from "../types.ts";
import { getReadLabel } from "./read-label.ts";

const member = (id: number): ConversationDetailParticipant => ({
  id,
  firstName: `Member${String(id)}`,
  lastName: "Doe",
  email: `member${String(id)}@email.com`,
  avatarUrl: null,
});

const direct = { isGroup: false, participants: [member(2)] };
const group = {
  isGroup: true,
  participants: [member(2), member(3), member(4)],
};

describe("getReadLabel", () => {
  test("says Read once the other person has read a two-person message", () => {
    expect(getReadLabel({ readBy: [2] }, direct)).toEqual({
      text: "Read",
      description: "Read",
    });
  });

  test("shows nothing for an unread two-person message", () => {
    expect(getReadLabel({ readBy: [] }, direct)).toBeNull();
  });

  test.each([
    [[], "0/3 read", "Read by 0 of 3 members"],
    [[3], "1/3 read", "Read by 1 of 3 members"],
    [[2, 3, 4], "3/3 read", "Read by 3 of 3 members"],
  ])("counts the group members in %j", (readBy, text, description) => {
    expect(getReadLabel({ readBy }, group)).toEqual({ text, description });
  });

  test("doesn't count readers who have left the group", () => {
    expect(getReadLabel({ readBy: [3, 9] }, group)?.text).toBe("1/3 read");
  });

  test("uses the singular for a single other member", () => {
    expect(
      getReadLabel(
        { readBy: [2] },
        { isGroup: true, participants: [member(2)] },
      )?.description,
    ).toBe("Read by 1 of 1 member");
  });

  test("shows nothing in a group with no one else left", () => {
    expect(
      getReadLabel({ readBy: [] }, { isGroup: true, participants: [] }),
    ).toBeNull();
  });
});
