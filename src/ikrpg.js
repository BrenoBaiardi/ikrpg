import {skillLabel} from "./roll-handlers.js";
import {IKRPGActor} from "./actor.js";
import {IKRPGActorSheet} from "./sheets/character-sheet.js";
import {IKRPGSteamjackSheet} from "./sheets/steamjack-sheet.js";
import {IKRPGBasicNPCSheet} from "./sheets/npc-sheet.js";
import {IKRPGItemSheet} from "./sheets/item-sheet.js";
import {onControlToken} from "./hud.js";
import {onUpdateToken, addDirectionIndicator} from "./token-indicators.js";
import {onPreCreateActor, onUpdateActor, onUpdateCombat, onRenderChatMessage} from "./hooks.js";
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
Hooks.on("preCreateActor", onPreCreateActor);

Hooks.on("updateActor", onUpdateActor);

Hooks.on("updateCombat", onUpdateCombat);


Hooks.on("renderChatMessageHTML", onRenderChatMessage);
