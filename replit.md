# Gemini WhatsApp Bot

An interactive local Python bot that reads WhatsApp Web messages after a QR login, asks Gemini for live-search-aware replies in the user's writing style, and sends them back through the browser.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string
- `uv run main.py` — start the WhatsApp Web + Gemini bot
- Copy `.env.example` to `.env` only for local non-secret settings; `GEMINI_API_KEY` is a secure secret

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)
- Python bot: Playwright, Google GenAI SDK, qrcode, python-dotenv

## Where things live

- `main.py` — persistent WhatsApp Web session, QR output, unread-chat polling, Gemini responses, and sending
- `my_chat_history.txt` — local style reference (kept out of version control)
- `.env.example` — non-secret runtime options
- `.whatsapp-session/` — local browser authentication state (kept out of version control)

## Architecture decisions

- WhatsApp Web is automated with Playwright persistent context instead of the official Cloud API, so a phone QR scan establishes the session.
- The bot polls unread chat rows and processes only `message-in` DOM nodes, avoiding self-replies and duplicate sends.
- Gemini uses `google_search` through `GenerateContentConfig` and a bounded local chat-history system instruction.
- `DRY_RUN=1` is the safe default for initial validation; set it to `0` only after confirming the generated replies.

## Product

- QR-based WhatsApp Web login with local session persistence
- All-chat listening or comma-separated whitelist filtering
- Gemini 2.5 Flash replies with Google Search grounding
- Style matching from user-provided chat history
- Disconnect warnings and explicit re-scan guidance

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Keep `my_chat_history.txt` populated with representative messages; the bot refuses to run with an empty style file.
- Start with `DRY_RUN=1`. WhatsApp Web selectors can change over time; selector fallbacks are kept together in `main.py`.
- The session folder contains authentication state and must never be committed or shared.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
