# 07. AI Agents and Human Agents

**Goal:** screenshots 04, 05, 06, 11.

## AI Agents

- Page header with "+ Create Agent".
- 3 KPI `PCard`s; value 30 px bold; hover lifts 2 px. "Active AI Agents" counts the agents list.
- 2-column grid of agent `PCard`s: "Active" `PBadge`, title, description, footer with footnote and "Configure →".
- `PModal` with two `PFormField` + `PInput`. An empty name does nothing but shows a message; an empty description gets the prototype's default text. Success adds the card through the mutation.
- Loading shows `PSkeleton`; a failed load offers "Try again".

## Human Agents

- Search `PInput` (260 px) filtering name, email, role and teams; "+ Invite agent" shows a toast.
- `PTabs`: People, Teams, Roles. The last two show an empty state.
- `PTable`: Agent (avatar with initials, name, email), Status (`PBadge`, tertiary for Away), Role, Teams, Live load, Resolved. Scrolls sideways when narrow (min 680 px).
- "No results" state for an empty search.

## Check

Create agent and search work, both pages match, component tests cover both.
