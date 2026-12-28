import { SESSION_MAX_AGE_MS } from "../auth/session-config.ts";

// The account POST /api/auth/demo signs visitors in to. The people it talks to
// are demo accounts too, but nobody can sign in as them.
const DEMO_USERNAME = "demo";

const MINUTE_MS = 60_000;

// Once this long has passed since the last demo sign-in, every visitor's
// session is over, so a reset interrupts nobody. The extra minute covers the
// time between recording a sign-in and signing its token.
const DEMO_IDLE_MS = SESSION_MAX_AGE_MS + MINUTE_MS;

// A demo that's never idle is still reset this often.
const DEMO_MAX_AGE_MS = 24 * 60 * MINUTE_MS;

export { DEMO_USERNAME, DEMO_IDLE_MS, DEMO_MAX_AGE_MS };
