import {chassisTokenSize} from "./rules.js";
import {regenerateFatigue, clearFocus, addFocus} from "./fatigue-focus.js";
import {handleDamageRoll, handleAttackRoll} from "./roll-handlers.js";

/** `preCreateActor`: sets the token defaults of each actor type. */
export function onPreCreateActor(actor, data, options, userId) {
    const commonConfig = {
        bar1: {attribute: "hp"}
    };

    if (actor.type === "character") {
        actor.updateSource({
            prototypeToken: {
                ...commonConfig,
                actorLink: true,
                displayName: CONST.TOKEN_DISPLAY_MODES.HOVER,
                displayBars: CONST.TOKEN_DISPLAY_MODES.OWNER
            }
        });
    }

    if (actor.type === "steamjack") {
        const chassisSize = data.system?.chassisSize ?? "light";
        const size = chassisTokenSize(chassisSize);

        actor.updateSource({
            prototypeToken: {
                width: size,
                height: size,
                actorLink: true,
                displayName: CONST.TOKEN_DISPLAY_MODES.HOVER,
                displayBars: CONST.TOKEN_DISPLAY_MODES.OWNER
            }
        });
    }

    if (actor.type === "npc") {
        actor.updateSource({
            prototypeToken: {
                ...commonConfig,
                actorLink: false
            }
        });
    }
}

/** `updateActor`: resizes steamjack tokens when the chassis changes. */
export async function onUpdateActor(actor, updateData, options, userId) {
    if (actor.type !== "steamjack") return;

    // Check whether chassisSize changed
    const newSize = foundry.utils.getProperty(updateData, "system.chassisSize");
    if (!newSize) return;

    const size = chassisTokenSize(newSize);

    actor.update({
        "prototypeToken.width": size,
        "prototypeToken.height": size,
    });
    // Update the active tokens on the canvas
    const tokensToUpdate = canvas.tokens.placeables.filter(t => t.actor?.id === actor.id);

    for (const token of tokensToUpdate) {
        await token.document.update({
            width: size,
            height: size
        });
    }
}

/** `updateCombat`: focus and fatigue at the start and end of turns. */
export async function onUpdateCombat(combat, changed) {
    if (!("turn" in changed)) return;

    // The hook runs on every connected client; only one of them may change the actors
    if (!game.user.isActiveGM) return;

    const combatant = combat.combatant;
    if (!combatant) return;

    // End of the previous turn
    const previousActor = combat.combatants.get(combat.previous?.combatantId)?.actor;
    if (previousActor?.type === "character" && previousActor.system.focus.enabled) {
        await clearFocus(previousActor);
    }

    // Start of the current turn
    const actor = combatant.actor;
    if (actor?.type === "character" && actor.system.fatigue.enabled) {
        await regenerateFatigue(actor);
    }
    if (actor?.type === "character" && actor.system.focus.enabled) {
        await addFocus(actor);
    }
}

// `html` is an HTMLElement since v13 (the old renderChatMessage hook passed jQuery)
/** `renderChatMessageHTML`: binds the buttons of the chat cards. */
export function onRenderChatMessage(message, html, data) {
    const onClick = (selector, handler) => {
        html.querySelectorAll(selector).forEach(element => element.addEventListener("click", handler));
    };

    // Attack button
    onClick(".attack-roll", event => handleAttackRoll(event, message));

    // Damage button
    onClick(".damage-roll", event => handleDamageRoll(event, message));

    // Apply damage button
    onClick(".apply-damage", async ev => {
        ev.preventDefault();
        const targetId = ev.currentTarget.dataset.targetId;
        const damage = Number(ev.currentTarget.dataset.damage);

        const token = canvas.tokens.get(targetId);
        const actor = token?.actor;

        if (!actor) {
            ui.notifications.error(game.i18n.localize("IKRPG.Notify.TargetNotFound"));
            return;
        }

        if (typeof actor.applyDamage === "function") {
            actor.applyDamage(damage);
        } else {
            ui.notifications.warn(game.i18n.localize("IKRPG.Notify.NoDamageSupport"));
        }
    });

}
