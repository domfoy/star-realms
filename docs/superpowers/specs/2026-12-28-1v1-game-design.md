# Star Realms web: 1v1 game design

Status: approved by the owner on 2026-12-28.

Items marked **(call)** are choices made by the author of this document, not by the project owner.

## 1. Intent

The official Star Realms app only plays 1v1. The rulebook defines modes for up to 6 players. The long-term goal is a web version that covers all of them (`docs/context.md`).

This document covers the first step: a classic 1v1 game in the browser that feels like the official app, on a base that later modes can extend without a rewrite. Free-for-all comes next.

## 2. Goals, non-goals, anti-goals

**Goals**
- Two people sharing one screen, or one person against a simple computer opponent.
- All of the Core Set: 80 trade cards (46 different), 10 Explorers, and 8 Scouts and 2 Vipers per player.
- Rules that match `docs/rulebook.pdf`, apart from the deviations in section 5.
- The official app's layout and its fast turns.
- Undo and redo during a turn, and games that can be saved and resumed (requested by the owner).
- Rules that never assume there are exactly two players.

**Non-goals for this version**
- Online play, accounts, matchmaking.
- Any other mode, expansions, Gambits, Merc Cruisers.
- Fancy animation, sound, a strong AI, difficulty levels.
- Undoing a finished turn, and moving saved games between devices **(call)**.

**Anti-goals: it fails if**
- a normal turn takes more clicks than in the official app;
- one player can see the other's hand;
- adding free-for-all means rewriting the rules.

## 3. Constraints

- The work starts from `/home/qp/dev/star-realms`, in `front/` (React 18, Vite, Vitest, boardgame.io 0.50.2).
- `star-realms-core-game` has no licence: take ideas from it, never code or images.
- No official artwork, logo or card images. Do not commit `docs/screenshots/` to a public repository.
- New rules code is TypeScript **(call)**, with no type assertions (`as`, `!`, `any`), tests included.

## 4. Approaches considered

1. **Separate rules engine, with boardgame.io as a thin layer. Chosen by the owner.** Easy to test, shared by the screen, the AI and a later server; each mode plugs in its own rules. Costs a rewrite of most of `moves.js` and a small connecting layer.
2. **Extend the current boardgame.io moves.** Quickest start, but the rules would depend on its turn handling, which fits Hydra's shared turns badly.
3. **Drop boardgame.io.** Fewest dependencies, but rooms, syncing and reconnection would have to be written later.

boardgame.io's last release was in November 2022, which is why the rules must not depend on it.

## 5. Rules

The rulebook applies, pages 2 to 6. The points below are the ones that are easy to get wrong.

**Setup.** Each player starts with 50 authority. A random player starts and draws 3 cards; the other draws 5. The trade row has 5 cards.

**Turn.** Resolve forced discards, then the main phase, then discard hand and ships, lose unspent trade and combat, and draw 5. When a card must be drawn from an empty deck, shuffle the discard pile into a new deck. If both are empty, draw nothing.

**Abilities**
- A ship's primary ability happens as soon as it is played.
- Bases stay in play. Each base's primary ability can be used once per turn, including the turn it is played.
- An ally ability triggers as soon as another card of that faction is in play, whatever the order. It can be used once per turn. Once triggered, it stays available for the turn even if the other card leaves play **(call)**.
- A scrap ability can be used at any time in the main phase, in addition to the card's other abilities. The card goes to the scrap heap.
- A card scrapped by another effect does not give its scrap ability.
- A scrapped Explorer returns to the Explorer pile.
- Do as much of an ability as possible, in the written order. Effects without a legal target are skipped.

**Trade row.** An acquired card goes to the discard pile. The empty slot is refilled in place at once. When the trade deck is empty, the slot stays empty.

**Combat**
- While a player has an outpost, neither that player nor their other bases can be attacked or targeted.
- Destroying a base costs its full defense in combat. Partial damage is not offered, because it would have no effect in 1v1 **(call)**.
- Combat sent at a player can be any amount up to what is available. The main button sends all of it.
- A player at 0 authority or less is defeated at once. In 1v1 the other player wins.

**Deviation: forced discards wait.** "Target opponent discards a card" adds 1 to the target's discard counter. They choose the cards at the start of their next turn, up to their hand size, before anything else. The official app does the same (screenshots `1000058798`, `1000058802`).

**Specific cards**

| Card | Behaviour |
|---|---|
| Blob World | Defense 7. The draw option counts Blob cards played this turn, including Blob World itself on the turn it is played. |
| Blob Destroyer | Its ally ability is optional: destroy a base, scrap a trade row card, both or neither. |
| Blob Carrier | Any ship in the trade row, or an Explorer, for free, on top of the deck. |
| Brain World | Scrap 0, 1 or 2 cards, then draw that many. |
| Junkyard, Machine Base | The scrap is mandatory once the ability is used, if there is a card to scrap. The player may leave the ability unused. |
| Mech World | Makes ally abilities of every faction trigger. It does not count as a Blob card for Blob World. |
| Stealth Needle | The player picks another ship they played this turn that is currently in play. Confirmed by the owner. The Needle gains its primary, ally and scrap abilities and its faction until it leaves play, and stays Machine Cult. With no ship to copy, it does nothing. Using a copied scrap ability scraps the Needle **(call)**. |
| Fleet HQ | Gives +1 combat each time its owner plays a ship while Fleet HQ is already in play. Ships played earlier that turn give nothing. Confirmed by the owner. |
| Embassy Yacht | Checks for two bases at the moment it is played. |
| Freighter, Central Office | When the next ship is acquired, the player chooses top of deck or discard pile. Each effect covers one acquired ship and is spent whichever is chosen, so two effects cover the next two ships **(call)**. A ship from Blob Carrier already goes on top and spends none. Unused effects end with the turn. |
| Recycling Station | Choosing the discard option: pick 0, 1 or 2 cards, then draw that many. |

Card texts, costs and quantities come from `front/data/cards.json` (`set: "Core Set"`), whose missing Blob World defense must be corrected to 7. Its effect wording is not authoritative on what is optional: the table above and the official card texts win.

## 6. What the player sees and does

### Start
A start screen with "Two players", "Against the computer" and player names. Unfinished games are listed below, most recent first, each with "Continue" and "Delete".

### Board

```
[Menu]  opponent's hand (backs)   opponent's bases      discard | deck
                                                        opponent: authority
Explorer      [ five large trade row cards ]            you: authority
your bases    [ cards played, small ]   trade  combat
              [ your hand ]                             discard | deck
[Undo][Redo]                                            [ MAIN BUTTON ]
```

- Follows the official app: flat, no 3D tilt. Bases are shown sideways in the hand and trade row, upright in play.
- Designed for a computer screen of 1280x720 and up, with nothing cut off or scrolling at that size. It must also stay usable on a phone held sideways, about 850x390 **(call)**.
- Hovering a card enlarges it. A long press does the same on a touch screen.
- Clicking a discard pile lists its cards; both piles are public. The scrap heap can be opened from the menu.
- The menu holds: game log, scrap heap, end turn now, new game.
- The active player is always at the bottom in a two-human game. Against the computer, the human always is.

### Card look (call)
Original and simple: a faction-coloured frame, name, cost, a large faction symbol in place of art, icons for amounts and short text for the rest. Bases show their defense, and outposts are clearly marked. Symbols are drawn for this project. Faction is never shown by colour alone.

### The main button
Always in the same place. Its label is the first line that applies:

| Situation | Label |
|---|---|
| Cards in hand, or a base choice not yet offered this turn that would do something | Play all |
| Combat left and the opponent can be attacked | Attack |
| Otherwise | End turn |

- **Play all** plays the cards that are in hand when it is pressed, pausing for each choice. Cards drawn on the way stay in hand, and the button shows "Play all" again. Decided by the owner, to match the official app as they remember it.
- Order **(call)**:
  1. Choices of bases that use the hand: Machine Base, Brain World, Junkyard, Recycling Station. Asked first, while there are still cards to scrap or discard. The official app protects the player here too: it refuses "Play all" with "Activate Junkyard first". Here the button opens that choice directly, which saves a click.
  2. The hand: bases, ships that can scrap from the hand, other ships, Embassy Yacht, Stealth Needle.
  3. Choices of the other bases: Trading Post, Barter World, Defense Center, Blob World. Asked last, when the player knows what the turn needs.
- A base choice is offered once per turn. After "Later", the button moves on; the ability can still be used by clicking the base **(call)**. One that would do nothing, such as Junkyard with an empty hand and discard pile, is not offered.
- Playing a single card by clicking it is always possible.
- **Attack** sends all remaining combat at the player.
- Bases are attacked by clicking them, which spends their defense. The button never attacks a base. This was decided by the owner.
- If an outpost blocks the player, the label is "End turn", and any outpost that can be destroyed glows.

### Automatic and manual abilities (call)
- **Automatic:** primary abilities of bases without a choice, at the start of the turn or when played; ally abilities without a choice, as soon as they trigger.
- **Asked at once:** choices of a ship's primary ability, and ally abilities with a choice.
- **On request:** primary abilities of bases with a choice, by clicking the base or through "Play all"; all scrap abilities, by clicking the card.
- Ally and base choices have a "Later" button. The ability then stays available for the turn by clicking the card. A ship's primary choice has no "Later", because the rulebook makes it immediate.

### Choices
- Either/or: two large versions of the card, one per option. Click one.
- Picking cards: the eligible cards glow and a panel states what is asked. Click a card, then confirm on a button showing its name. Optional choices have a "None" button.
- Eligible cards in the discard pile are laid out in the panel.
- The panel can be moved between top and bottom so it never hides what it asks about.

### Undo and redo
- Undo steps back through everything the current player did this turn, one step per click they made: a card, a "Play all", a purchase, an attack, an answer to a choice. Redo replays the steps in order until a new action is taken.
- While a choice is pending, undo takes back the action that caused it. This does the job of "Cancel" in the official app.
- Undo stops at the start of the turn's main phase, or at the first forced discard if there is one. Ending the turn, and an attack that wins the game, cannot be undone **(call)**.
- Undo also works after drawing a card or revealing a new trade row card, so a player can learn what comes next and go back **(call)**. This is acceptable between people sharing a screen. The rule belongs to the match settings, so that online play can forbid it later.
- Doing the same thing again after an undo gives the same cards. Undo is never a way to reroll.
- Keyboard: Ctrl+Z and Ctrl+Shift+Z, or Cmd on a Mac.

### Saved games
- Every game is saved automatically in the browser after each action. There is no save button to remember.
- Reloading or closing the page loses nothing: the game appears in the start screen's list. Undo and redo steps of the current turn are kept **(call)**.
- Resuming a two-player game opens on the "Pass to <name>" screen, so no hand is shown by accident.
- A finished game leaves the list. "New game" keeps the current one in it.

### Feedback
- Yellow glow: can be picked. Red glow: can be attacked, or an unused scrap ability at the end of the turn. Each glow also has a non-colour cue.
- Short labels such as "+2 Trade" appear over a card for under a second and never block input. Card movement takes 150 ms at most, and none when the system asks for reduced motion.
- A log lists every action, including what happened since the player's last turn.

### Passing the screen
With two humans, ending a turn immediately hides both hands behind a "Pass to <name>" screen. The next hand appears after a click. There is no such screen against the computer.

### End
A clear "<name> wins" message with "New game".

## 7. How it is built

```
front/src/
  engine/    TypeScript, no React and no boardgame.io
    cards       definitions of all cards, effects written as data
    effects     one handler per kind of effect
    rules       turn flow, combat, triggers
    modes/      standard (1v1)
  match/     boardgame.io connection
  ai/        computer opponent
  ui/        React
```

### Engine
A plain module with four operations:
- `createGame(options, seed)` returns a state.
- `legalActions(state, playerId)` lists what this player can do now.
- `applyAction(state, playerId, action)` returns a new state and the events that happened, or a refusal with a reason. It never changes its input.
- `viewFor(state, playerId)` returns what this player may see: other hands and all decks become counts.

The state is plain JSON. It includes the position of its random generator, so the same state and action always give the same result; undo, redo, saved games and tests rely on this. Every card copy has its own ID. IDs of hidden cards and the random generator never appear in a view.

**Actions:** play a card, play all, use an ability, acquire a card, attack a player, attack a base, answer a choice, postpone a choice, end the turn. Attacks always name their target.

**Effects are data.** A card lists its primary, ally and scrap abilities as effects such as `{ kind: "gainCombat", amount: 4 }`. The vocabulary must cover: gain trade, combat or authority; draw; opponent discards; scrap from hand, discard or trade row; destroy a base; either/or; acquire for free; next ship on top; copy a ship; discard then draw; draw per card scrapped; draw per Blob card played; if two or more bases. Mech World and Fleet HQ are continuous effects.

**One queue of work.** Effects waiting to resolve sit in an ordered queue in the state. When the first needs a decision, the state holds a pending choice: who decides, what kind, which options, whether it is optional or can be postponed. Only that player can act, and only to answer. After the answer, the queue always resumes. No turn can end while the queue is not empty.

### Ready for other modes
Only what 1v1 uses is built. To keep the door open:
- Players sit in an ordered list of any length. No code refers to "the other player".
- Authority belongs to a side. In 1v1 each side has one player; in Hydra a side will have several.
- A mode object answers: starting hands and authority, who can be attacked, who plays next, what happens when a side is defeated, and who has won.

### Match layer
Three boardgame.io moves: pass an action to the engine, undo, and redo. boardgame.io stores the state, applies `viewFor`, and reports the winner. It supplies only the initial seed: later randomness comes from the engine's state.

This layer keeps the engine states of the current turn for undo and redo, and clears them when the turn ends. boardgame.io's own undo is not used. A view says only whether undo and redo are possible, never the stored states. The computer opponent never undoes.

A small storage module saves the match after each action in the browser's local storage, with a format version. The engine, not boardgame.io, decides whose turn it is. Both players run locally in this version.

### Computer opponent
- It receives only `viewFor` its own player, and picks among `legalActions`.
- It plays everything, uses choices by simple priorities, buys the best card it can afford (cost, then a preference for factions it already owns), destroys outposts first, attacks a player whenever it can win this turn, and otherwise removes bases it can afford before attacking.
- It scraps Vipers and Scouts first, never cards that cost 3 or more unless forced, and uses scrap abilities only when that wins the game or destroys an outpost.
- Its actions are shown one by one, about 300 ms apart, and its turn should rarely exceed 4 seconds.

### Existing code
`front/data/cards.json`, the Vite and Vitest setup are kept. The current `front/src/game/`, `reducer.js`, `board.jsx`, `modal-card.*` and their tests are replaced and removed once the new version covers them. Screen files may be `.jsx` or `.tsx`, but new ones are `.tsx`.

## 8. Errors

- An illegal action is refused with a reason and changes nothing. The screen only offers legal actions, so a refusal is a bug: it is logged and shown as a short message.
- A saved game that is damaged or from an incompatible version is listed as unusable and can be deleted. It never blocks the start screen. If the browser refuses to save, the game goes on and a short message says it is not being saved.
- If the computer opponent fails or finds no action, it ends its turn, or takes the first legal answer if a choice is pending. The game never freezes.

## 9. Testing

- **Rules:** one test per rule in section 5, named after the rulebook page.
- **Cards:** at least one test for each of the 49 different cards, covering each ability.
- **Data:** names, costs, types, factions, defense and quantities match `cards.json`.
- **Whole games:** 200 seeded computer-against-computer games all finish. After every action, all 110 cards are accounted for exactly once and no number is invalid.
- **Computer opponent:** wins at least 90 of 100 seeded games against a player choosing random legal actions.
- **Secrecy:** no view contains another player's hand, any deck order, the random generator or undo history.
- **Undo and redo:** in the seeded games, undoing a whole turn restores its exact starting state, and redoing it restores the exact end state.
- **Saving:** a game saved and resumed at any point, including during a choice, continues identically.
- **Screen:** the main button sequence, each kind of choice, attacking bases, undo and redo, resuming a saved game, the pass screen, and the end of the game.

## 10. Done when

- Two people can play a complete game on one screen, and one person can beat, or lose to, the computer.
- A turn without choices, purchases, card draws or enemy bases takes at most 3 clicks: Play all, Attack, End turn. Each time cards are drawn, one more "Play all" is needed.
- A player can undo any step of their current turn, and a reloaded page can resume the game where it was.
- All tests pass, together with the type check and lint.
- The owner has played a full game of each kind and agrees it feels close to the official app.

## 11. Left to the builder

File names below the folder level, exact types, component structure, styling details, the order of work, the seeded random generator, and the computer opponent's exact weights.

## 12. Reference screenshots

In `docs/screenshots/`.

| File | Shows |
|---|---|
| `1000058770` | Start of turn, "Play all" |
| `1000058772` | Hand played, "Attack", opponent glowing |
| `1000058774` | Enlarged card |
| `1000058778`, `1000058796` | Either/or choice |
| `1000058780` to `1000058784` | Scrapping from hand or discard |
| `1000058786` to `1000058790` | Destroy target base; only the outpost can be picked |
| `1000058792`, `1000058794` | Attacking a base, then the player |
| `1000058798` | "End turn", unused scrap abilities glowing, discard counter |
| `1000058800` | Opponent's turn |
| `1000058802`, `1000058804` | Forced discard at the start of the turn |
| `1000058806` | Defeat |
