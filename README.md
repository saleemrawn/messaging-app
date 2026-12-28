# Messaging App

A messaging app with one-to-one and group chats, photo messages and a demo account you can try without signing up. Built with an Express REST API and PostgreSQL, alongside a React frontend.

**Live site:** https://messgr.saleemrawn.com

## Getting started

### Prerequisites

- Node.js 22.18 or later, which can run `.ts` files without a build step
- A PostgreSQL database

### 1. Install dependencies

```sh
git clone https://github.com/saleemrawn/messaging-app.git
cd messaging-app
npm install
```

### 2. Configure the API

Create `apps/api/.env`:

```sh
PORT=3000
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/messaging_app
JWT_SECRET=replace-with-a-long-random-string
CLIENT_ORIGIN=http://localhost:5173
# Optional: where profile photos are stored (defaults to apps/api/assets)
# AVATAR_STORAGE_DIR=
# Optional: where images sent in messages are stored (defaults to apps/api/assets)
# MESSAGE_IMAGE_STORAGE_DIR=
```

`CLIENT_ORIGIN` must match the URL the web app runs on, because the API only allows CORS requests with credentials from that origin.

#### Storing images in S3

Images are kept on local disk by default. To use S3-compatible storage such as Supabase Storage, create two buckets and add this to `apps/api/.env`:

- a **public** bucket for profile photos
- a **private** bucket for images sent in messages, which the API shares through links that expire

```sh
STORAGE_DRIVER=s3
S3_ENDPOINT=https://<PROJECT_REF>.storage.supabase.co/storage/v1/s3
S3_REGION=<PROJECT_REGION>
S3_FORCE_PATH_STYLE=true
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=
S3_BUCKET=<PUBLIC_BUCKET>
S3_PRIVATE_BUCKET=<PRIVATE_BUCKET>
# The public bucket's URL
STORAGE_PUBLIC_URL=https://<PROJECT_REF>.supabase.co/storage/v1/object/public/<PUBLIC_BUCKET>
```

On Supabase, the endpoint, region and access keys are under Storage > S3 Configuration. The keys can reach every bucket in the project, so keep them on the server. `S3_REGION` defaults to `auto` and `S3_FORCE_PATH_STYLE` to `false`, which suit other services.

Switching doesn't move images that are already stored. In development, run the seed again. Use separate buckets for each environment.

### 3. Configure the web app

```sh
cp apps/web/.env.example apps/web/.env
```

`VITE_API_URL` defaults to `http://localhost:3000/api`. Change it if you use a different `PORT`.

### 4. Set up the database

The Prisma config file has a non-default name, so pass it with `--config`. Run these from `apps/api`:

```sh
cd apps/api
npx prisma generate --config prisma7.config.ts
npx prisma migrate dev --config prisma7.config.ts
```

To fill the database with sample data, run this from the repo root:

```sh
npm run seed -w apps/api
```

Every seeded user has the password `Testpassword01!`.

To make the "Try the demo" button on the login page work, run `npm run seed:demo -w apps/api`. See [Demo account](#5-demo-account).

### 5. Run the app

In two terminals from the repo root:

```sh
npm run dev:api
npm run dev:web
```

### Use the Neon database

The API uses the database in `apps/api/.env` unless you ask for Neon. With the [Neon CLI](https://neon.com/docs/cli) installed, run these from the repo root:

```sh
neon link                            # once: choose the project and branch
neon env pull                        # writes the branch's connection strings to .env.local
npm run db:deploy:neon -w apps/api   # apply migrations
npm run dev:api:neon
```

`.env.local` holds two connection strings: the API uses the pooled `DATABASE_URL`, and migrations use the direct `DATABASE_URL_UNPOOLED`. `neon.ts` declares which Neon services the project uses, and `neon deploy` applies it.

If the linked branch is `production`, these commands work on live data. Never copy its URL into `apps/api/.env`: the tests and the seed script empty that database.

## Testing

```sh
npm run test:api
npm run test:web
```

The API tests run against the database in `DATABASE_URL` and empty every table before each test. Don't point it at data you want to keep, and re-seed after running them.

## Build

To lint and build:

```sh
(cd apps/api && npx eslint .)
npm run lint -w apps/web
npm run build -w apps/web
```

## Deployment

The API runs on [Render](https://render.com), the database on [Neon](https://neon.com), images on [Supabase Storage](https://supabase.com/storage) and the web app on [Cloudflare Pages](https://pages.cloudflare.com). All four have a free plan. `.node-version` sets the Node.js version for both hosts.

The login cookie is only sent when the web app and the API share a parent domain. `pages.dev` and `onrender.com` addresses won't work together, so give each a subdomain of one domain. This setup uses `messgr.saleemrawn.com` for the web app and `messgr-api.saleemrawn.com` for the API. To use others, change `domains` and `CLIENT_ORIGIN` in `render.yaml`.

### 1. Database (Neon)

Create a project in AWS London (`eu-west-2`). The API runs in Frankfurt (`region` in `render.yaml`). Copy the **direct** connection string (turn connection pooling off), because Prisma migrations can't run through the pooler.

### 2. Images (Supabase Storage)

Create the public and private buckets described in [Storing images in S3](#storing-images-in-s3). If their names or region differ from the ones in `render.yaml`, change them there.

A free Supabase project pauses after about a week of low activity, and images don't load until you restore it from the dashboard.

### 3. API (Render)

Create a Blueprint from this repository. It reads `render.yaml`, generates `JWT_SECRET` and asks for:

- `DATABASE_URL`: the Neon connection string.
- `S3_ENDPOINT`, `STORAGE_PUBLIC_URL`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`: see [Storing images in S3](#storing-images-in-s3).

Then add the DNS record Render shows for the API's domain. Every deploy applies new migrations. The seed script refuses to run in production, so the site starts with no accounts. To give visitors something to look at, set up the [demo account](#5-demo-account).

`TRUST_PROXY` is the number of proxies in front of the API. It lets the rate limits see each visitor's own address. If it is too low, visitors share a limit. If it is too high, a visitor can dodge the limits by faking `X-Forwarded-For`.

### 4. Web app (Cloudflare Pages)

Create a Pages project from this repository, then add the web app's domain under Custom domains:

| Setting | Value |
| --- | --- |
| Framework preset | None |
| Build command | `npm run build -w apps/web` |
| Build output directory | `apps/web/dist` |
| Root directory | leave empty |
| Environment variable | `VITE_API_URL` = `https://messgr-api.saleemrawn.com/api` |

`VITE_API_URL` is built into the app, so redeploy after changing it. Logging in only works on the custom domain: the API's CORS rule blocks `pages.dev` addresses, including preview deployments.

### 5. Demo account

The login page's "Try the demo" button signs visitors in to a shared account with sample conversations. Once the API is deployed, create it from your machine:

```sh
npm run seed:demo:neon -w apps/api
```

This uses the Neon branch in `.env.local` (see [Use the Neon database](#use-the-neon-database)) and copies the demo's photos to the public bucket in `apps/api/.env`.

After that, the demo clears what visitors have left by itself. It resets when someone opens it more than an hour after the last visitor did, or once a day if it's busier than that. This adds a few seconds to that sign-in.

Run the command again to reset it by hand, or after changing the demo's people, photos or conversations. It only changes demo accounts, and stops without changing anything if a real account has one of the demo's usernames or emails.

Demo and real accounts can't see or message each other. The demo account can't send images, or change its profile, password or photo.

### Cold starts

The free API sleeps after 15 minutes without traffic and takes about a minute to wake up. Meanwhile, the web app retries its GET requests and tells the visitor why they are waiting.
