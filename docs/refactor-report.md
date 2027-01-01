# Restructuring report (branch `refactor/structure`, based on 0.2.1)

## Result

- Tests: **389/389 before**, **391/391 after** (2 new: manifest types and `package.json` version). None was removed. In a
  clean clone, `npm ci` and the suite pass on Node 26 and Node 20.
- Chat, dialog and HUD: compared byte for byte with 0.2.1. The only differences are `style="…"` replaced by classes (A7).
- Appearance: 1337 elements (4 sheets, chat cards, dialog, HUD) rendered in headless Chromium with the `foundry2.css`
  of Foundry 14.365, in the light and dark themes. Computed style and geometry match in 1336; the other one is the
  outline color of the `autofocus` input, which swaps between the themes (a transition captured at different moments).
  The Handlebars templates were not compiled and the window DOM was approximated.
- Manual test in Foundry by the maintainer: everything appears to work so far.

## File tree

Before:

```
src/
├── ikrpg.js       1014
├── logic.js        993
└── token-ruler.js   26
```

After:

```
src/
├── actor.js             179
├── chat-cards.js        131
├── damage-grid.js       410
├── dialogs.js            41
├── fatigue-focus.js     202
├── hooks.js             132
├── hud.js                71
├── ikrpg.js              76
├── roll-handlers.js     174
├── rules.js             111
├── token-indicators.js   73
├── token-ruler.js        26
└── sheets/
    ├── base-sheet.js       169
    ├── character-sheet.js   46
    ├── item-sheet.js        34
    ├── npc-sheet.js         44
    └── steamjack-sheet.js   98
```

## Problems

| # | Status | Notes |
| --- | --- | --- |
| A1 | Solved | `sendRollCard` |
| A2 | Solved | `getAttributeValue`; skills and attacks use `{derived: false}`, as before |
| A3 | Solved | `_rollSkill` |
| A4 | Solved | `_onItemButton` and `_activateItemRolls` |
| A5 | Solved | `chassisTokenSize` |
| A6 | Solved | `attackTitle` |
| A7 | Solved | Only `style="display: none;"` remains in the HUD, which is state toggled by jQuery |
| B1 | Solved | `system.json` is the source of truth; `check-release.js` checks `package.json` |
| B2 | Solved | `documentTypes` for Actor only. Validated with the `BaseSystem` class of 14.365 |
| B3 | Analyzed | `docs/datamodel-migration.md` |
| B4 | Solved | lock file committed, `npm ci`, `engines` `>=20.1`, CI on Node 20 |
| B5 | Solved | with `:where(.ikrpg)`, so specificity does not change |
| B6 | Solved | |
| C1 | Solved | |
| C2 | Solved | `logic.js` was removed |
| C3 | Solved | 410 lines, slightly above the ~400 target |
| C4 | Solved | |
| C5 | Solved | `applyDamageToGridData` |
| C6 | Solved | `normalizeDamageGrid`; mutation documented |
| C7 | Solved | |
| C8 | Solved | |
| C9 | Commented | sentinel kept |
| C10 | Noted | key kept |

## Deviations from the plan

- `module-load.test.js` and `localization.test.js` now walk `src/` recursively; without that, `src/sheets/` would break
  the tests. The expectations are the same.
- `styles.test.js` became stricter (B5), as requested.
- The item information card went to `chat-cards.js`.
- The `logic.js` facade was removed, and the tests import from the modules.

## Found and not fixed

1. **Items have no default fields:** `Item.templates` in `template.json` is never applied, because no type lists it.
2. `prototypeToken` inside the Actor types in `template.json` becomes `system.prototypeToken`, with no effect.
3. A `spell` item on a steamjack, used from the HUD, should throw a `TypeError`: `checkFocus` reads
   `actor.system.focus`, which steamjacks do not have. Seen in the code, not reproduced in Foundry.
4. `system.json` has the key `name`, which the 14.365 schema does not recognize.
5. `template.json` stops being supported in **V16**, together with ApplicationV1.
6. Node 20, used in CI, is past its official support.

The bugs that were out of scope remain as they were.

## Not verified

- `:hover` and `:focus` states of the buttons that swapped `style` for a class.
- The workflows had not run on GitHub Actions when this was written.
