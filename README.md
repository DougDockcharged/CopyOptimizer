# CopyOptimizer

AI-powered Amazon listing copywriter. Snap a product photo, answer 1-2 questions, get a 100/100 SEO-optimized listing — title, 7 bullets, full description, and backend search terms — ready to paste into Seller Central.

Sibling to [ShotOptimizer](https://github.com/DougDockcharged/listing-image-agent), which handles the image side.

## What it does

- **Photo-first intake.** Upload one product shot. Claude vision reads it and extracts product name, customer problem, unique solution, target audience, use case, compatibility, and key features. User confirms and edits inline.
- **Skip-the-questions chat.** Only fields the photo couldn't answer get asked — usually just brand name and keywords. Down from 10 questions to 2.
- **Auto-suggested keywords.** AI proposes a keyword set as a one-click chip if the user has none.
- **Full listing generation.** Claude writes title (≤200 chars), 7 high-converting bullets (≤255 chars each), long description with specs block, and backend search terms.
- **Semantic Bank tracking.** Shows which keywords landed in the final copy.
- **Lead capture.** Email gate after the listing renders saves leads to Neon Postgres.

## Stack

- **Frontend:** Vite + React 19 + TypeScript + Tailwind 4
- **AI:** Anthropic Claude Haiku 4.5 (vision + text)
- **Server:** Express (serves built app + `/api/save-lead` + `/api/get-leads`)
- **Database:** Neon Postgres (`@neondatabase/serverless`)
- **Tunneling for demos:** Cloudflare Quick Tunnels (`cloudflared tunnel --url http://localhost:3000`)

## Run locally

```bash
npm install
cp .env.local.example .env.local   # then fill in your keys
npm run build
npm run serve                       # http://localhost:3000
```

### Required env vars

Put these in `.env.local`:

```
VITE_ANTHROPIC_API_KEY=sk-ant-...
ADMIN_PASSWORD=...                  # protects /secret-admin-portal
DATABASE_URL=postgresql://...       # Neon Postgres connection string
```

## Share a demo via Cloudflare tunnel

```bash
npm run serve     # in one terminal
npm run tunnel    # in another — prints a https://*.trycloudflare.com URL
```

The tunnel URL is randomized per run and lives only as long as the process.

## Admin

`/secret-admin-portal` shows all captured leads as JSON. Requires the `ADMIN_PASSWORD` env var.

## Project structure

```
src/
  App.tsx                     # main app, chat flow, listing render
  AdminPage.tsx               # lead viewer
  components/
    IntakePhotoStep.tsx       # photo-first intake (vision extraction + confirm screen)
    Logo.tsx
  lib/
    anthropic.ts              # vision extraction + concierge prompt + listing generation
    utils.ts                  # keyword parser
    firebase.ts               # lead save client
api/
  save-lead.js                # POST: persist lead to Neon
  get-leads.js                # POST: list leads (admin-password gated)
server.js                     # Express server: serves dist/ + mounts /api routes
```
