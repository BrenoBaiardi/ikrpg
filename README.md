# IKRPG for Foundry VTT

### ***This is a WORK IN PROGRESS***

**IKRPG** (Iron Kingdoms Roleplaying Game) is a custom system for Foundry Virtual Tabletop, built to support the
mechanics and flavor of the Iron Kingdoms universe.  
This project was designed from the ground up to faithfully implement character sheets, dice rolls, inventory, and
derived stats according to the IKRPG rules.

---

## 🎯 Purpose

This system aims to provide a structured and automated experience for campaigns set in the Iron Kingdoms setting, with a focus on:

- Clean, functional, and modular character sheets
- Automatic dice rolls using 2d6 + modifiers
- Attribute-driven derived values (like HP, DEF, ARM)
- Fully customizable skill system with fixed skill names and editable attributes/levels
- Categorized inventory management with weapon rolls
- Support for actor types: Character, NPC, Steamjack

---

## 🧰 Features

### Character Sheets
- **Main & Secondary Attributes:** STR, AGL, PHY, INT, PER, ARC, PRW, POI, SPD
- **Derived Attributes:** INIT, WILL, DEF, ARM, MOVE (auto-calculated for Characters and NPCs), HP (Characters only)
- **Rollable Attributes:** click on any attribute name to roll 2d6 + that attribute
- **Occupational & Military Skills:**
  - Predefined skill list
  - Automatic skill rolls: 2d6 + attribute + level
  - Social skills allow neutral attribute association (using `--`)

  <p align="center">
  <img src="./assets/character-actor-sheet.png" alt="char-sheet-a" />
  </p>

1. Character name.
2. Portrait.
3. Hit points, with buttons to adjust the current value.
4. Character details.
5. Will Weaver switch, which shows the Fatigue tracker.
6. Focuser switch, which shows the Focus tracker.
7. Item tabs: weapons, equipment, spells and notes.
8. Item buttons: use (🎲), information (🔎), edit or delete (⚙️) and add (➕).
9. Sheet tabs: attributes and skills.
10. Attributes, which can be clicked to roll.
11. Feat points and gold.

### Inventory & Combat
- **Dynamic Inventory:** melee weapons, ranged weapons, armor, equipment tabs
- Weapon entries allow customizable tags (e.g., "fire", "magical", "slashing")
- **Weapon Rolls:** attack and damage buttons in chat
- **Armor Integration:** equipped armor modifies DEF, ARM, and MOVE

  <p align="center">
  
  <img src="./assets/combat-example.png" alt="token-appearance" />
  </p>  

### 🎛️ Token HUD Integration (experimental)
- Token Items and spells appear on top of the screen on a HUD.
- Elements on the HUD are grouped by category.
- Elements can be used by the HUD instead of opening character sheet.

### Movement Ruler
- Requires Foundry v14 or later
- The native token ruler colors movement: green up to MOVE, orange up to twice MOVE, red beyond that
- Characters and NPCs have MOVE computed; on Steamjacks it is filled in manually
- NPCs carry weapons, spells and armor. Their weapons have a fixed MAT or RAT value (set on the weapon) instead of using skills, and NPC spells need no focus or fatigue
- NPC derived values (MOVE, INIT, DEF, ARM, WILL) are calculated; type a value in a field to replace it, or leave it blank to calculate
- Character and steamjack sheets have fields for note keeping
- In a started combat, the movement made during the turn adds up
- Assumes a grid distance of 1 per square

### Steamjack Support
- Dedicated actor type and sheet
- Fields: chassis, cortex, imprint, height, weight, etc.
- Chassis selector (Light/Heavy) changes token size in real time
- **Damage grid:** six columns of boxes, each blank or part of a system
  - Core systems: L (Left Arm), R (Right Arm), H (Head), M (Movement), C (Cortex), A (Arc Node)
  - Special systems, for some chassis: S (Special), G (Field Generator), I (Interface Node), B (Brain)
  - Click a box to destroy or repair it; "Edit grid" opens a palette to paint box types and sets column heights
  - The sheet lists only the systems the steamjack has
  - "Full repair" repairs every destroyed box after a confirmation
  - Steamjacks have no HP: damage left after ARM destroys boxes, starting at a d6 column and moving right.
  - A system is crippled when all of its boxes are destroyed. Crippled systems are shown on the sheet and in chat,
    and trigger the `ikrpg.systemsCrippled` hook (no further effects yet)
- **Integrity:** a read-only **estimate of HP**, shown below the portrait (for example `13 / 18`). Steamjacks do not use HP in the rules, so
  this value does not affect any roll or damage. It exists to give players and the GM a quick sense of the state of the steamjack and to
  help integration with modules that read the HP of tokens, such as health-monitor. It is stored in `system.hp`

  <p align="center">
  <img src="./assets/steamjack-actor-sheet.png" alt="steamjack-sheet" />
  </p>

1. Steamjack name.
2. Portrait.
3. Integrity: only an **estimate of HP**, since steamjacks do not use HP. It cannot be edited.
4. Chassis type (light or heavy), which also sets the token size automatically.
5. Chassis details.
6. Damage grid.
7. Grid controls: **Full repair** restores every box, and **Edit** opens the palette to change the grid.
8. Weapons: melee and ranged.
9. Attributes.
10. Notes.

- All tokens display front/rear directional arrows
- Automated token size according to jack chassis type (light/heavy)

### 🪄 Spell Management
- Full support for `spell` items with fields: **COST**, **RNG**, **POW**, **UPKEEP**, **OFFENSIVE**, **AoE**, **description**
- 🎲 Offensive spells post a chat card with Attack (`2d6 + ARC`) and Damage (`2d6 + POW`) buttons
- “New Spell” button to create and manage spell items
- Spells are edited in the shared item sheet
- Automations for Fatigue (Will-Weavers) and Focus (Focusers) management

### 🛡 Optional Fatigue & Focus
- **Toggleable** per character: enable “Fatigue” and/or “Focus” in the header
- Numeric **value** and **max** fields appear only if enabled
- Automatic regeneration at start of character’s turn in combat.
  - Subtracts ARC from current Fatigue (never below 0)
  - Sets current Focus to ARC, and back to 0 at turn end.
- **Fatigue Roll** when spending beyond ARC:
  - As soon as you exceed ARC, rolls **2d6** vs your current Fatigue points
  - On failure: actor is marked **Exhausted**.
  - Exhausted state integrates with Foundry’s status effects (token overlay + ActiveEffect)

### ⚙️ Other Improvements
- **Deletion Confirmation:** dialogs before deleting any item
- **Unit Tests with Jest:** coverage for core logic (attacks, spells, damage, fatigue regen)

---

## 🗂 Code structure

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

Only `ikrpg.js` is listed in `system.json`; the other files are loaded through imports. Run the tests with
`npm ci` and `npm test`.

---

## ✅ Foundry compatibility

- Minimum and verified Foundry VTT version: v14.
- The system avoids APIs that are deprecated for removal in v15: sheets are registered through `DocumentSheetConfig`, the sheet bases come from `foundry.appv1.sheets`, chat buttons use `renderChatMessageHTML`, dialogs use `DialogV2`, the exhausted status uses `toggleStatusEffect`, and `Roll#evaluate` is called without `async`.
- The sheets are still ApplicationV1 (`foundry.appv1`), which Foundry removes in v16.

## 🌐 Localization

- **Supported languages:** English (`en`) and Brazilian Portuguese (`pt-BR`)
- Open to addition of new json files for new languages. (not planned)
- The translations follow the reference material of each language as closely as possible: the original text by Privateer Press for English,
  and the Brazilian edition by Editora Jambô for Portuguese.

---

## 🛠 Planned Features

- Status and condition tracking
- Effects of crippled steamjack systems
- Advanced ability/spell effects (area, duration, conditions)
- No plans for official compendium creation (legal/maintenance constraints)

---

## 📜 Licensing 
<img src="./assets/ik-logo.png" alt="char-sheet-a" width="250"/>

This system is a **fan-made adaptation** of the Iron Kingdoms RPG for use with Foundry VTT.  
All intellectual property related to Iron Kingdoms is owned by its respective owners.  
This project is not affiliated with or endorsed by _Privateer Press_ or _Steamforged Games_ and claims no ownership over
their material.

### *No IP content included*
This module does **not** include any copyrighted material from the Iron Kingdoms RPG.  
To use all features of this system, **users must supply their own content** from the official books they legally own.

- No Character classes, archetypes, races and career options.
- No Spells, abilities, and item data (weapons, armor, equipment)
- No Creature stats, bestiary entries, and lore descriptions
- Does not include any artwork, tokens or map assets
- The frameworks to allow the management of those items will be present, but blank for filling.

This project provides only the rules engine, character-sheet layouts and automation tools.  
No proprietary text, images or compendium entries are distributed with the module.
---

## 💡 Contributions & Feedback

This project is a work in progress. If you'd like to contribute code, help test, or provide feedback, feel free to fork
or contact the author.

---