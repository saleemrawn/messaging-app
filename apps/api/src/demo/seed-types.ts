// The shape of built seed data, shared by the demo and the dev seed (prisma/).
// Users are referred to by their index in the built users array.

type Pair = readonly [number, number];

interface SeedUser {
  firstName: string;
  lastName: string;
  email: string;
  username: string;
}

interface SeedMessage {
  senderIndex: number;
  content: string;
  createdAt: Date;
  // When the other participant read it; null while unread.
  readAt: Date | null;
}

interface SeedConversation {
  pair: Pair;
  messages: SeedMessage[];
  // Keyed by user index.
  unreadCounts: Record<number, number>;
}

interface SeedGroupMessage {
  senderIndex: number;
  content: string;
  createdAt: Date;
  // Who has read it, never including the sender.
  reads: { userIndex: number; readAt: Date }[];
}

interface SeedGroup {
  name: string | null;
  memberIndexes: number[];
  messages: SeedGroupMessage[];
  // Keyed by user index.
  unreadCounts: Record<number, number>;
}

// [owner, contact] user indexes; one-way, like the Contact model.
type SeedContact = readonly [number, number];

export type {
  Pair,
  SeedUser,
  SeedMessage,
  SeedConversation,
  SeedGroup,
  SeedGroupMessage,
  SeedContact,
};
