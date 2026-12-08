import { describe, expect, test } from "vitest";
import type { ConversationParticipant } from "../types.ts";
import { getConversationTitle } from "./conversation-title.ts";

const person = (id: number, firstName: string): ConversationParticipant => ({
  id,
  firstName,
  lastName: "Doe",
  avatarUrl: null,
});

const aisha = person(2, "Aisha");
const phillipe = person(3, "Phillipe");
const jane = person(4, "Jane");
const omar = person(5, "Omar");
const lina = person(6, "Lina");

describe("getConversationTitle", () => {
  test("uses the other person's full name for a two-person conversation", () => {
    expect(
      getConversationTitle({
        isGroup: false,
        name: null,
        participants: [aisha],
      }),
    ).toBe("Aisha Doe");
  });

  test("uses a group's name when it has one", () => {
    expect(
      getConversationTitle({
        isGroup: true,
        name: "Weekend plans",
        participants: [aisha, phillipe],
      }),
    ).toBe("Weekend plans");
  });

  test("lists an unnamed group's first names", () => {
    expect(
      getConversationTitle({
        isGroup: true,
        name: null,
        participants: [aisha, phillipe, jane],
      }),
    ).toBe("Aisha, Phillipe, Jane");
  });

  test("summarises members past the third", () => {
    expect(
      getConversationTitle({
        isGroup: true,
        name: null,
        participants: [aisha, phillipe, jane, omar, lina],
      }),
    ).toBe("Aisha, Phillipe, Jane +2");
  });

  test("calls a group with no one else left an empty group", () => {
    expect(
      getConversationTitle({ isGroup: true, name: null, participants: [] }),
    ).toBe("Empty group");
  });
});
