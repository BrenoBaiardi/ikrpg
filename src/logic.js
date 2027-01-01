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

/** Title shown on both messages of an attack: the dice and the result against each target. */
const attackTitle = item =>
    `<h3 class="ikrpg-chat-title">${game.i18n.format("IKRPG.Chat.Attack.Result", {itemName: escapeText(item.name)})}</h3>`;

async function sendAttackToChat(roll, actor, item) {
    await roll.toMessage({
        speaker: ChatMessage.getSpeaker({actor}),
        flavor: attackTitle(item)
    });
    return roll;
}

export function buildHitResult(targets, roll) {
    return targets.map(t => {
        const targetActor = t.actor;
        const targetDef = targetActor?.system?.derivedAttributes?.DEF ?? 0;
        const success = roll.total >= targetDef;
        const verdict = success
            ? `<strong class="ikrpg ikrpg-hit">${game.i18n.localize("IKRPG.Chat.Attack.Hit")}</strong>`
            : `<strong class="ikrpg ikrpg-miss">${game.i18n.localize("IKRPG.Chat.Attack.Miss")}</strong>`;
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
                ${attackTitle(item)}
                ${results}
            `
        });
    }
}

/**
 * Posts the card of a weapon or spell: title, targeted tokens and the Attack and Damage buttons.
 *
 * @param {object} card
 * @param {Actor} card.actor - In whose name the message is sent.
 * @param {Item} card.item
 * @param {string} card.cssClass - "chat-weapon-roll" or "chat-spell-roll".
 * @param {string} card.title - Already escaped HTML.
 */
export function sendRollCard({actor, item, cssClass, title}) {
    const targets = Array.from(game.user.targets);

    const formattedTargets = targets.map(t => `<strong>${escapeText(t.name)}</strong>`).join(", ");
    const targetInfo = targets.length > 0
        ? `<p>${game.i18n.format("IKRPG.Chat.Target.List", {formattedTargets: formattedTargets})}</p>`
        : `<p>${game.i18n.format("IKRPG.Chat.Target.Empty")}</p>`;

    const content = `
        <div class="${cssClass}">
            <h3 class="ikrpg-chat-title">${title}</h3>
            ${targetInfo}
            <div class="ikrpg ikrpg-chat-buttons">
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

export async function handleItemRoll(item, actor) {
    sendRollCard({actor, item, cssClass: "chat-weapon-roll", title: escapeText(item.name)});
}

export async function handleSpellRoll(item, actor) {
    // NPCs have no focus or fatigue to spend, so they can always cast
    if (actor.type === "npc" || checkFocus(actor, item.system.cost) || actor.system.fatigue.enabled){
        if (item.system.offensive) {
            const title = game.i18n.format("IKRPG.Chat.Card.Casting", {name: escapeText(item.name)});
            sendRollCard({actor, item, cssClass: "chat-spell-roll", title});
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
        <div class="ikrpg ikrpg-bonus">
          <label>${t("IKRPG.Dialog.Bonus.Label")}
            <input type="text" name="bonus" value="" placeholder="0" autofocus />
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

export {
    GRID_CORE_SYSTEMS,
    GRID_SPECIAL_SYSTEMS,
    GRID_SYSTEMS,
    normalizeDamageGrid as updateDamageGrid,
    applyDamageToGridData as applyDamageToGrid,
    isAllDestroyed,
    updateIsGridDestroyed,
    areAllCellsOfTypeDestroyed,
    toggleCellDestroyed,
    repairAllCells,
    setCellTypeAt,
    setColumnHeight,
    countDestroyedCells,
    getCrippledSystems,
    dealDamageToGrid,
    getGridPalette,
    countGridBoxes,
    getGridView
} from "./damage-grid.js";
