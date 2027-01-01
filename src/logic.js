import {getAttributeValue} from "./rules.js";
import {useFocus, checkFocus, increaseFatigue} from "./fatigue-focus.js";
import {escapeText, sendApplyDamageCard, sendAttackToChat, sendRollCard, sendAttackResults} from "./chat-cards.js";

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

    if (targets.length > 0) sendApplyDamageCard({actor, item, targets, total: damageRoll.total});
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

    if (targets.length > 0) sendAttackResults({actor, item, targets, roll});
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
    normalizeDamageGrid,
    applyDamageToGridData,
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
export {
    getAttributeValue,
    chassisTokenSize,
    calculateDamage,
    calculateDerivedAttributes,
    isOverrideSet,
    applyDerivedOverrides,
    MOVEMENT_COLORS,
    getMovementColor,
    getSnappedRotation
} from "./rules.js";
export {
    escapeText,
    sendApplyDamageCard,
    sendAttackToChat,
    buildHitResult,
    sendAttackResults,
    sendRollCard
} from "./chat-cards.js";
export {
    useFocus,
    checkFocus,
    increaseFatigue,
    shouldRollFatigue,
    performFatigueRoll,
    sendFatigueRollToChat,
    isExhausted,
    handleFatigueFailure,
    handleFatigueSuccess,
    fatigueRoll,
    regenerateFatigue,
    applyExhaustedStatus,
    clearFocus,
    addFocus
} from "./fatigue-focus.js";
