# Contributing

## Setup and tests

```
npm ci
npm test
```

Node 20.1 or newer is required. The tests use a small fake of the Foundry API, so they do not prove that the system
works in Foundry: test changes to sheets, rolls and the canvas in a world as well.

## Code structure

```
src/
├── ikrpg.js             entry point: only imports, the init hook and hook registration
├── rules.js             pure rules (derived attributes, damage, rotation, token size)
├── damage-grid.js       steamjack damage grid, plain data
├── chat-cards.js        HTML of the chat messages
├── dialogs.js           dialogs
├── fatigue-focus.js     Fatigue and Focus
├── token-ruler.js       movement ruler
├── roll-handlers.js     attack, damage, item and spell rolls
├── actor.js             IKRPGActor
├── hooks.js             actor, combat and chat hooks
├── hud.js               token HUD
├── token-indicators.js  front and rear arrows
└── sheets/              base, character, NPC, steamjack and item sheets
```

Dependencies only point downwards in this list of layers, so there are no import cycles:

1. `rules.js`, `damage-grid.js`
2. `fatigue-focus.js`, `chat-cards.js`, `dialogs.js`, `token-ruler.js`
3. `roll-handlers.js`
4. `actor.js`, `sheets/`, `hooks.js`, `hud.js`, `token-indicators.js`
5. `ikrpg.js`

Only `ikrpg.js` is listed in `system.json`; the other files are loaded through imports.

## Foundry APIs

The system avoids APIs that are deprecated for removal in v15: sheets are registered through `DocumentSheetConfig`, the
sheet bases come from `foundry.appv1.sheets`, chat buttons use `renderChatMessageHTML`, dialogs use `DialogV2`, the
exhausted status uses `toggleStatusEffect`, and `Roll#evaluate` is called without `async`.

Two things stop working in v16: the ApplicationV1 sheets (`foundry.appv1`) and `template.json` (see
[the data model migration issue](https://github.com/BrenoBaiardi/ikrpg/issues/40)).

## Releases

See [releasing a new version](releasing.md).
