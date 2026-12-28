Yes. I found several GitHub projects, including **one particularly interesting candidate that explicitly advertises 2–6-player multiplayer and AI opponents**.

However, there is an important distinction: I haven't found a mature, well-maintained open-source clone of the official Star Realms digital application that implements multiplayer team formats.

Here are the most relevant projects.

## 1. Best candidates

### 1. [amducruet/star-realms-core-game](https://github.com/amducruet/star-realms-core-game?utm_source=chatgpt.com)

**The closest match to your requirements.**

Features advertised:
- 2–6 player multiplayer.
- 1v1 AI mode.
- Server-authoritative game logic.
- Real-time multiplayer using WebSockets.
- React + TypeScript frontend.
- Python + FastAPI backend.
- Separate AI service.

Architecture:
- Backend: Python, FastAPI, Pydantic.
- Frontend: React 18, TypeScript.
- Real-time communication: WebSockets.

The repository contains a complete frontend/backend structure and documentation.

**Limitations:**
- Describes itself as a game inspired by Star Realms, rather than an exact implementation.
- Only advertises 1v1 AI, not AI opponents in multiplayer games.
- Very small project (no GitHub stars at the time of research).
- I haven't established how complete its implementation of the original card effects is.

**Verdict:** My first recommendation for investigation. It potentially provides much of the infrastructure you need.

### 2. [zmitchell/realms](https://github.com/zmitchell/realms?utm_source=chatgpt.com)

A web application inspired by Star Realms.

Features:
- Designed for several simultaneous players.
- Python implementation.
- MIT licence.
- Automated tests.
- Web application.

Unfortunately:
- Archived in September 2021.
- Only 5 GitHub stars.
- Not a modern, ready-to-play multiplayer application.

**Verdict:** Interesting as a reference implementation of multiplayer game mechanics, but probably not something to deploy directly.

### 3. [azekeil/Tabletop-Simulator-Star-Realms-Natural-Scripting](https://github.com/azekeil/Tabletop-Simulator-Star-Realms-Natural-Scripting?utm_source=chatgpt.com)

A scripted implementation for Tabletop Simulator.

Features:
- Supports up to four players.
- Automates trade and combat pools.
- Automates faction ally abilities.
- Includes authority tracking.

Limitations:
- Not a standalone application.
- Only the base game is fully annotated.
- Several card effects are not automated.
- Six-player support was planned but not implemented.

**Verdict:** Interesting if you are comfortable playing through Tabletop Simulator, but not a replacement for the mobile application.

---

## 2. Other interesting repositories

These are less directly relevant but potentially useful.

| Repository | Description | Potential usefulness |
|---|---|---|
| [tonywok/realms](https://github.com/tonywok/realms?utm_source=chatgpt.com) | Ruby implementation of Star Realms | Game engine reference |
| [icesphere/star-realms-simulator](https://github.com/icesphere/star-realms-simulator?utm_source=chatgpt.com) | Star Realms simulator | AI and simulation |
| [jpludens/starstuff](https://github.com/jpludens/starstuff?utm_source=chatgpt.com) | Framework for implementing and testing Star Realms strategies | AI development |
| [hardiepiennar/starrealms_ai](https://github.com/hardiepiennar/starrealms_ai?utm_source=chatgpt.com) | Python game engine for experimenting with AI bots | AI implementation |

I would particularly investigate `tonywok/realms` and `starstuff` if you decide to develop your own implementation.

---

## 3. An important consideration: official multiplayer rules

Interestingly, Star Realms already supports multiplayer formats, including team-based games.

The official rules include:

- Free-for-all.
- Hunter.
- Hydra.
- Emperor.

The official rules also support games with up to six players, provided you have sufficient cards.

See the [official Star Realms FAQ](https://www.starrealms.com/faq).

This is relevant because implementing multiplayer doesn't necessarily require inventing new game mechanics.

For instance, you could implement:

| Configuration | Human players | AI players |
|---|---:|---:|
| 1v1 | 1 | 1 |
| 2v2 | 4 | 0 |
| 2v2 | 2 | 2 |
| 2v2 | 1 | 3 |
| 1v1v1v1 | 2 | 2 |

The team formats require additional logic for:
- Shared or linked authority.
- Target selection.
- Damage distribution.
- Team-based victory conditions.
- Turn ordering.

---

## 4. My recommendation

I would investigate `amducruet/star-realms-core-game` first.

It has the most promising advertised feature set, particularly its combination of multiplayer, AI and a web-based architecture.

However, **I haven't found an open-source project that I can confidently recommend as a complete, polished solution for playing 2v2 with human and AI players.**

One possible alternative would be to fork an existing implementation and add:
1. Configurable team assignments.
2. AI players in multiplayer lobbies.
3. Team-based damage and victory rules.
4. A configurable number of human and AI participants.

Given the relatively simple underlying turn-based architecture of Star Realms, this looks like a reasonably approachable development project, provided the underlying card-effect implementation is sufficiently complete.

---

## 5. Study of star-realms-core-game (2026-12-28)

Studied at commit `3945e16`, by reading the source and running a scratch copy against `docs/rulebook.pdf`. Paths below are relative to `/home/qp/dev/star-realms-core-game`.

**Conclusion:** reuse its interface ideas and its way of modelling card effects. Do not reuse its rules engine. This replaces the "first recommendation" verdict in sections 1 and 4, which was based on advertised features.

### Worth reusing, as ideas

Rules and data:
- **Card effects as data.** About 17 effect types (gain, draw, scrap, choice, conditional...) cover almost all 94 cards (`backend/app/services/card_parser.py:10`). Write the effects directly as data: core-game parses them from English text with regexes, which is fragile. For example, Burrower's scrap ability parses to nothing.
- **A single "pending decision" state.** The game pauses, records the kind of choice and the eligible cards, then resumes (`pending_effect` in `backend/app/models/game.py`).
- **A unique ID per card copy**, and an action log that feeds both the history and the animations.
- **Card list as a cross-check** (`backend/app/data/cards.json`, Core Set + Frontiers). Quantities, costs, types and factions match our `front/data/cards.json` for all 46 core trade cards. Blob World's defense is missing from ours, and core-game's value (8) is wrong: the official card says 7.

Interface:
- **Board layout:** trade row on top, one coloured panel per opponent, own area below, player summaries and log at the sides. Seen working with 4 players.
- **Card layout:** large art, icon totals, then ability text.
- **Direct selection** of eligible cards in the trade row, instead of a popup.
- **Damage split between opponents** (`frontend/src/components/DamageDistributor.tsx`), useful for free-for-all. Read in the code only, not seen running.

Interface problems to avoid, seen at 1440x900 with 4 players:
- The fifth trade row card is hidden behind a scrollbar, and the player's hand is cut off.
- Card choices are text lists showing raw codes such as `{Gain 1 Trade}`.

### Rules it breaks

All confirmed by running the engine (`backend/app/services/game_service.py`).

| Rulebook | core-game | Where |
|---|---|---|
| Outposts protect the player and their other bases | Reversed for players: normal bases protect, outposts don't. Bases can be attacked in any order | `attack_opponent()` :912, `attack_base()` :1018 |
| First player starts with 3 cards; in free-for-all the second starts with 4 | Everyone starts with 5 | `start_game()` :110 |
| Play a card, then optionally scrap it for its bonus | Refused after playing, allowed from the hand without playing | `scrap_card()` :1109 |
| An eliminated player's cards go to the scrap heap | Their cards and bases stay | `attack_opponent()` :921 |

Lost card effects:
1. Play Trade Pod, then Blob Destroyer. The trade row scrap waits for a choice, and "destroy base" is queued behind it (`_execute_effect()` :621).
2. Choose the card to scrap. `resolve_scrap()` (:1291) never resumes the queue.
3. The base survives, and the leftover effects are still queued after the turn ends.

### Not safe for online play

- Anyone with the game code can read every hand, the deck order and the player IDs that authorise moves (`get_game()` in `backend/app/routes/game_routes.py:161`; the same full state is broadcast to all clients).
- Attacking for -20 gives the attacker 20 combat (`attack_opponent()` :907).
- A base can be attacked out of turn (`attack_base()` :1018).
- Games are kept in memory only, so a restart loses them.

In AI-only games, 2 of 40 four-player games got stuck. All 40 two-player games finished.

### Consequences for our implementation

- Keep boardgame.io: it can run the rules on the server and hide private information.
- Build card effects and pending decisions first, then add cards as data.
- Write tests from the rulebook. Core-game has none.
- Do not copy its code or card art without the author's permission: no licence file was found.
