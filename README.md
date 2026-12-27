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

1. Name, at the top of the header.
2. Portrait. Click it to change the image.
3. HP, below the portrait. Use the − and + buttons or type the current value. The maximum is calculated (PHY + AGL + INT).
4. Character details: player, archetype, race, careers, height, weight, gender and faith.
5. **Will Weaver** switch, for magic casters. When on, a **Fatigue** tile appears below it, with its own − and + buttons. The maximum is ARC × 2,
   and ARC is recovered at the start of each turn in combat.
6. **Focuser** switch, for warcasters. When on, a **Focus** tile appears below it. The maximum is ARC. Focus is refilled at the start of the
   turn and cleared at its end.
7. Item tabs: Weapons, Equipment, Spells and Notes. Notes is a free text field for the character.
8. Item list buttons.
   1. Use an item directly from the sheet by clicking 🎲.
   2. Post the item information to the chat by clicking 🔎.
   3. Edit or delete it with ⚙️, and add items with the corresponding ➕ button.
9. Sheet tabs: Attributes and Skills.
   1. The Skills tab lists the occupational and the military skills. Click 🎲 to roll a skill, and use **Show All Skills** to also list
      the skills at level 0.
10. Attributes tab: primary, secondary and derived attributes. Click an attribute name to roll 2d6 + that attribute.
11. Feat Points and Gold.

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
- Characters have a Notes tab after the Spells tab; steamjacks have a Notes card at the bottom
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

1. Name, at the top of the header card.
2. Portrait. Click it to change the image.
3. Integrity, below the portrait: only an **estimate of HP**, since steamjacks do not use HP. It cannot be edited.
4. Chassis type (Light or Heavy). It also sets the token size.
5. Chassis details: chassis, cortex, imprint, height and weight.
6. Damage grid. Click a box to destroy or repair it. Systems are shown by letter.
7. Grid actions: **Full repair** restores every box, and **Edit** opens the palette to paint box types and set column heights.
8. Weapons card, with melee and ranged weapons.
   1. Use a weapon directly from the sheet by clicking 🎲.
   2. Post its information to the chat by clicking 🔎.
   3. Edit or delete it with ⚙️, and add weapons with the corresponding ➕ button.
9. Attributes card: primary, secondary and derived attributes. Steamjack values are filled in by hand.
10. Notes card.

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