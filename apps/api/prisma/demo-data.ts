import type {
  SeedContact,
  SeedConversation,
  SeedGroup,
  SeedUser,
} from "./seed-data.ts";
import { DEMO_USERNAME } from "../src/demo/demo-config.ts";

// Pure builders for the public demo's people and conversations. Everyone is
// made up. People are referred to by their index in DEMO_PEOPLE.

const MINUTE_MS = 60_000;
const HOUR = 60;
const DAY = 24 * HOUR;

// .example is reserved, so these addresses can never belong to anyone.
const person = (
  firstName: string,
  lastName: string,
  username = `demo.${firstName.toLowerCase()}`,
): SeedUser => ({
  firstName,
  lastName,
  username,
  email: `${firstName.toLowerCase()}@messgr.example`,
});

// The first ones use the seed photos in order (seed-01, seed-02, …); the
// visitor comes last and shows initials.
const DEMO_PEOPLE: readonly SeedUser[] = [
  person("Maya", "Bennett"),
  person("Freya", "Lindqvist"),
  person("Nora", "Hughes"),
  person("Owen", "Clarke"),
  person("Elena", "Rossi"),
  person("Isla", "Murray"),
  person("Mateo", "Silva"),
  person("Demo", "Visitor", DEMO_USERNAME),
];
const [MAYA, FREYA, NORA, OWEN, ELENA, ISLA, MATEO, VISITOR] = [
  0, 1, 2, 3, 4, 5, 6, 7,
] as const;

// [sender, minutes before now, text], oldest first.
type Line = readonly [from: number, minutesAgo: number, text: string];

interface DirectChat {
  partner: number;
  lines: readonly Line[];
  // How many of the last messages the visitor hasn't read.
  unread: number;
}

interface GroupChat extends Omit<DirectChat, "partner"> {
  name: string | null;
  members: readonly number[];
}

const DIRECT_CHATS: readonly DirectChat[] = [
  {
    partner: MAYA,
    unread: 2,
    lines: [
      [MAYA, 34, "Welcome to messgr. 👋"],
      [
        VISITOR,
        31,
        "Thanks! What can I try here?",
      ],
      [
        MAYA,
        12,
        "Reply to a chat, start a group with your contacts, or archive a conversation. It's all real, apart from us.",
      ],
      [
        MAYA,
        11,
        "Nobody will write back, I'm afraid. We're only here to make the place look lived in.",
      ],
    ],
  },
  {
    partner: OWEN,
    unread: 0,
    lines: [
      [OWEN, 4 * HOUR, "Did the train get in on time?"],
      [VISITOR, 4 * HOUR - 6, "Two minutes early, if you can believe it"],
      [OWEN, 4 * HOUR - 9, "I can't. Screenshot or it didn't happen"],
      [VISITOR, 4 * HOUR - 15, "I'll get it framed for you"],
    ],
  },
  {
    partner: ELENA,
    unread: 1,
    lines: [
      [VISITOR, DAY + 5 * HOUR, "How did the presentation go?"],
      [
        ELENA,
        DAY + 2 * HOUR,
        "Really well! They asked loads of questions, and only one of them was about the font. Thank you for reading through it on Sunday, the new opening made all the difference.",
      ],
    ],
  },
  {
    partner: NORA,
    unread: 0,
    lines: [
      [NORA, 3 * DAY + 50, "I've finished the book you lent me"],
      [VISITOR, 3 * DAY + 41, "And?"],
      [NORA, 3 * DAY + 40, "I have questions about that ending"],
      [VISITOR, 3 * DAY + 33, "Everyone does. Bring it to book club"],
    ],
  },
  {
    partner: FREYA,
    unread: 0,
    lines: [
      [FREYA, 6 * DAY + 90, "Is the climbing wall open on Sundays?"],
      [VISITOR, 6 * DAY + 72, "Until six. I'm going this week if you fancy it"],
      [FREYA, 6 * DAY + 70, "Count me in"],
    ],
  },
];

const GROUP_CHATS: readonly GroupChat[] = [
  {
    name: "Weekend plans",
    members: [MAYA, FREYA, OWEN, MATEO, VISITOR],
    unread: 2,
    lines: [
      [OWEN, 3 * HOUR, "Coast path on Saturday? The forecast looks good"],
      [FREYA, 3 * HOUR - 8, "Yes! I'll bring lunch"],
      [VISITOR, 3 * HOUR - 20, "I'm in. What time are we setting off?"],
      [OWEN, 95, "Nine from the station, so we miss the crowds"],
      [MATEO, 88, "Nine in the morning? On a Saturday?"],
    ],
  },
  {
    // Unnamed, so it shows its members' names instead.
    name: null,
    members: [NORA, ELENA, ISLA, VISITOR],
    unread: 0,
    lines: [
      [ISLA, 2 * DAY + 140, "Next book: something short, please"],
      [NORA, 2 * DAY + 131, "Seconded. The last one was 700 pages"],
      [ELENA, 2 * DAY + 125, "I enjoyed all 700 of them"],
      [VISITOR, 2 * DAY + 118, "I'll make a shortlist of short ones"],
    ],
  },
];

function minutesBefore(now: Date, minutes: number): Date {
  return new Date(now.getTime() - minutes * MINUTE_MS);
}

function buildDirectChat(
  { partner, lines, unread }: DirectChat,
  now: Date,
): SeedConversation {
  return {
    pair: [partner, VISITOR],
    messages: lines.map(([senderIndex, minutesAgo, content], i) => ({
      senderIndex,
      content,
      createdAt: minutesBefore(now, minutesAgo),
      readAt:
        i < lines.length - unread ? minutesBefore(now, minutesAgo - 1) : null,
    })),
    unreadCounts: { [VISITOR]: unread },
  };
}

// The other members have read everything; the visitor hasn't read the last
// `unread` messages.
function buildGroupChat(
  { name, members, lines, unread }: GroupChat,
  now: Date,
): SeedGroup {
  return {
    name,
    memberIndexes: [...members],
    messages: lines.map(([senderIndex, minutesAgo, content], i) => ({
      senderIndex,
      content,
      createdAt: minutesBefore(now, minutesAgo),
      reads: members
        .filter(
          (member) =>
            member !== senderIndex &&
            (member !== VISITOR || i < lines.length - unread),
        )
        .map((userIndex) => ({
          userIndex,
          readAt: minutesBefore(now, minutesAgo - 1),
        })),
    })),
    unreadCounts: { [VISITOR]: unread },
  };
}

// Times are relative to `now`, so a fresh reset always looks recent.
function buildDemo(now: Date) {
  const contacts: SeedContact[] = DEMO_PEOPLE.flatMap((_person, index) =>
    index === VISITOR ? [] : [[VISITOR, index] as const],
  );
  return {
    people: DEMO_PEOPLE,
    conversations: DIRECT_CHATS.map((chat) => buildDirectChat(chat, now)),
    groups: GROUP_CHATS.map((chat) => buildGroupChat(chat, now)),
    contacts,
  };
}

export { DEMO_PEOPLE, VISITOR, buildDemo };
