# Migrating from `template.json` to TypeDataModel (analysis)

Analysis only: none of this has been implemented.

Sources: the official documentation ([System Data Models](https://foundryvtt.com/article/system-data-models/),
[14.352 release notes](https://foundryvtt.com/releases/14.352)) and the code of the installed Foundry **14.365**
(`resources/app/dist/packages/system.mjs` and `world.mjs`, `common/data/fields.mjs`).

## 1. Deprecation

- 14.352 notes: the legacy system `template.json` specification has entered its deprecation period; types must have
  either an unspecified schema or one defined by a `TypeDataModel`. The notes do not name the removal version.
- The 14.365 server logs a warning when it loads the system: **support for `template.json` will be removed in V16**.
- V16 also removes ApplicationV1, which the sheets use. These are two migrations with the same deadline.

## 2. How Foundry 14.365 uses `template.json` today

For each type, the server starts from `{}` for every key of `documentTypes` and lays over it what `template.json`
defines: the `templates` the type lists, then the type's own object.

Two consequences for the current file:

1. **Items have no default fields at all.** The fields are in `Item.templates.<type>.system`, but no type lists
   `templates` (there is no `Item.<type>` key). Every new Item therefore gets an empty `system`. In addition, the extra
   `system` level would create `system.system.*` if the templates were listed.
2. **The Actors' `prototypeToken` is inside the type**, so it becomes `system.prototypeToken`, with no effect on the
   token. The real token defaults come from the `preCreateActor` hook.

This was read in the server code, not observed in an open world. It is worth checking with
`Object.keys(game.model.Item.spell)` in the console.

## 3. Types

Actor: `character`, `npc`, `steamjack`. Item: `meleeWeapon`, `rangedWeapon`, `armor`, `equipment`, `spell`.

## 4. Fields read without validation

No field is validated today, beyond whatever each `<input>` converts. The risks are in the fields used in arithmetic or
concatenated into formulas.

| Type | Fields | Use | Risk |
| --- | --- | --- | --- |
| character, npc | `mainAttributes.{PHY,AGL,INT}`, `secondaryAttributes.{SPD,STR,PRW,POI,ARC,PER}` | derived values, HP, rolls | text or `null` becomes concatenation or `NaN` |
| character, npc | `hp.{value,max}` | damage, +/− buttons | same |
| character | `movement.base`, `derivedAttributes.*` | recomputed in `prepareData` | the stored value is discarded |
| character | `fatigue.{enabled,value,max,exhausted}`, `focus.{enabled,value,max}` | resources; `max` is recomputed | `exhausted` is not in the template |
| character | `occupationalSkills[]`, `militarySkills[]` (`name`, `attr`, `level`) | rolls | `attr` `SOC` is not an attribute and is worth 0; a missing index throws |
| npc | `derivedOverrides.{MOVE,INIT,DEF,ARM,WILL}` | replaces the calculation | handled by `isOverrideSet` |
| steamjack | `derivedAttributes.{MOVE,INIT,DEF,ARM,MAT,RAT}` | typed by hand | text in `MAT`/`RAT` goes into the formula |
| steamjack | `damageGrid.columns[].{height,cells[].{type,destroyed}}` | grid | normalized on read by `normalizeDamageGrid` |
| steamjack | `chassisSize` | token size | any value other than `"heavy"` counts as light |
| meleeWeapon, rangedWeapon | `skill`, `attackMod`, `attackValue`, `pow` | formulas | `attackMod` and `pow` go straight into the formula |
| armor | `armorBonus`, `defPenalty`, `spdPenalty`, `isEquipped` | derived values | added without conversion |
| spell | `cost`, `pow`, `offensive` | focus, fatigue, damage | a missing `cost` produces `NaN` fatigue |
| all Items | `description`, `tags` | chat and sheet | `tags` is converted to a list on save |

Display-only fields: `player`, `archetype`, `race`, `careers`, `height`, `weight`, `sex`, `faith`, `featPoints`,
`gold`, `notes`, `chassis`, `cortex`, `imprint`, `rng`, `upkeep`, `AOE`, `ammo`, `effectiveRange`, `extremeRange`.

## 5. Proposal by type

`int` = `NumberField({integer: true, initial: 0, nullable: false})`; `str` = `StringField()`;
`bool` = `BooleanField()`. The models live in `src/data/` and are registered in `CONFIG.Actor.dataModels` and
`CONFIG.Item.dataModels` during `init`.

| Class | Schema |
| --- | --- |
| `SpellData` | `cost: int`, `pow: int`, `rng: str`, `upkeep: bool`, `offensive: bool`, `AOE: str`, `description: str` |
| `EquipmentData` | `description: str` |
| `ArmorData` | `armorBonus: int`, `defPenalty: int (max 0)`, `spdPenalty: int (max 0)`, `isEquipped: bool`, `description: str` |
| `WeaponData` (base) | `skill: str`, `attackMod: int`, `attackValue: int`, `pow: int`, `tags: ArrayField(str)`, `description: str` |
| `MeleeWeaponData` | `WeaponData` |
| `RangedWeaponData` | `WeaponData` + `ammo`, `effectiveRange`, `extremeRange`, `AOE` (all `str`) |
| `CreatureData` (base) | `hp: {value, max}`, `mainAttributes`, `secondaryAttributes` |
| `NpcData` | `CreatureData` + `derivedOverrides` (each `int`, `nullable: true`, `initial: null`) |
| `CharacterData` | `CreatureData` + identity texts, `featPoints`, `gold`, `totalXP`, `level`, `notes`, `fatigue` (with `exhausted`), `focus`, `occupationalSkills` and `militarySkills` as `ArrayField(SchemaField)` with the current `initial` values |
| `SteamjackData` | `damageGrid`, `chassisSize` (`choices: light, heavy`), `hp`, `derivedAttributes`, attributes without `ARC`, `fuel`, chassis texts, `notes` |

The calculations in `IKRPGActor.prepareData` can move to each model's `prepareDerivedData` in a second step.

## 6. Migration order

1. Fix the Item defaults (comes with the Item models).
2. `equipment`, `spell`, `armor`: small schemas that validate the process.
3. `meleeWeapon`, `rangedWeapon`.
4. `npc`.
5. `character`: higher risk because of the skill lists.
6. `steamjack`: nested damage grid and `_preUpdate`.
7. Remove `template.json`, declare the Item types in `documentTypes`, and adjust `release.yml`, `release.test.js`,
   `localization.test.js`, `sheets.test.js` and the mock, which read the file.

## 7. Risks and data of existing worlds

- **Lost fields:** cleaning a `SchemaField` restricts the data to the schema. A forgotten field (for example
  `fatigue.exhausted`) stops appearing. Collect the real fields of a world before writing the schemas.
- **Invalid documents:** a value that fails validation can invalidate the document. Use `static migrateData` to
  convert: numeric text to number, empty to the default, and `militarySkills` stored as an indexed object to an array
  (the form may save it that way, and `findMilitarySkill` already uses `Object.values`).
- `migrateData` also runs on partial updates: only convert keys present in `source`.
- **Template leftovers:** stored `system.prototypeToken`, `system.modifiers`, `system.name` (steamjack) and
  `system.derivedAttributes` may be dropped.
- **External modules** that read `system.hp` keep working if `hp` stays in the schema.
- Test on a **copy** of the worlds, with a backup, before publishing.
