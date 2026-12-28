# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository layout

npm workspaces monorepo (`apps/*`):

- `apps/api`: Express 5 REST API with Prisma 7 (PostgreSQL via `@prisma/adapter-pg`) and Passport (local + JWT). Runs TypeScript directly on Node (`node --watch ./src/server.ts`). There is no build step.
- `apps/web`: Vite + React 19 + Tailwind v4 frontend using react-router data mode (`src/app/routes.ts`).

## Commands

Run from the repo root:

```sh
npm run dev:api          # API dev server (watch mode), port from PORT in apps/api/.env
npm run dev:api:neon     # same, against the Neon branch in the root .env.local (may be production)
npm run dev:web          # Vite dev server
npm run build            # builds the web app (the API has no build step)
npm run test:api         # API test suite (vitest, run once)
npm run test:web         # web test suite (vitest + jsdom + RTL + MSW)
npm run seed -w apps/api # wipe the DB in DATABASE_URL and seed dev data (21 users, a conversation per pair)
npm run seed:demo -w apps/api      # create or reset the public demo; leaves other accounts alone
npm run seed:demo:neon -w apps/api # same, for the Neon branch in .env.local (may be production)

# Single test file / single test
npm test -w apps/api -- tests/message.test.ts
npm test -w apps/api -- tests/message.test.ts -t "delete message"

# Lint / build
(cd apps/api && npx eslint .)   # api has no lint script
npm run lint -w apps/web
npm run build -w apps/web       # tsc -b && vite build
```

Prisma: the config file is `apps/api/prisma7.config.ts`, which is not the default name, so pass `--config` explicitly. Run these from `apps/api`:

```sh
npx prisma generate --config prisma7.config.ts          # client output: apps/api/generated/prisma (gitignored)
npx prisma migrate dev --config prisma7.config.ts --name <name>
```

Neon: `neon env pull` writes `DATABASE_URL` (pooled, used by the app) and `DATABASE_URL_UNPOOLED` (direct, preferred by `prisma7.config.ts` for migrations) to the root `.env.local`. Only `dev:api:neon` and `npm run db:deploy:neon -w apps/api` load that file. Never put a Neon production URL in `apps/api/.env`: the tests and the seed TRUNCATE that database.

Import the generated client from `generated/prisma/client.ts`, not from `@prisma/client`.

## API architecture

Request flow: `server.ts` → `app.ts` (`createApp()` registers the Passport strategies, then mounts the routers under `/api/{auth,users,conversations,messages,contacts,avatars,message-images}`) → feature router → validators → `handleValidationErrors` → controller → repository → `prisma`.

Each feature folder (`src/user`, `src/conversation`, `src/message`) follows the same split:
- `*-routes.ts`: an express Router. Protected routers call `router.use(requireAuth)`. `POST /api/users` (signup) is the only public route besides login, so it is registered before `requireAuth`.
- `*-validators.ts`: arrays of express-validator chains. Params are sanitized with `.toInt()`.
- `*-controllers.ts`: read input via `matchedData(req)`, never `req.params`/`req.body` directly. They get the caller's identity with `getAuthenticatedUserAccountId(req)` and respond with the `ApiResponse<Data, Errors>` envelope (`{ success, data?, message?, errors? }`) from `src/types/api-types.ts`.
- `*-repository.ts`: the only layer that touches Prisma.
- Request and response types live in `src/types/<feature>-types.ts`.

Key conventions:
- **Identity is the `UserAccount` id, not the `User` id.** The JWT payload is `{ userAccountId }`, `req.user.id` is a `UserAccount.id`, and ownership checks (update/delete user, delete message) compare against it. `User` holds the profile, `UserAccount` holds the credentials, and they are 1:1.
- **Soft deletes.** Every model except `MessageReceipt`, `MessageImage` and `RateLimit` has `deletedAt`. Deletes set it rather than removing rows, and queries filter `deletedAt: null`. Ownership-scoped mutations use `updateMany({ where: { id, userAccountId, deletedAt: null } })` and treat `count === 0` as 404.
- Auth: `POST /api/auth/login` signs a 1h JWT and sets it as an httpOnly `token` cookie (it also returns it in the body). The JWT strategy accepts either the cookie or `Authorization: Bearer`.
- Errors: async controllers rely on Express 5 forwarding rejected promises to `errorHandler` (`src/middleware/error-middleware.ts`). That handler maps Prisma `P2002`→409 and `P2025`→404, passes through an error's `statusCode` (4xx messages only), and otherwise returns a generic 500. Throw `HttpError` (`src/lib/http-error.ts`) for a 4xx with a user-facing message.

Conversations and groups (`src/conversation/`):
- `Conversation.isGroup` separates groups from two-person conversations; `Conversation.name` is groups only (null shows the members' first names). Membership is `UserConversation`, one row per member with their own `unreadCount`, `isHidden` and `archivedAt`.
- Responses carry `isGroup`, `name` and `participants`: the caller's *other* current members, by first name (a two-person conversation has exactly one, a group may have none). Detail messages carry `sender` (so former members still render) and `readBy` (reader account ids, never the sender). `latestMessage.senderFirstName` names the sender in list previews.
- `POST /conversations` is get-or-create for two people and ignores groups they share (`isGroup: false` in the dedupe). `POST /conversations/groups` always creates a new group. Group routes (`group-controllers.ts`, `group-repository.ts`): `PATCH /:id` renames, `POST /:id/members` adds, `POST /:id/leave`. All are open to any member (no admins), answer 400 for a two-person conversation and 404 for a non-member.
- Group members must be the caller's live contacts (`findContactIds`). Limits are in `conversation-config.ts` (`MAX_GROUP_MEMBERS` 50 including the creator, name ≤ 100). Adding locks the conversation row (`FOR UPDATE`) so concurrent adds can't pass the cap; current members are skipped, former ones restored.
- Leaving sets the membership's `deletedAt`, which removes the group from the caller's list, archive and unread total and denies access; their messages stay. Sending raises `unreadCount` for every other current member, and the client no longer sends a `recipientId`.

Public demo (`src/demo/`):
- `POST /api/auth/demo` signs anyone in to the shared account named `DEMO_USERNAME` (404 until it's seeded). It has a random password nobody knows. `UserAccount.isDemo` marks it and the people it talks to, `req.user.isDemo` carries it, and only `/auth/me` returns it.
- **Demo and real accounts must never see or reach each other**, since anyone can use the demo. Any query that finds other users has to filter by the caller's `isDemo`: use `getReachableUser` for a target id (never `getUserByAccountId`, which has no such check), and see `findUserByEmail`. There is deliberately no route that lists users or returns one by id; people are found by exact email (`GET /api/users/lookup`). Groups are covered because members must be contacts.
- `forbidDemo` (after `requireAuth`) answers 403 on profile, password, photo and account changes and on multipart messages. Add it to any new route that would let one visitor spoil the account for the rest or publish files. Per-account rate limits count the demo per visitor IP.
- `demo-reset-repository.ts` (`resetDemo()`) sets it up or resets it in one transaction, and is safe on production: it only touches demo rows, and throws if a real account has a demo username or email, or is in a demo conversation. Content is in the pure `demo-data.ts`. `seed-writer.ts` and `seed-types.ts` are shared with the dev seed.
- **The demo resets itself on sign-in** (`openDemo()` → `resetDemoIfStale()`): when the last demo sign-in is over an hour old, so every session (`SESSION_MAX_AGE_MS`) has ended, or the last reset is over a day old. Both times are read from the demo accounts' `updatedAt` (`findDemoActivity`), so don't add anything else that updates those accounts. A row lock makes simultaneous sign-ins share one reset. A failed reset is logged and the visitor is signed in anyway. Only `npm run seed:demo` supplies photos; a reset on sign-in keeps them.
- Web: `DemoLogin` on the login page explains the wait after 4 s (`useIsSlow`). `user.isDemo` hides profile editing and image attaching, and the composer says that messages are shared.

Avatars (`src/avatar/`):
- `User.avatarKey` stores a provider-neutral storage key, never a URL: `avatars/seed-NN.{jpg,jpeg,png}` for seed photos and `avatars/user-{accountId}-{16-hex sha256}.{jpg,png}` for uploads. Responses expose only `avatarUrl` (via `toAvatarUrl()`, `null` = initials), which every user shape includes (`/auth/me`, signup and profile updates, lookup, contacts, conversation recipients). Shared select/mapper: `src/user/user-profile.ts`.
- File access goes through the `AvatarStorage` interface (`avatar-storage.ts`; `put`/`delete`/async `getUrl`), with a local adapter (disk under `apps/api/assets/`, override with `AVATAR_STORAGE_DIR`) and an S3 one. See Image storage.
- `PUT /api/users/:id/avatar` (multipart field `avatar`, own account only): multer caps it at 4 MB and JPEG/PNG MIME types. Then sharp checks the real format and that it's square, and re-encodes it at 320×320 (stripping metadata). The new file is stored, then `avatarKey` is updated, then the previous *upload* is deleted (seed files never are). `DELETE` on the same path clears it.
- `GET /api/avatars/:fileName` (local driver only) is deliberately **public**, like Discord and Slack avatars: upload URLs carry a content hash, so they can't be guessed. That way images load cross-site or from a CDN without the login cookie. It validates the name against `AVATAR_FILE_NAME_PATTERN` and sends `public, max-age=31536000, immutable`. Seed names (`seed-NN`) are guessable, which is fine for dev data. Private media uses signed, expiring URLs from `getUrl()` instead (see Message images).
- Uploads (`assets/avatars/user-*`) are gitignored; seed photos are supplied by hand and committed.

Message images (`src/message-image/`):
- A message has up to 4 `MessageImage` rows (`key`, `width`, `height`, `position`). `Message.content` is `""` when there is no caption. Limits are in `message-image-config.ts`; `apps/web/src/features/conversations/utils/validate-message-image.ts` mirrors them.
- `POST /conversations/:id/messages` takes JSON (text only) or multipart (`content` plus `images` files). Middleware order matters: `requireConversationMember` runs before the upload is parsed, and the content validators after it, because text is only optional when there are images. So a non-member gets 404 even with an invalid body.
- `processMessageImage` accepts JPEG, PNG and WebP up to 10 MB by their real format, and re-encodes to WebP at most 2048 px on the long side, stripping metadata. Images are processed one at a time to bound memory. They are stored before the message is written and deleted again if that fails.
- Detail messages carry `images: { id, url, width, height }[]`; `latestMessage` carries `imageCount`. Deleting a message hides its images but keeps the files, as with its text.
- `url` is signed (HMAC with a key derived from `JWT_SECRET`) and needs no login. Expiry is rounded to hourly windows, so a URL lasts 1–2 hours and is identical between requests within a window. Keep it that way: the web update check compares serialized responses, so a URL that changed per request would reload the page on every check. `GET /api/message-images/:fileName` (local driver only) answers 403 for a bad or expired signature. With S3 the URL is pre-signed for the private bucket, dated from the start of the window for the same reason.
- Files live in `assets/message-images/` (gitignored; override with `MESSAGE_IMAGE_STORAGE_DIR`). `tests/message-image.test.ts` points that at a temp dir.

Image storage (`src/storage/`):
- `STORAGE_DRIVER` picks `local` (default) or `s3` (any S3-compatible service, Supabase Storage recommended). `getStorageConfig()` reads the `S3_*` and `STORAGE_PUBLIC_URL` vars and reports every problem at once; `createApp()` calls it, so the API won't start half configured.
- Both drivers implement `FileStorage` (`put`/`delete`). `getAvatarStorage()` and `getMessageImageStorage()` add their own `getUrl()`.
- S3 uses two buckets: `S3_BUCKET` is public (avatars, served from `STORAGE_PUBLIC_URL`) and `S3_PRIVATE_BUCKET` is private (message images, pre-signed URLs). Never put message images in the public one; the config rejects using one bucket for both.
- With `s3`, `/api/avatars` and `/api/message-images` aren't mounted: the bucket serves the files. SDK checksums are off (`WHEN_REQUIRED`) because not every compatible service accepts them.
- `vitest.config.ts` pins `STORAGE_DRIVER=local`, so tests never touch a bucket set in `.env`. The S3 driver is tested with a fake client (`tests/s3-storage.test.ts`).
- The seed's file handling is in `prisma/seed-storage.ts`. With `s3` it copies the seed photos to the public bucket, and deletes only uploads the database referred to before the wipe.

Rate limiting (`src/rate-limit/`, library `rate-limiter-flexible`):
- Limits live in `rate-limit-config.ts`. They are fixed windows that start at a key's first request. A 429 goes through `HttpError` in the usual envelope, with `Retry-After` set.
- In memory (per process, reset on restart): global per IP (mounted after `cors` so 429s carry CORS headers, before body parsing), login attempts per IP, per account (`router.use(requireAuth, accountRateLimit)` on every protected router and `/auth/me`), send message, messages with images (multipart only, on top of send message), and avatar upload.
- In Postgres (table `rate_limits`, model `RateLimit`, via `RateLimiterPrisma`): signup per IP, and failed logins counted three ways (`login-rate-limit.ts`): username+IP, username, and IP. A failure that spends a counter's last point blocks it for `blockSeconds`. While any counter is blocked, login returns 429 *before* the password is checked. A success resets only username+IP.
- Keys: `toIpKey()` unwraps IPv4-mapped addresses and groups IPv6 by /64; usernames are lowercased.
- `TRUST_PROXY` env var: unset/`false`, or the number of proxy hops in front of the API. It sets `trust proxy`, so `req.ip` (and every per-IP limit) depends on it. `true` is rejected, since clients could then spoof `X-Forwarded-For`. `createApp({ trustProxy })` overrides it (tests use this to vary IPs).
- ESM with explicit `.ts` import extensions (`verbatimModuleSyntax`, `erasableSyntaxOnly`: no enums or parameter properties). ESLint uses typescript-eslint `strictTypeChecked` + `stylisticTypeChecked`. Prefix unused vars/args with `_`.

## API tests

`apps/api/tests/*.test.ts` use vitest + supertest against the exported `app`. **They run against the real database in `DATABASE_URL`**: `beforeEach` calls `resetDbTables()`, which TRUNCATEs every table, then reseeds fixed fixtures from `tests/helpers/database.ts`. Because of this, tests run serially (`--no-file-parallelism --no-isolate`). Never point `DATABASE_URL` at data you want to keep.

Fixtures: four users (`johndoe01`, `aishadoe01`, `phillipedoe01`, `janedoe01`, all with password `Testpassword01!`) map to account ids 1–4. Conversation 1 is between accounts 1↔2 and conversation 2 is between 1↔3. `populateGroupConversation()` (call it after the two-person fixtures) adds conversation 3, the group "Weekend plans" of accounts 1–3 with messages 5–6, and makes accounts 2–4 contacts of account 1; `tests/group-conversation.test.ts` covers groups. Auth helpers in `tests/helpers/auth.ts`:
- `createAuthenticatedAgent()`: logs in through the real endpoint (cookie).
- `createAuthenticatedAgentAs(userAccountId)`: signs a Bearer token directly.
- `createUnauthenticatedAgent()`: for 401 checks.

`resetDbTables()` also TRUNCATEs `rate_limits` and calls `resetRateLimiters()` (recreates the in-memory limiters), so every test starts with empty counters. Use `isoDateString()` / `anyString()` from `tests/helpers/types.ts` for timestamp and string matchers. Exact-match user assertions include `avatarUrl: null`. `tests/avatar.test.ts` points `AVATAR_STORAGE_DIR` at a temp dir and generates its images with sharp.

`prisma/populate.ts` (`npm run seed -w apps/api`) is a separate faker-based dev seed. It TRUNCATEs every table, then writes 21 users (password `Testpassword01!`) with a conversation between every pair, each with 1–5 messages at staggered times, plus four groups (one unnamed) with per-member read receipts, and each user's next eight users as contacts so groups can be started from the UI. User *n* (1-based) gets the photo `apps/api/assets/avatars/seed-NN.{jpg,jpeg,png}` when that file exists, and initials otherwise (it warns about missing files). It also deletes leftover `user-*` uploads, since account ids restart, and all message images. Generation lives in the pure `prisma/seed-data.ts` (unit-tested in `tests/seed-data.test.ts`); `populate.ts` only persists it. Running the API tests wipes seeded data, so re-seed afterwards.

## Web

- Feature-based layout under `src/`, with dependencies flowing `app → features → shared`:
  - `app/`: route config (`routes.ts`), the authenticated `AppLayout` + `Sidebar`, and the root `ErrorPage`.
  - `features/<name>/` (`auth`, `conversations`, `profile`): the feature's API service, loaders/actions, `types.ts`, and `components/`, `pages/`, `utils/` subfolders. Tests sit next to the file they cover.
  - `shared/`: domain-agnostic code: `api/` (HTTP client, `ApiResponse` envelope types, `api-errors.ts` incl. `isUnauthorizedError`, `api-url.ts` `toApiUrl()` for API-relative URLs such as avatars), generic `components/` (`FormField`, `FormError`, `UserAvatar`, which shows `avatarUrl` and falls back to initials) and `utils/`. Move code here only when it has no feature knowledge.
- Profile photos: while editing, `features/profile/components/EditableAvatar.tsx` adds a pencil button that opens `AvatarUploadDialog`. The flow is pick or drop a file (validated by `utils/validate-avatar-file.ts`), crop it (react-easy-crop, 1:1 round), then `utils/crop-image.ts` draws it onto a 320×320 canvas. `use-avatar-upload.ts` uploads it with progress and then revalidates the current user. Saving is independent of the profile form. Tests mock `react-easy-crop` and `cropImage` (jsdom has no canvas or image decoding), stub `URL.createObjectURL`, and check multipart bodies with `request.text()`, because undici's `formData()` rejects jsdom's `File`.
  - No barrel `index.ts` files; import files directly with their extension.
- Responsive layout is decided in JS from two media queries, so loaders, components and tests share one definition. Read them with `useMediaQuery` (`shared/hooks/use-media-query.ts`) or `matchesMediaQuery` (`shared/utils/media-query.ts`) for loaders:
  - `DESKTOP_QUERY` (`app/layout-queries.ts`, ≥1280px): the sidebar is a fixed column. Below it, `AppLayout` shows `MobileTopBar` (hamburger + logo), and the sidebar opens in `SidebarDrawer`, a modal `<dialog>` that closes on any navigation.
  - `SPLIT_VIEW_QUERY` (`features/conversations/split-view.ts`): desktop, or a landscape tablet (≥768px wide, ≥640px tall). There the list and viewer sit side by side. Otherwise (phones, portrait tablets) `/conversations` is the list screen, so the loader doesn't redirect to the newest conversation. An open conversation fills the screen with a back link and no top bar, and archiving returns to the list.
  - Icons come from `lucide-react`.
- Text is never smaller than 12px (`text-xs`). A `no-restricted-syntax` rule in `apps/web/eslint.config.js` rejects arbitrary sizes below that (`text-[11px]`, `text-[0.7rem]`).
- Tests: jsdom has no `matchMedia`, so `src/test/setup.ts` installs a fake from `src/test/media-query.ts`, which is reset to desktop after each test. Call `setViewport("mobile" | "tablet-landscape" | "desktop")` before rendering. Calling it after render simulates a resize or rotation.
- `src/shared/api/axios.ts` creates the axios instance (`baseURL` from `VITE_API_URL`, default `http://localhost:3000/api`; see `apps/web/.env.example`. `withCredentials: true` so the auth cookie is sent). `src/shared/api/client.ts` wraps it with typed `get/post/put/delete`.
- Cold starts: the hosted API sleeps when idle. `api.get` goes through `retryWhileWaking` (`shared/api/wake-retry.ts`), which retries network errors and 502–504 every 5 s for about 90 s, unless the device is offline. Other methods are never retried. After 4 s, `AppLoading` explains the wait (`shared/hooks/use-is-slow.ts`). In tests, mock every GET a page makes: an unmocked one counts as a network error, so it is retried instead of failing straight away.
- Loading UI: loaders block, so pending navigations show skeletons instead. `usePendingPathname()` (`shared/hooks/use-pending-pathname.ts`) returns the pathname of a link or redirect navigation once it has been loading for 150 ms. It ignores form submissions and same-path reloads. `app/PageOutlet.tsx` swaps the outlet for the destination page's skeleton (`*PageSkeleton.tsx`), and `MessagesPage` handles switching conversations itself, so the list stays. Skeletons are built from `shared/components/Skeleton.tsx`, `ListSkeleton.tsx` and `LoadingStatus.tsx` (a `role="status"` with a label, which tests query). First load shows `app/AppLoading.tsx` as the root `HydrateFallback`. In tests, `holdRequest(method, path)` from `src/test/server.ts` keeps a request pending until you call its release function.
- Live updates go through `useUpdateCheck` (`shared/hooks/use-update-check.ts`). It checks every `UPDATE_CHECK_INTERVAL_MS` (30 s, `features/conversations/update-check-config.ts`) while the tab is visible, again when the tab becomes visible, and on demand. A check fetches only what it needs to compare and calls `revalidate()` only when something differs. So a check with no change has no loader side effects (read receipts), and a failed one never reaches the error page. Errors the loaders handle (401, and 404 for a conversation) revalidate so the loader redirects. Two users:
  - `useConversationUpdates` (called by `MessagesPage`) compares the list and the open conversation (`utils/has-conversation-updates.ts`). It also backs the "Tap to refresh" footer pinned under `ConversationList`, which shows an error toast when the check fails.
  - `useUnreadCountUpdates` (called by `AppLayout`) compares the sidebar's unread total on every other page. It is off on the messages page, whose total comes from the list.
  - `MessageList` follows new messages only when the user is near the bottom or sent the message.
  - Tests (`pages/ConversationUpdates.test.tsx`, `use-unread-count-updates.test.tsx`) fake only `setInterval`, through `src/test/fake-interval.ts`: `fakeIntervals()` keeps the faked clock moving so `findBy`/`waitFor` can still poll, and `waitForInterval()` must run before advancing time, because content can appear before the interval starts. jsdom also reports `document.hidden` as true until it is stubbed.
- Toasts (Sonner): `shared/components/Toaster.tsx` is mounted once in `app/RootLayout.tsx` (the root route's Component), so a toast survives moving between `/login` and the app. Show one with `showSuccessToast` / `showErrorToast` from `shared/utils/toast.ts`; they are plain functions, so route actions call them directly. That matters when the triggering row unmounts on success (remove contact, unarchive). Use them for outcomes that aren't otherwise visible: archive/unarchive, add/remove contact, leaving a group, profile and photo saves, logout; and for failures of row/header actions. Errors raised inside a modal `<dialog>` (forms, add contact, new conversation, group details, avatar, and logout, whose sidebar is a modal drawer below desktop) stay inline as `FormError`, because the dialog's top layer would cover and inert a toast. Tests find toasts with `findToast(text)` from `src/test/toasts.ts`.
- Sending messages: `useSendMessage` (`features/conversations/use-send-message.ts`) posts and then revalidates. It is a hook rather than a route action because an action can't report upload progress. A failure shows inline in the composer, or as a toast if the user has left the conversation. `ConversationViewer` owns it along with `useImageAttachments` (the chosen files and their previews) and is the drop area (`shared/hooks/use-file-drop.ts`, also used by the avatar dropzone).
- Message images: `MessageImages` renders the grid, sized from `width`/`height` so loading images doesn't move the scroll position, and opens `ImageViewerDialog`. Identify an image by `id`, never by `url`, which changes hourly. Tests are in `pages/ImageMessages.test.tsx`.
- Group chats: `NewConversationDialog` is a multi-select picker (email search + saved contacts, `RecipientOption` toggles with `aria-pressed`, `SelectedRecipients` chips). One person starts or opens a two-person conversation; two or more reveal the group name field and "Create group" (`StartConversationForm`). Both post repeated `recipientId` fields to `NEW_CONVERSATION_PATH`, whose action picks `createConversation` or `createGroup` by count. Groups are contacts-only, so a selected non-contact blocks Create group with a note. In a group, `ConversationHeader` shows "N members" and a Group details button opening `GroupDetailsDialog` (rename, members, add members via `SavedContactList` with `excludeIds`, and leave with inline confirmation). Members who aren't the caller's contacts get an Add contact button (`AddMemberContactButton`), which stays as "Added" after success so focus isn't lost and shows failures inline. The messages loader exposes `contactIds` (all the caller's contact ids) for this and for the two-person header's Add contact. Its resource routes are `RENAME_GROUP_PATH`, `GROUP_MEMBERS_PATH`, `GROUP_MEMBER_CONTACT_PATH` and `LEAVE_GROUP_PATH`. Display helpers: `utils/conversation-title.ts` (name, else full name or "Aisha, Phillipe, Jane +2") and `utils/read-label.ts` ("Read" for two people, "1/5 read" over current members for groups). Test data builders live in `features/conversations/test-fixtures.ts`.
- Auth gating: the JWT cookie is httpOnly, so the client asks `GET /api/auth/me`. Route loaders in `src/features/auth/loaders.ts` redirect: `/` needs a user (else `/login`), `/login` is guest-only (else `/`). `getCurrentUser()` maps 401/404 to `null` and rethrows anything else to the route `ErrorBoundary`.
- The API enables CORS for `CLIENT_ORIGIN` with credentials; the Vite dev origin must match it.
- Tests: `src/**/*.test.ts(x)`, MSW handlers per test on `server` from `src/test/server.ts`, and `renderRoute(path)` from `src/test/render-route.tsx` (memory router with the real route config). `src/test/setup.ts` switches axios to the fetch adapter because jsdom's XHR enforces CORS against the mocked API.

## Deployment

Steps are in the README. `render.yaml` defines the API on Render (free plan), with Postgres on Neon, images in Supabase Storage and the web app on Cloudflare Pages. The build runs `db:deploy` (Prisma generate + `migrate deploy`), so pushed migrations reach production on the next deploy. The web app and API must be subdomains of one domain, because the login cookie is `sameSite: "lax"`.

## Git

Use Conventional Commits scoped by app: `feat(api): …`, `fix(web): …`, `chore(web): …`, `refactor(api): …`, `test(api): …`.
