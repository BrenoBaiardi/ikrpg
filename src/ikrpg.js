import {chassisTokenSize} from "./rules.js";
import {regenerateFatigue, clearFocus, addFocus} from "./fatigue-focus.js";
import {handleDamageRoll, skillLabel, handleAttackRoll} from "./roll-handlers.js";
import {IKRPGActor} from "./actor.js";
import {IKRPGActorSheet} from "./sheets/character-sheet.js";
import {IKRPGSteamjackSheet} from "./sheets/steamjack-sheet.js";
import {IKRPGBasicNPCSheet} from "./sheets/npc-sheet.js";
import {IKRPGItemSheet} from "./sheets/item-sheet.js";
import {onControlToken} from "./hud.js";
import {onUpdateToken, addDirectionIndicator} from "./token-indicators.js";
import {IKRPGTokenRuler} from "./token-ruler.js";

// The sheet bases and the sheet registry live under the foundry namespace since v13
const {ActorSheet, ItemSheet} = foundry.appv1.sheets;


// ================================
// 📦 SYSTEM CONFIGURATION
// ================================
Hooks.once("init", function () {
    CONFIG.Actor.documentClass = IKRPGActor;
    CONFIG.Token.rulerClass = IKRPGTokenRuler;

    // Status effects
    CONFIG.statusEffects.push({
        id: "exhausted",
        name: "IKRPG.Status.Exhausted",    // translation key
        img: "systems/ikrpg/icons/exhausted.svg"
    });

    // Register a Handlebars helper for localization
    Handlebars.registerHelper("t", (key) => {
        return game.i18n.localize(key);
    });

    // Skills are stored by a stable id (for example "GreatWeapon") and shown translated
    Handlebars.registerHelper("skillLabel", skillLabel);

    CONFIG.Combat.initiative = {
        formula: "2d6 + @init",
        decimals: 0
    };

    const {DocumentSheetConfig} = foundry.applications.apps;
    DocumentSheetConfig.unregisterSheet(Actor, "core", ActorSheet);
    DocumentSheetConfig.registerSheet(Actor, "ikrpg", IKRPGActorSheet, {
        types: ["character"],
        makeDefault: true
    });
    DocumentSheetConfig.registerSheet(Actor, "ikrpg", IKRPGSteamjackSheet, {
        types: ["steamjack"],
        makeDefault: true
    });
    DocumentSheetConfig.registerSheet(Actor, "ikrpg", IKRPGBasicNPCSheet, {
        types: ["npc"],
        makeDefault: true
    });
    DocumentSheetConfig.unregisterSheet(Item, "core", ItemSheet);
    DocumentSheetConfig.registerSheet(Item, "ikrpg", IKRPGItemSheet, {
        makeDefault: true
    });
});

Hooks.on("updateToken", onUpdateToken);

Hooks.on("controlToken", onControlToken);

// =======================
//  Helpers
// =======================
Handlebars.registerHelper('tagsToString', function (tags) {
    if (Array.isArray(tags)) {
        return tags.join(", ");
    }
    return "";
});

Hooks.on("refreshToken", addDirectionIndicator);

// ================================
//             Actors
// ================================
Hooks.on("preCreateActor", (actor, data, options, userId) => {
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
});

Hooks.on("updateActor", async (actor, updateData, options, userId) => {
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
});

Hooks.on("updateCombat", async (combat, changed) => {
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
});


// `html` is an HTMLElement since v13 (the old renderChatMessage hook passed jQuery)
Hooks.on("renderChatMessageHTML", (message, html, data) => {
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

});
