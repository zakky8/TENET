# Doors

A door is the way in and out for people. It takes a text, starts a case, and gives back what the engine lets out.

| Door | Start | Settings |
|---|---|---|
| command line | `node tenet ask "..."` | none |
| `doors/web.ts` | `node tenet web` | `TENET_WEB_TOKEN` for everything but this computer |
| `doors/telegram.ts` | `node tenet telegram` | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_OWNER` |

## Add a door

1. Start the case with `startCase` and walk it with `advance`, both from `engine/run.ts`.
2. When the state is `finished`, send what `deliver` gives back, and nothing else. For every other state send `noAnswer`.
3. Send plain text. A reply can hold signs that a chat would read as formatting.
4. Limit how often one person can ask, and how long a text may be. A door that is open to everybody costs money when a model stands behind it.
5. Let only a named person say yes to a plan. `doors/telegram.ts` shows how.
