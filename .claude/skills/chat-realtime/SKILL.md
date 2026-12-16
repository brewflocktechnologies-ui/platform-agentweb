---
name: chat-realtime
description: Use when changing the dashboard's live connection, agent heartbeat or presence, offer cards, chat polling or thread history, or when offers or live updates do not arrive.
---

# Chat realtime in the dashboard

- The server is the truth. A push only says "refetch"; every live view also works by polling while the socket is down.
  Refetch both when the socket goes live and when it leaves live (`src/realtime/useRealtime.ts`).
- The token comes from `POST /agents/me/realtime/token` (through the BFF); channels are chosen by the server.
  404 is final. Supervisors get `queue.changed` only, so their threads keep polling.
- Presence: one heartbeat per tab, started by the app shell (`composables/useChatAlerts.ts`), timed by
  `queries/heartbeat.worker.ts` so a hidden tab keeps the 45 s server lease. A page does not start its own.
- Offers are shown by `layouts/WorkspaceLayout.vue`, on every page; do not add `OfferCards` to a page.
- History: the newest page first, older ones by `beforeSeq`.

Verify: `pnpm check` and `pnpm test:e2e` (see the `testing-agentweb` skill).
