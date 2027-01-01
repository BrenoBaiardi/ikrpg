import {escapeText} from "./chat-cards.js";

// Resources of Will Weavers (fatigue) and Focusers (focus).

export async function useFocus(actor, cost) {
    if (!actor.system.focus.enabled) return 0;
    const current = actor.system.focus.value;
    const newValue = current - cost;
    if (newValue < 0) { // focus cannot be overspent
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

export async function increaseFatigue(actor, cost) {
    if (!actor.system.fatigue.enabled) return;
    const current = actor.system.fatigue.value;
    const newValue = current + cost;
    const exceedsMax = newValue > actor.system.fatigue.max;
    if (exceedsMax) { // above the maximum (ARC x 2): stored, but there is no rule for it yet, so no roll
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
