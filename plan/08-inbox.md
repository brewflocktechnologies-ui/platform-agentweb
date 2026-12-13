# 08. Inbox

**Goal:** screenshots 07, 12. Assumes D3.

Grid `220px 300px 1fr`, full height, each column scrolls on its own.

| Part | Built from |
|------|------------|
| `InboxFilters` | `PButton` rows with counts, grouped: main, AI agents, channels |
| `ConversationList` | header with count and "Newest", search `PInput`, `PButton` rows: name, age, preview, state `PBadge`; 3 px crimson left edge when selected |
| `ThreadHeader` | customer, "Web chat · state", "Take over chat" |
| `MessageList` | `PChatMessage`: customer left, outlined; AI and agent right, primary-container |
| `HandoffBar` | text and "Hand to my team" |
| `ReplyBox` | `PTextarea` (no border of its own), hint, "Send Reply →" |

## Behaviour

- The selected conversation is in the URL (`/inbox/:id`).
- Filters, sort and search work on the mock data. Counts are derived, except "Resolved by AI" (18, from the mock).
- Take over (either button): state becomes "Assigned to Alex Morgan", the bar says who took over.
- Enter sends, Shift+Enter adds a line, empty text is ignored, nothing sends while an input method is composing. The list scrolls to the new message.
- Replies are allowed before taking over, as in the prototype.
- New messages are read to screen readers with `announce()`.

## Check

The flow "open conversation, take over, reply" works by keyboard only and matches both screenshots.
