/** Escapes names and free text before they go into chat HTML. */
export const escapeText = value => foundry.utils.escapeHTML(String(value ?? ""));

// this file is supposed to be testable because it will not have any
// foundry dependency that would fail to compile in jest

export function calculateDamage(hp, arm, damageAmount) {
    const damageTaken = Math.max(0, damageAmount - arm);
    const newHP = Math.max(0, hp - damageTaken);
    return {damageTaken, newHP};
}

export function calculateDerivedAttributes(data, armorBonuses) {
    const currentMove = Math.max(0, data.secondaryAttributes.SPD + armorBonuses.speedPenalty);
    data.movement = {
        base: data.secondaryAttributes.SPD,
        bonus: 0,
        penalty: armorBonuses.speedPenalty,
        current: currentMove
    };
    const {AGL, PHY, INT} = data.mainAttributes;
    const {PRW, SPD, PER} = data.secondaryAttributes;
    return {
        MOVE: data.movement.current,
        INIT: [PRW, SPD, PER].reduce((sum, val) => sum + val, 0),
        DEF: [AGL, PER, SPD, armorBonuses.defPenalty].reduce((sum, val) => sum + val, 0),
        ARM: [PHY, armorBonuses.armorBonus].reduce((sum, val) => sum + val, 0),
        WILL: [PHY, INT].reduce((sum, val) => sum + val, 0)
    };
}

/**
 * Value of an attribute by its key, looking in the main, secondary and (optionally) derived attributes.
 * Unknown keys are worth 0.
 *
 * @param {object} actorSystem - The actor `system` data.
 * @param {string} key - For example "PHY" or "DEF".
 * @param {{derived?: boolean}} [options] - Skill and attack rolls do not look at derived attributes.
 */
export function getAttributeValue(actorSystem, key, {derived = true} = {}) {
    return actorSystem.mainAttributes?.[key]
        ?? actorSystem.secondaryAttributes?.[key]
        ?? (derived ? actorSystem.derivedAttributes?.[key] : undefined)
        ?? 0;
}

/** Width and height, in grid squares, of the token of a steamjack with this chassis. */
export function chassisTokenSize(chassisSize) {
    return chassisSize === "heavy" ? 3 : 2;
}

/** True when an override field was filled in. Zero counts as filled in; blank, null and NaN do not. */
export function isOverrideSet(value) {
    if (value === null || value === undefined || value === "") return false;
    return Number.isFinite(Number(value));
}

/**
 * Replaces computed derived attributes with the values that were typed in.
 *
 * @param {object} derived - The computed derived attributes.
 * @param {object} [overrides] - Typed values by attribute; blank ones are ignored.
 * @returns {object} A new object. The given ones are not changed.
 */
export function applyDerivedOverrides(derived, overrides) {
    const result = {...derived};
    for (const [key, value] of Object.entries(overrides ?? {})) {
        if (isOverrideSet(value)) result[key] = Number(value);
    }
    return result;
}

export const MOVEMENT_COLORS = {
    normal: 0x00FF00,
    caution: 0xFFB733,
    danger: 0xFF2222
};

/**
 * Color for a distance moved: up to MOVE, up to twice MOVE, or beyond that.
 *
 * @param {number} cost - Distance moved so far.
 * @param {number} move - The actor MOVE.
 * @returns {number} A color from MOVEMENT_COLORS.
 */
export function getMovementColor(cost, move) {
    if (cost <= move) return MOVEMENT_COLORS.normal;
    if (cost <= move * 2) return MOVEMENT_COLORS.caution;
    return MOVEMENT_COLORS.danger;
}

/**
 * Returns the rotation snapped to the grid.
 *
 * @param {number} rotation - The original rotation (in degrees).
 * @param {number} gridType - The grid type of the scene.
 * @returns {number} - The snapped rotation, rounded to the grid step.
 */
export function getSnappedRotation(rotation, gridType) {
    let step = 45;
    let offset = 0;

    if (gridType === 4 || gridType === 5) {
        step = 60;
        offset = 0;
    } else if (gridType === 2 || gridType === 3) {
        step = 60;
        offset = 30;
    }


    const adjusted = (rotation - offset + 360) % 360;
    const snapped = Math.round(adjusted / step) * step;
    return (snapped + offset) % 360;
}

export async function handleDamageRoll(event, message) {
    event.preventDefault();

    const itemId = event.currentTarget.dataset.itemId;
    const actor = ChatMessage.getSpeakerActor(message.speaker);

    if (!actor) {
        ui.notifications.warn(game.i18n.localize("IKRPG.Notify.ActorMissing"));
        return;
    }

    const item = actor.items.get(itemId);
    if (!item) {
        ui.notifications.warn(game.i18n.localize("IKRPG.Notify.ItemMissing"));
        return;
    }

    let damageRoll = new Roll("2d6")
    if (item.type === "meleeWeapon") {
        const formula = await promptBonus(`${item.system.pow || 0} + ${actor.system.secondaryAttributes?.STR || 0}`)
        damageRoll = new Roll(formula);
    } else if (item.type === "rangedWeapon") {
        const formula = await promptBonus(`${item.system.pow || 0}`)
        damageRoll = new Roll(formula);
    } else if (item.type === "spell") {
        const formula = await promptBonus(`${item.system.pow || 0}`)
        damageRoll = new Roll(formula);
    }


    await damageRoll.evaluate();

    await damageRoll.toMessage({
        speaker: ChatMessage.getSpeaker({actor}),
        flavor: `<h3 class="ikrpg-chat-title">${game.i18n.format("IKRPG.Chat.Damage.Description", {itemName: escapeText(item.name)})}</h3>`
    });

    const targets = Array.from(game.user.targets);

    if (targets.length > 0) {
        const buttons = targets.map(t => `
        <button type="button" class="apply-damage" data-target-id="${t.id}" data-damage="${damageRoll.total}">
            ${game.i18n.format("IKRPG.Chat.Damage.Total", {total: damageRoll.total, name: escapeText(t.name)})}
        </button>`).join("<br>");

        ChatMessage.create({
            speaker: ChatMessage.getSpeaker({actor}),
            content: '<h3 class="ikrpg-chat-title">'+game.i18n.format("IKRPG.Chat.Damage.Apply", {itemName: escapeText(item.name)}) + "</h3>" + buttons,
        });
    }
}

// warcaster.js
export async function useFocus(actor, cost) {
    if (!actor.system.focus.enabled) return 0;
    const current = actor.system.focus.value;
    const newValue = current - cost;
    if (newValue < 0) { // if exceeds ARCx2 - fatigue roll
        ui.notifications.warn(game.i18n.localize("IKRPG.Notify.NotEnoughFocus"));
        return actor.system.focus.value;
    }
    await actor.update({"system.focus.value": newValue});
    return newValue;
}

export function checkFocus(actor, cost) {
    if (!actor.system.focus.enabled) return false;
    else if (actor.system.focus.value < cost) return false
    return true;
}



// will-weaver.js

export async function increaseFatigue(actor, cost) {
    if (!actor.system.fatigue.enabled) return;
    const current = actor.system.fatigue.value;
    const newValue = current + cost;
    const exceedsMax = newValue > actor.system.fatigue.max;
    if (exceedsMax) { // if exceeds ARCx2 - fatigue roll
        console.log("Add message to say it should not be allowed. dont know what to do in this case")
    }
    await actor.update({"system.fatigue.value": newValue});

    // The roll is made against the new fatigue, after it is stored
    if (!exceedsMax && newValue > actor.system.secondaryAttributes.ARC) { // if fatigue exceeds ARC - fatigue roll
        await fatigueRoll(actor);
    }
}

/**
 * Checks whether a fatigue roll is required.
 * @param {Actor} actor
 * @returns {boolean}
 */
export function shouldRollFatigue(actor) {
    return actor.system.fatigue.enabled
        && actor.system.fatigue.value > actor.system.secondaryAttributes.ARC;
}

/**
 * Creates and evaluates a 2d6 roll.
 * @returns {Promise<Roll>}
 */
export async function performFatigueRoll() {
    const roll = new Roll("2d6");
    await roll.evaluate();
    return roll;
}

/**
 * Sends the roll result to the chat.
 * @param {Roll} roll
 * @param {number} fatigue
 * @param {Actor} actor  Who rolled; the message is sent in their name.
 */
export function sendFatigueRollToChat(roll, fatigue, actor) {
    roll.toMessage({
        speaker: ChatMessage.getSpeaker({ actor }),
        flavor: game.i18n.format("IKRPG.Chat.Fatigue.Roll", { fatigue })
    });
}

/**
 * Determines whether the roll failed (exhaustion).
 * @param {number} total
 * @param {number} fatigue
 * @returns {boolean}
 */
export function isExhausted(total, fatigue) {
    return total < fatigue;
}

/**
 * Applies the failure effects and messages.
 * @param {Actor} actor
 * @param {number} total
 */
export async function handleFatigueFailure(actor, total) {
    await actor.update({ "system.fatigue.exhausted": true });
    ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: game.i18n.format("IKRPG.Chat.Fatigue.Fail", {
            name: escapeText(actor.name),
            total
        })
    });
    await applyExhaustedStatus(actor);
}

/**
 * Sends the success message (resisted).
 * @param {Actor} actor
 * @param {number} total
 */
export function handleFatigueSuccess(actor, total) {
    ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: game.i18n.format("IKRPG.Chat.Fatigue.Success", {
            name: escapeText(actor.name),
            total
        })
    });
}

/**
 * Perform a fatigue roll for a Will Weaver. Outputs results to chat
 * @param {Actor} actor  The actor performing the fatigue roll.
 */
export async function fatigueRoll(actor) {
    if (!shouldRollFatigue(actor)) return;

    const fatigue = actor.system.fatigue.value;
    const roll    = await performFatigueRoll();
    sendFatigueRollToChat(roll, fatigue, actor);

    const total = roll.total;
    if (isExhausted(total, fatigue)) {
        await handleFatigueFailure(actor, total);
    } else {
        handleFatigueSuccess(actor, total);
    }
}


export async function regenerateFatigue(actor) {
    if (!actor.system.fatigue.enabled) return;
    const current = actor.system.fatigue.value;
    const newValue = Math.max(0, current - actor.system.secondaryAttributes.ARC);
    await actor.update({"system.fatigue.value": newValue});

    const t = (key, data) => game.i18n.format(key, data);
    const content = `
    <div class="ikrpg-chat-fatigue">
      <h4 class="ikrpg-chat-title">✨ ${t("IKRPG.Chat.Fatigue.Recover.Title")} ✨</h4>
      <p>${t("IKRPG.Chat.Fatigue.Recover.Body", {name: escapeText(actor.name), arc: actor.system.secondaryAttributes.ARC})}</p>
      <p>${t("IKRPG.Chat.Fatigue.Recover.Change", {before: current, after: newValue})}</p>
    </div>
  `;

    ChatMessage.create({
        speaker: ChatMessage.getSpeaker({actor}),
        content
    });
}

export async function applyExhaustedStatus(actor) {
    // Avoids duplication
    if (actor.statuses?.has("exhausted")) return;

    // Creates the effect from CONFIG.statusEffects and shows its icon on the tokens
    await actor.toggleStatusEffect("exhausted", {active: true});

    // Reminder of the rule: an exhausted character must rest to recover
    await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({actor}),
        content: `<div class="ikrpg-chat-fatigue">
      <h4 class="ikrpg-chat-title">😮‍💨 ${game.i18n.localize("IKRPG.Chat.Exhausted.Title")}</h4>
      <p>${game.i18n.format("IKRPG.Chat.Exhausted.Rest", {name: escapeText(actor.name)})}</p>
    </div>`
    });
}

export async function clearFocus(actor) {
    if (!actor.system.focus.enabled) return;
    await actor.update({"system.focus.value": 0});

    const content = `
    <div class="ikrpg-chat-fatigue">
      <h4 class="ikrpg-chat-title">✨ ${game.i18n.localize("IKRPG.Chat.Focus.Cleared.Title")} ✨</h4>
      <p>${game.i18n.format("IKRPG.Chat.Focus.Cleared.Body", {name: escapeText(actor.name)})}</p>
    </div>
  `;

    ChatMessage.create({
        speaker: ChatMessage.getSpeaker({actor}),
        content
    });
}

export async function addFocus(actor) {
    if (!actor.system.focus.enabled) return;
    await actor.update({"system.focus.value": actor.system.secondaryAttributes.ARC});
    const content = `
    <div class="ikrpg-chat-fatigue">
      <h4 class="ikrpg-chat-title">✨ ${game.i18n.localize("IKRPG.Chat.Focus.Gained.Title")} ✨</h4>
      <p>${game.i18n.format("IKRPG.Chat.Focus.Gained.Body", {name: escapeText(actor.name), focus: actor.system.secondaryAttributes.ARC})}</p>
    </div>
  `;

    ChatMessage.create({
        speaker: ChatMessage.getSpeaker({actor}),
        content
    });
}

/** Translated name of a skill id. Unknown (custom or legacy) names are shown as they are. */
export function skillLabel(name) {
    const key = `IKRPG.Sheet.Skills.${String(name ?? "").replace(/\s+/g, "")}`;
    return game.i18n.has?.(key) ? game.i18n.localize(key) : String(name ?? "");
}

const skillId = name => String(name ?? "").replace(/\s+/g, "");

export function findMilitarySkill(item, actor) {
    const skillName = item.system.skill;
    const militarySkills = Object.values(actor.system.militarySkills || {});
    let skill = militarySkills.find(s => skillId(s.name) === skillId(skillName));

    if (!skill) {
        skill = {name: "undefined", attr: 0, level: 0}
        ui.notifications.warn(game.i18n.format("IKRPG.Notify.NoMilitarySkill", {skill: skillName}));
    }
    return skill;
}

async function sendAttackToChat(roll, actor, item) {
    await roll.toMessage({
        speaker: ChatMessage.getSpeaker({actor}),
        flavor: `<h3 class="ikrpg-chat-title">${game.i18n.format("IKRPG.Chat.Attack.Result", {itemName: escapeText(item.name)})}</h3>`
    });
    return roll;
}

export function buildHitResult(targets, roll) {
    return targets.map(t => {
        const targetActor = t.actor;
        const targetDef = targetActor?.system?.derivedAttributes?.DEF ?? 0;
        const success = roll.total >= targetDef;
        const verdict = success
            ? `<strong style="color: green;">${game.i18n.localize("IKRPG.Chat.Attack.Hit")}</strong>`
            : `<strong style="color: red;">${game.i18n.localize("IKRPG.Chat.Attack.Miss")}</strong>`;
        return `${verdict} ${game.i18n.format("IKRPG.Chat.Attack.Versus", {name: escapeText(t.name), def: targetDef})}`;
    }).join("<br>");
}

/**
 * @param {Object} actor
 * @param {Object} item
 * @returns {{attr: number, skill: number}} Associated attribute level and Skill level
 */
export function getAttackValues(actor, item) {
    const isSteamjack = actor.type === "steamjack";
    const isCharacter = actor.type === "character";
    const isNpc = actor.type === "npc";
    const isMeleeWeapon = item.type === "meleeWeapon";
    const isRangedWeapon = item.type === "rangedWeapon";
    const isSpell = item.type === "spell";
    const isWeapon = isMeleeWeapon || isRangedWeapon;


    if (isSteamjack) {
        const derived = actor.system.derivedAttributes || {};
        if (isMeleeWeapon) return {attr: derived.MAT ?? 0, skill: 0};
        if (isRangedWeapon) return {attr: derived.RAT ?? 0, skill: 0};

        ui.notifications.warn(game.i18n.localize("IKRPG.Notify.NoAttackAttribute"));
        return {"attr": 0, "skill": 0};
    } else if (isNpc && isWeapon) {
        // NPCs have no skills: each weapon carries its own fixed MAT or RAT
        return {attr: item.system?.attackValue ?? 0, skill: 0};
    } else if (isCharacter && isWeapon) {
        const skill = findMilitarySkill(item, actor);
        const attrValue = getAttributeValue(actor.system, skill.attr, {derived: false});
        return {attr: attrValue, skill: skill.level || 0};
    } else if (isSpell) {
        return {attr: actor.system.secondaryAttributes.ARC ?? 0, skill: 0};
    }

    console.warn("No character type configured for -> " + actor.type);
    return {"attr": 0, "skill": 0};
}

export async function handleAttackRoll(event, message) {
    event.preventDefault();

    const itemId = event.currentTarget.dataset.itemId;
    const actor = ChatMessage.getSpeakerActor(message.speaker);

    if (!actor) {
        ui.notifications.warn(game.i18n.localize("IKRPG.Notify.ActorMissing"));
        return;
    }

    const item = actor.items.get(itemId);

    if (!item) {
        ui.notifications.warn(game.i18n.localize("IKRPG.Notify.ItemMissing"));
        return;
    }


    const attackValues = getAttackValues(actor, item);
    let attrValue = attackValues.attr;
    let skillLevel = attackValues.skill;

    const attackMod = item.system.attackMod || 0;

    const formula = await promptBonus(`${attrValue} + ${skillLevel} + ${attackMod}`)

    const roll = new Roll(formula);

    await roll.evaluate();
    await sendAttackToChat(roll, actor, item);

    const targets = Array.from(game.user.targets);

    if (targets.length > 0) {
        let results = buildHitResult(targets, roll);

        ChatMessage.create({
            speaker: ChatMessage.getSpeaker({actor}),
            content: `
                <h3 class="ikrpg-chat-title">${game.i18n.format("IKRPG.Chat.Attack.Result", {itemName: escapeText(item.name)})}</h3>
                ${results}
            `
        });
    }
}

export async function handleItemRoll(item, actor) {
    const targets = Array.from(game.user.targets);

    const formattedTargets = targets.map(t => `<strong>${escapeText(t.name)}</strong>`).join(", ");
    let targetInfo = targets.length > 0
        ? `<p>${game.i18n.format("IKRPG.Chat.Target.List", {formattedTargets: formattedTargets})}</p>`
        : `<p>${game.i18n.format("IKRPG.Chat.Target.Empty")}</p>`;

    const content = `
        <div class="chat-weapon-roll">
            <h3 class="ikrpg-chat-title">${escapeText(item.name)}</h3>
            ${targetInfo}
            <div style="display: flex; gap: 0.5rem; margin-top: 0.5rem;">
                <button type="button" class="attack-roll" data-item-id="${item.id}">🎯 ${game.i18n.localize("IKRPG.Chat.Button.Attack")}</button>
                <button type="button" class="damage-roll" data-item-id="${item.id}">💥 ${game.i18n.localize("IKRPG.Chat.Button.Damage")}</button>
            </div>
        </div>
    `;

    ChatMessage.create({
        speaker: ChatMessage.getSpeaker({actor: actor}),
        content: content
    });
}

export async function handleSpellRoll(item, actor) {
    const targets = Array.from(game.user.targets);

    // NPCs have no focus or fatigue to spend, so they can always cast
    if (actor.type === "npc" || checkFocus(actor, item.system.cost) || actor.system.fatigue.enabled){
        if (item.system.offensive) {
            const formattedTargets = targets.map(t => `<strong>${escapeText(t.name)}</strong>`).join(", ");
            let targetInfo = targets.length > 0
                ? `<p>${game.i18n.format("IKRPG.Chat.Target.List", {formattedTargets: formattedTargets})}</p>`
                : `<p>${game.i18n.format("IKRPG.Chat.Target.Empty")}</p>`;

            const content = `
        <div class="chat-spell-roll">
            <h3 class="ikrpg-chat-title">${game.i18n.format("IKRPG.Chat.Card.Casting", {name: escapeText(item.name)})}</h3>
            ${targetInfo}
            <div style="display: flex; gap: 0.5rem; margin-top: 0.5rem;">
                <button type="button" class="attack-roll" data-item-id="${item.id}">🎯 ${game.i18n.localize("IKRPG.Chat.Button.Attack")}</button>
                <button type="button" class="damage-roll" data-item-id="${item.id}">💥 ${game.i18n.localize("IKRPG.Chat.Button.Damage")}</button>
            </div>
        </div>
    `;

            ChatMessage.create({
                speaker: ChatMessage.getSpeaker({actor: actor}),
                content: content
            });
        }
    }

    if (actor.type === "character" && actor.system.fatigue.enabled) {
        ChatMessage.create({
            speaker: ChatMessage.getSpeaker({actor: actor}),
            content: game.i18n.format("IKRPG.Chat.Spell.Fatigue", {name: escapeText(actor.name), itemName: escapeText(item.name), itemSystemCost: item.system.cost})
        });
        await increaseFatigue(actor, item.system.cost);
    }
    if (actor.type === "character" && actor.system.focus.enabled) {
        if (checkFocus(actor, item.system.cost)){
            ChatMessage.create({
                speaker: ChatMessage.getSpeaker({actor: actor}),
                content: game.i18n.format("IKRPG.Chat.Spell.Focus", {name: escapeText(actor.name), itemName: escapeText(item.name), itemSystemCost: item.system.cost})
            });
        }
        await useFocus(actor, item.system.cost);
    }
}

// Damage grid operations

/** Core system box types. Any other box is a plain (blank) box. */
export const GRID_CORE_SYSTEMS = ["L", "R", "H", "M", "C", "A"];

/** Box types that only some chassis, factions or upgrades have. */
export const GRID_SPECIAL_SYSTEMS = ["S", "G", "I", "B"];

/** Every system box type, core ones first. */
export const GRID_SYSTEMS = [...GRID_CORE_SYSTEMS, ...GRID_SPECIAL_SYSTEMS];
const BLANK_TYPE = "blank";
const DEFAULT_HEIGHT = 1;
const DEFAULT_CELL = {type: "blank", destroyed: false};
const REQUIRED_COLUMNS = 6;

function ensureColumnsArray(damageGrid) {
    if (!Array.isArray(damageGrid.columns)) {
        damageGrid.columns = [];
    }
}

/**
 * Ensures number of column is REQUIRED_COLUMNS
 *
 * @param {object} column - cells: { type: string, destroyed: boolean }[]
 */
function ensureColumnCount(columns) {
    if (columns.length < REQUIRED_COLUMNS) {
        const missing = REQUIRED_COLUMNS - columns.length;
        for (let i = 0; i < missing; i++) {
            columns.push({height: DEFAULT_HEIGHT, cells: [{...DEFAULT_CELL}]});
        }
    } else if (columns.length > REQUIRED_COLUMNS) {
        columns.length = REQUIRED_COLUMNS;
    }
}

/**
 * Ensures column height exists.
 * If missing or invalid, assumed DEFAULT_HEIGHT
 *
 * @param {object} column - cells: { type: string, destroyed: boolean }[]
 */
function ensureHeight(column) {
    if (typeof column.height !== 'number') {
        column.height = DEFAULT_HEIGHT;
    } else {
        column.height = Math.max(0, Math.floor(column.height));
    }
}

function ensureCellsArray(column) {
    if (!Array.isArray(column.cells)) {
        column.cells = [];
    }
}

function fillCells(column) {
    const {height, cells} = column;
    const missing = height - cells.length;
    for (let i = 0; i < missing; i++) {
        cells.push({...DEFAULT_CELL});
    }
}

/**
 * If height is less than the current cells, exceeding cells are removed
 * @param column cells: { type: string, destroyed: boolean }[]
 */
function truncateCells(column) {
    if (column.cells.length > column.height) {
        column.cells.length = column.height;
    }
}

/**
 * Applies normalization to received column:
 * - Ensures valid height
 * - Ensures cell array
 * - Fills or truncate cells according to height
 *
 * @param {object} column - cells: { type: string, destroyed: boolean }[]
 * @returns {object} the same column after transformation
 */
function normalizeColumn(column) {
    ensureHeight(column);
    ensureCellsArray(column);
    fillCells(column);
    truncateCells(column);
    return column;
}

/**
 * Guarantees that damage grid follows these rules:
 * 1. Ensures grid size format
 * 2. For each column, updates height
 *
 * @param {object} damageGrid - {{ columns: { cells: { type: string, destroyed: boolean }[] }[] }}
 * @returns {object} the modified in place damageGrid object
 */
export function updateDamageGrid(damageGrid) {
    ensureColumnsArray(damageGrid);
    ensureColumnCount(damageGrid.columns);
    damageGrid.columns.forEach(normalizeColumn);
    return damageGrid;
}

/**
 * Floors and clamps the incoming damage value to a non-negative integer.
 *
 * @param {number} damageValue - The raw damage amount.
 * @returns {number} A non-negative integer representing the damage to apply.
 */
function normalizeDamageValue(damageValue) {
    const val = Math.floor(damageValue);
    return val > 0 ? val : 0;
}

/**
 * Safely retrieves the `columns` array from the grid, defaulting to an empty array.
 *
 * @param {{ columns?: any[] }} damageGrid - The grid object.
 * @returns {any[]} The columns array (never null/undefined).
 */
function getColumns(damageGrid) {
    return Array.isArray(damageGrid.columns) ? damageGrid.columns : [];
}

/**
 * Determines a valid starting index for damage distribution.
 *
 * @param {number} totalCols - Total number of columns in the grid.
 * @param {number} [startColumn] - Optional user-specified start index.
 * @returns {number} An index in [0, totalCols-1].
 */
function determineStartIndex(totalCols, startColumn) {
    if (
        typeof startColumn === "number" &&
        Number.isInteger(startColumn) &&
        startColumn >= 0 &&
        startColumn < totalCols
    ) {
        return startColumn;
    }
    return Math.floor(Math.random() * totalCols);
}

/**
 * Applies as much damage as possible to one column, marking cells destroyed in order.
 *
 * @param {{ cells: { destroyed: boolean }[] }} column - A single damage column.
 * @param {number} remaining - Damage points remaining to apply.
 * @returns {number} Updated remaining damage after this column.
 */
function applyDamageToColumn(column, remaining) {
    for (const cell of column.cells) {
        if (remaining <= 0) break;
        if (!cell.destroyed) {
            cell.destroyed = true;
            remaining--;
        }
    }
    return remaining;
}

/**
 * Distributes damage in a circular sweep over all columns,
 * stopping when either damage is exhausted or a full cycle completes.
 *
 * @param {Array<{ cells: { destroyed: boolean }[] }>} columns - The grid's columns.
 * @param {number} remaining - Initial damage points to distribute.
 * @param {number} startIdx - Index at which to begin distribution.
 */
function distributeDamageCircular(columns, remaining, startIdx) {
    let idx = startIdx;
    do {
        remaining = applyDamageToColumn(columns[idx], remaining);
        idx = (idx + 1) % columns.length;
    } while (idx !== startIdx && remaining > 0);
}

/**
 * Applies damage to the grid by marking cells as destroyed.
 *
 * @param {{ columns: Array<{ cells: { destroyed: boolean }[] }> }} damageGrid
 *   The damage grid to modify in-place.
 * @param {number} damageValue
 *   Total damage points to apply.
 * @param {number} [startColumn]
 *   Optional column index at which to begin applying damage. Uses random number if not given.
 * @returns {{ columns: Array }} The updated damageGrid.
 */
export function applyDamageToGrid(damageGrid, damageValue, startColumn) {
    const columns = getColumns(damageGrid);
    const remainingDamage = normalizeDamageValue(damageValue);
    if (columns.length === 0 || remainingDamage === 0) {
        return damageGrid;
    }
    const startIdx = determineStartIndex(columns.length, startColumn);
    distributeDamageCircular(columns, remainingDamage, startIdx);
    return damageGrid;
}

/**
 * Checks whether every cell in every column is destroyed.
 *
 * @param {{ columns?: Array<{ cells?: { destroyed: boolean }[] }> }} damageGrid
 *   The grid to inspect.
 * @returns {boolean} True if all existing cells are marked destroyed, false otherwise.
 */
export function isAllDestroyed(damageGrid) {
    return Array.isArray(damageGrid.columns) &&
        damageGrid.columns.every(column => {
            const cells = Array.isArray(column.cells) ? column.cells : [];
            return cells.every(cell => cell.destroyed === true);
        });
}

/**
 * @param {{ columns?: { cells?: { destroyed: boolean }[] }[] }} damageGrid
 * @returns {boolean}
 */
export function updateIsGridDestroyed(damageGrid) {
    updateDamageGrid(damageGrid);
    return isAllDestroyed(damageGrid);
}

/**
 * @param {{ columns: { cells: { type: string, destroyed: boolean }[] }[] }} damageGrid
 * @param {string} targetType
 * @returns {boolean}
 */
export function areAllCellsOfTypeDestroyed(damageGrid, targetType) {
    const lower = targetType.toLowerCase();

    //Builds a sub grid to reuse isAllDestroyed method
    let totalMatched = 0;
    const filteredGrid = {
        columns: damageGrid.columns.map(column => {
            const matched = column.cells.filter(cell => cell.type.toLowerCase() === lower);
            totalMatched += matched.length;
            return {cells: matched};
        })
    };

    if (totalMatched === 0) {
        return false;
    }

    return isAllDestroyed(filteredGrid);
}

/**
 * Prompt the user for a bonus and return the full roll formula.
 * @param {string} defaultModifiers – e.g. "2+3"
 * @returns {Promise<string>} A formula like "2d6+2+3" or "3d6kh2+2+3"
 */
export async function promptBonus(defaultModifiers) {
    const t = key => game.i18n.localize(key);
    const bonusOf = button => button.form.elements.bonus.value.trim() || 0;

    const formula = await foundry.applications.api.DialogV2.wait({
        window: {title: t("IKRPG.Dialog.Bonus.Title")},
        content: `
        <div>
          <label>${t("IKRPG.Dialog.Bonus.Label")}
            <input type="text" name="bonus" value="" placeholder="0" style="width:100%;" autofocus />
          </label>
        </div>
      `,
        buttons: [
            {
                action: "roll",
                label: t("IKRPG.Dialog.Bonus.Roll"),
                icon: "fa-solid fa-dice",
                default: true,
                callback: (event, button) => `2d6+${defaultModifiers}+${bonusOf(button)}`
            },
            {
                action: "boost",
                label: t("IKRPG.Dialog.Bonus.Boost"),
                icon: "fa-solid fa-bolt",
                callback: (event, button) => `3d6kh2+${defaultModifiers}+${bonusOf(button)}`
            }
        ],
        rejectClose: false
    });

    // If the dialog is closed, use a normal roll with the default modifiers
    return formula ?? `2d6+${defaultModifiers}`;
}

// Damage grid editing and system status

const cloneGrid = grid => JSON.parse(JSON.stringify(grid));

function isBlankType(type) {
    return typeof type !== "string" || ["", BLANK_TYPE].includes(type.trim().toLowerCase());
}

function withCell(grid, columnIndex, rowIndex, change) {
    const copy = updateDamageGrid(cloneGrid(grid));
    const cell = copy.columns[columnIndex]?.cells[rowIndex];
    if (cell) change(cell);
    return copy;
}

/** Returns a copy of the grid with the box destroyed or repaired. The given grid is not changed. */
export function toggleCellDestroyed(grid, columnIndex, rowIndex) {
    return withCell(grid, columnIndex, rowIndex, cell => { cell.destroyed = !cell.destroyed; });
}

/** Returns a copy of the grid with every box repaired. The given grid is not changed. */
export function repairAllCells(grid) {
    const copy = updateDamageGrid(cloneGrid(grid));
    for (const column of copy.columns) {
        for (const cell of column.cells) cell.destroyed = false;
    }
    return copy;
}

/**
 * Returns a copy of the grid with the box set to the given type ("blank" or a code from GRID_SYSTEMS).
 * The given grid is not changed. An unknown type changes nothing.
 */
export function setCellTypeAt(grid, columnIndex, rowIndex, type) {
    const valid = type === BLANK_TYPE || GRID_SYSTEMS.includes(type);
    return withCell(grid, columnIndex, rowIndex, cell => { if (valid) cell.type = type; });
}

/**
 * Returns a copy of the grid with the column resized from the top: new blank boxes are added above and
 * removed boxes are taken from the top, so the bottom boxes (usually systems) are kept.
 * Damage also fills a column from the top.
 */
export function setColumnHeight(grid, columnIndex, height) {
    const copy = updateDamageGrid(cloneGrid(grid));
    const column = copy.columns[columnIndex];
    if (!column || !Number.isFinite(Number(height))) return copy;

    const newHeight = Math.max(0, Math.floor(Number(height)));
    if (newHeight > column.cells.length) {
        column.cells.unshift(...Array.from({length: newHeight - column.cells.length}, () => ({...DEFAULT_CELL})));
    } else {
        column.cells.splice(0, column.cells.length - newHeight);
    }
    column.height = newHeight;
    return copy;
}

/** @returns {number} How many boxes are destroyed. */
export function countDestroyedCells(grid) {
    return (grid?.columns ?? []).reduce((total, column) =>
        total + (column.cells ?? []).filter(cell => cell.destroyed === true).length, 0);
}

/**
 * Systems whose boxes are all destroyed. A system with no boxes in the grid is never crippled.
 *
 * @param {object} grid
 * @returns {string[]} Codes from GRID_SYSTEMS.
 */
export function getCrippledSystems(grid) {
    if (!Array.isArray(grid?.columns)) return [];
    const normalized = updateDamageGrid(cloneGrid(grid));
    return GRID_SYSTEMS.filter(system => areAllCellsOfTypeDestroyed(normalized, system));
}

/**
 * Applies damage on a copy of the grid, starting at the given column and moving right when it fills up.
 *
 * @param {object} grid - The current grid. It is not changed.
 * @param {number} damage - Boxes to destroy.
 * @param {number} [startColumn] - Zero-based column. Random if omitted.
 * @returns {{grid: object, boxesDestroyed: number, overflow: number, crippled: string[], newlyCrippled: string[]}}
 */
export function dealDamageToGrid(grid, damage, startColumn) {
    const before = updateDamageGrid(cloneGrid(grid));
    const crippledBefore = getCrippledSystems(before);
    const after = applyDamageToGrid(cloneGrid(before), damage, startColumn);
    const boxesDestroyed = countDestroyedCells(after) - countDestroyedCells(before);
    const crippled = getCrippledSystems(after);

    return {
        grid: after,
        boxesDestroyed,
        overflow: Math.max(0, Math.floor(damage) - boxesDestroyed),
        crippled,
        newlyCrippled: crippled.filter(system => !crippledBefore.includes(system))
    };
}

/**
 * The box types to choose from when editing: blank first, then the core systems, then the special ones.
 *
 * @returns {{code: string, special: boolean}[]}
 */
export function getGridPalette() {
    return [
        {code: BLANK_TYPE, special: false},
        ...GRID_CORE_SYSTEMS.map(code => ({code, special: false})),
        ...GRID_SPECIAL_SYSTEMS.map(code => ({code, special: true}))
    ];
}

/**
 * Prepares the grid for the sheet template. `systems` lists only the systems this grid has boxes for.
 *
 * @param {object} grid
 * @returns {{columns: {index: number, number: number, height: number, cells: {row: number, type: string, letter: string, destroyed: boolean}[]}[],
 *            systems: {code: string, crippled: boolean}[]}}
 */
/**
 * Counts the boxes of a damage grid. Every box counts, whatever its system type.
 * @returns {{active: number, total: number}} boxes not destroyed yet, and all boxes
 */
export function countGridBoxes(grid) {
    const {columns} = updateDamageGrid(cloneGrid(grid ?? {}));
    const boxes = columns.flatMap(column => column.cells);
    return {active: boxes.filter(cell => cell.destroyed !== true).length, total: boxes.length};
}

export function getGridView(grid) {
    const normalized = updateDamageGrid(cloneGrid(grid ?? {}));
    const crippled = getCrippledSystems(normalized);
    return {
        columns: normalized.columns.map((column, index) => ({
            index,
            number: index + 1,
            height: column.height,
            cells: column.cells.map((cell, row) => ({
                row,
                type: cell.type,
                letter: GRID_SYSTEMS.includes(String(cell.type).trim().toUpperCase()) ? String(cell.type).trim().toUpperCase() : "",
                destroyed: cell.destroyed === true
            }))
        })),
        systems: GRID_SYSTEMS
            .filter(code => normalized.columns.some(column => column.cells.some(cell => String(cell.type).trim().toUpperCase() === code)))
            .map(code => ({code, crippled: crippled.includes(code)}))
    };
}
