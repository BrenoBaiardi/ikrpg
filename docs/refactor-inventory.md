# Refactor inventory (0.2.1 state, before the extractions)

## Exports by file

### `src/ikrpg.js`

No exports.

### `src/logic.js`

| Export | Used by |
| --- | --- |
| `escapeText` | `src/ikrpg.js`, `tests/escaping.test.js` |
| `calculateDamage` | `src/ikrpg.js`, `tests/ikrpg.test.js` |
| `calculateDerivedAttributes` | `src/ikrpg.js`, `tests/ikrpg.test.js` |
| `isOverrideSet` | `src/ikrpg.js`, `tests/boundaries.test.js` |
| `applyDerivedOverrides` | `src/ikrpg.js`, `tests/boundaries.test.js` |
| `MOVEMENT_COLORS` | (internal only) |
| `getMovementColor` | `src/token-ruler.js` |
| `getSnappedRotation` | `src/ikrpg.js`, `tests/hud-and-tokens.test.js`, `tests/ikrpg.test.js` |
| `handleDamageRoll` | `src/ikrpg.js`, `tests/escaping.test.js`, `tests/rolls.test.js` |
| `useFocus` | `tests/boundaries.test.js`, `tests/ikrpg.test.js` |
| `checkFocus` | `tests/boundaries.test.js` |
| `increaseFatigue` | `tests/boundaries.test.js`, `tests/fatigue.test.js` |
| `shouldRollFatigue` | `tests/ikrpg.test.js` |
| `performFatigueRoll` | (internal only) |
| `sendFatigueRollToChat` | (internal only) |
| `isExhausted` | (internal only) |
| `handleFatigueFailure` | (internal only) |
| `handleFatigueSuccess` | (internal only) |
| `fatigueRoll` | `tests/escaping.test.js`, `tests/fatigue.test.js` |
| `regenerateFatigue` | `src/ikrpg.js`, `tests/escaping.test.js`, `tests/ikrpg.test.js` |
| `applyExhaustedStatus` | `tests/fatigue.test.js` |
| `clearFocus` | `src/ikrpg.js`, `tests/escaping.test.js`, `tests/ikrpg.test.js` |
| `addFocus` | `src/ikrpg.js`, `tests/escaping.test.js`, `tests/ikrpg.test.js` |
| `skillLabel` | `src/ikrpg.js`, `tests/rolls.test.js` |
| `findMilitarySkill` | `tests/ikrpg.test.js`, `tests/rolls.test.js` |
| `buildHitResult` | `tests/escaping.test.js`, `tests/ikrpg.test.js` |
| `getAttackValues` | `tests/ikrpg.test.js`, `tests/item-handlers.test.js` |
| `handleAttackRoll` | `src/ikrpg.js`, `tests/item-handlers.test.js`, `tests/rolls.test.js` |
| `handleItemRoll` | `src/ikrpg.js`, `tests/escaping.test.js`, `tests/rolls.test.js` |
| `handleSpellRoll` | `src/ikrpg.js`, `tests/escaping.test.js`, `tests/item-handlers.test.js`, `tests/rolls.test.js` |
| `GRID_CORE_SYSTEMS` | `tests/damage-grid.test.js` |
| `GRID_SPECIAL_SYSTEMS` | `tests/damage-grid.test.js` |
| `GRID_SYSTEMS` | `src/ikrpg.js`, `tests/damage-grid.test.js`, `tests/localization.test.js` |
| `updateDamageGrid` | `tests/ikrpg.test.js` |
| `applyDamageToGrid` | `src/ikrpg.js`, `tests/boundaries.test.js`, `tests/ikrpg.test.js` |
| `isAllDestroyed` | (internal only) |
| `updateIsGridDestroyed` | `tests/ikrpg.test.js` |
| `areAllCellsOfTypeDestroyed` | `tests/ikrpg.test.js` |
| `promptBonus` | `src/ikrpg.js`, `tests/rolls.test.js` |
| `toggleCellDestroyed` | `src/ikrpg.js`, `tests/damage-grid.test.js` |
| `repairAllCells` | `src/ikrpg.js`, `tests/damage-grid.test.js` |
| `setCellTypeAt` | `src/ikrpg.js`, `tests/damage-grid.test.js` |
| `setColumnHeight` | `src/ikrpg.js`, `tests/damage-grid.test.js` |
| `countDestroyedCells` | `tests/damage-grid.test.js` |
| `getCrippledSystems` | `src/ikrpg.js`, `tests/damage-grid.test.js` |
| `dealDamageToGrid` | `src/ikrpg.js`, `tests/boundaries.test.js`, `tests/damage-grid.test.js` |
| `getGridPalette` | `src/ikrpg.js`, `tests/damage-grid.test.js` |
| `countGridBoxes` | `src/ikrpg.js` |
| `getGridView` | `src/ikrpg.js`, `tests/damage-grid.test.js` |

### `src/token-ruler.js`

| Export | Used by |
| --- | --- |
| `IKRPGTokenRuler` | `src/ikrpg.js`, `tests/token-ruler.test.js` |

## Who imports `src/`

| File | Imports |
| --- | --- |
| `src/ikrpg.js` | `./logic.js`, `./token-ruler.js` |
| `src/token-ruler.js` | `./logic.js` |
| `tests/actor-and-hooks.test.js` | `../src/ikrpg.js` |
| `tests/boundaries.test.js` | `../src/logic.js` |
| `tests/damage-grid.test.js` | `../src/logic.js` |
| `tests/escaping.test.js` | `../src/ikrpg.js`, `../src/logic.js` |
| `tests/fatigue.test.js` | `../src/logic.js` |
| `tests/hud-and-tokens.test.js` | `../src/ikrpg.js`, `../src/logic.js` |
| `tests/ikrpg.test.js` | `../src/logic.js` |
| `tests/item-handlers.test.js` | `../src/ikrpg.js`, `../src/logic.js` |
| `tests/localization.test.js` | `../src/logic.js` |
| `tests/module-load.test.js` | `../src/ikrpg.js` |
| `tests/rolls.test.js` | `../src/logic.js` |
| `tests/sheets.test.js` | `../src/ikrpg.js` |
| `tests/token-ruler.test.js` | `../src/ikrpg.js`, `../src/token-ruler.js` |
