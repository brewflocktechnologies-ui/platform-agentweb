# 04. Data and state

**Goal:** dummy data from JSON files, typed, behind TanStack Query.

**Rule:** server data lives in TanStack Query only. Pinia holds client state only. Nothing is stored twice.

## Types (`src/api/types.ts`)

`User`, `Agent` (id, name, description, status, footnote), `Kpi`, `Person` (name, email, presence, role, teams, liveLoad, capacity, resolved), `Conversation` (id, customer, preview, lastAt, state: `ai` | `waiting` | `resolved` | `assigned`, channel, assignee, mentioned), `Message` (id, author: `customer` | `ai` | `agent`, text, at), `Notification` (id, title, source, at, unread).

## JSON files (`src/api/mock/data/`)

All text is copied exactly from the prototype.

| File | Contents |
|------|----------|
| `user.json` | the signed-in user (Alex Morgan) |
| `agents.json` | the 4 AI agents |
| `kpis.json` | the 3 KPI cards |
| `people.json` | the 4 human agents |
| `conversations.json` | the 3 conversations, plus the "Resolved by AI" count |
| `messages.json` | messages keyed by conversation id |
| `notifications.json` | the 4 notifications |

The prototype only has messages for Sarah Jenkins. I will write a short thread each for David Miller and Claire Brooks, based on their preview lines.

Times are stored as `minutesAgo`, so the list still reads 2m, 8m, 14m.

Screen copy such as headings and button labels stays in the components.

## API

`src/api/client.ts` declares an `Api` interface. `src/api/mock/` implements it: it copies the JSON into memory, so changes work until the page is reloaded and the files are never edited, and adds a short delay. Components never import the JSON directly, so a real backend later replaces only this folder's implementation (with `fetch`).

## Queries and mutations

| Key | Mutations |
|-----|-----------|
| `['agents']`, `['kpis']` | create agent |
| `['people']` | invite |
| `['conversations']` | take over |
| `['messages', conversationId]` | send reply (optimistic) |
| `['notifications']` | mark all read, clear all |

## Pinia stores

- `session`: user, signed in, online. Persisted to `localStorage`.
- `ui`: sidebar collapsed, inbox filter, selected tab.

Theme is not in Pinia; `useThemeMode()` owns it.

**Mock login is not security.** It accepts anything, as the prototype does. Passwords are never stored.

## Check

Unit tests for the mock API and both stores pass, including one that checks each JSON file has the fields and allowed values its type expects.
