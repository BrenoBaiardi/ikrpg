import {
    calculateDamage,
    dealDamageToGrid,
    getCrippledSystems,
    getGridView,
    toggleCellDestroyed,
    repairAllCells,
    setCellTypeAt,
    getGridPalette,
    setColumnHeight,
    calculateDerivedAttributes,
    applyDerivedOverrides,
    isOverrideSet,
    getSnappedRotation,
    handleDamageRoll,
    handleAttackRoll,
    regenerateFatigue,
    promptBonus,
    escapeText,
    countGridBoxes,
    skillLabel,
    addFocus,
    clearFocus,
    handleSpellRoll, handleItemRoll
} from "./logic.js";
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

Hooks.on("updateToken", async (document, changes, options, userId) => {
    const token = canvas.tokens.get(document.id);
    if (token) {
        token.once("refresh", () => {
            addDirectionIndicator(token);
        });
    }
});

// =======================
//  HUD
// =======================

Hooks.on("controlToken", (token, controlled) => {
    $("#ikrpg-token-hud").remove();

    if (!controlled || !token.actor) return;

    const actor = token.actor;
    const hud = $(`
    <div id="ikrpg-token-hud" style="
      position: absolute; top: 10px; left: 50%; transform: translateX(-50%);
      background: rgba(0,0,0,0.8); padding: 8px; border-radius: 10px;
      z-index: 100; min-width: 300px; font-family: sans-serif; color: white;
    "></div>
  `).appendTo(document.body);

    // Group items by type
    const grouped = {};
    for (const item of actor.items) {
        const type = item.type;
        if (!grouped[type]) grouped[type] = [];
        grouped[type].push(item);
    }

    // Ordered list of the categories to show
    const categories = [
        {key: "meleeWeapon", label: game.i18n.localize("IKRPG.Hud.Melee")},
        {key: "rangedWeapon", label: game.i18n.localize("IKRPG.Hud.Ranged")},
        {key: "spell", label: game.i18n.localize("IKRPG.Hud.Spell")},
        {key: "equipment", label: game.i18n.localize("IKRPG.Hud.Equipment")},
    ];

    // Create a section for each category
    for (const cat of categories) {
        const items = grouped[cat.key];
        if (!items || items.length === 0) continue;

        const section = $(`
      <div class="hud-section" style="margin-bottom: 6px;">
        <div class="hud-header" style="cursor: pointer; font-weight: bold; padding: 4px 6px; background: #222; border-radius: 4px;">
          ▶ ${cat.label}
        </div>
        <div class="hud-items" style="display: none; margin-top: 4px;"></div>
      </div>
    `);

        const itemContainer = section.find(".hud-items");

        for (const item of items) {
            const btn = $(`
        <button style="background: #444; border: none; color: white; padding: 4px 6px; margin: 2px 0; border-radius: 4px; width: 100%; text-align: left;">
          ${escapeText(item.name)}
        </button>
      `);

            btn.click(() => {
                const handler = item.type === "spell" ? handleSpellRoll : handleItemRoll;
                handler(item, actor);
            });
            itemContainer.append(btn);
        }

        // Expand/collapse logic
        const header = section.find(".hud-header");
        header.click(() => {
            const visible = itemContainer.is(":visible");
            itemContainer.toggle(!visible);
            header.html(`${visible ? "▶" : "▼"} ${cat.label}`);
        });

        hud.append(section);
    }
});


// =======================
//  Helpers
// =======================
Handlebars.registerHelper('tagsToString', function (tags) {
    if (Array.isArray(tags)) {
        return tags.join(", ");
    }
    return "";
});

Hooks.on("refreshToken", (token) => {
    addDirectionIndicator(token);
});

function addDirectionIndicator(token) {
    if (!token) return;

    // Remove previous drawings
    if (token.directionIndicator) {
        token.removeChild(token.directionIndicator);
        token.directionIndicator.destroy();
    }
    if (token.rearIndicator) {
        token.removeChild(token.rearIndicator);
        token.rearIndicator.destroy();
    }

    let arrowWidth = 30;
    let arrowHeight = 65 * token.h/120;
    let arrowBaseHeight = 50 * token.h/120;
    const mainArrow = new PIXI.Graphics();
    mainArrow.beginFill(0xEEFFEE, 0.8);
    mainArrow.lineStyle(1, 0x000000, 1);
    mainArrow.moveTo(-arrowWidth, arrowBaseHeight);
    mainArrow.lineTo(arrowWidth, arrowBaseHeight);
    mainArrow.lineTo(0, arrowHeight);
    mainArrow.lineTo(-arrowWidth, arrowBaseHeight);
    mainArrow.endFill();

    let backLargeWidth = 84
    let backSmallWidth = 44
    let backHeight = 75
    const backArrow = new PIXI.Graphics();
    backArrow.beginFill(0xff8f17, 0.3);
    backArrow.lineStyle(1, 0x000000, 1);
    backArrow.moveTo(-backLargeWidth, 0);
    backArrow.lineTo(-backSmallWidth, -backHeight);
    backArrow.lineTo(backSmallWidth, -backHeight);
    backArrow.lineTo(backLargeWidth, 0);
    backArrow.lineTo(-backLargeWidth, 0);
    backArrow.endFill();

    // Compute the token rotation
    const snappedRotation = getSnappedRotation(token.document.rotation, canvas.scene.grid.type);
    const radians = snappedRotation * (Math.PI / 180);

    // Apply the rotation to the front and rear arrows
    mainArrow.rotation = radians;
    backArrow.rotation = radians; // 180° opposite

    // Place the arrows at the token center
    const centerX = token.w / 2;
    const centerY = token.h / 2;
    mainArrow.position.set(centerX, centerY);
    backArrow.position.set(centerX, centerY);

    // Add the rear arrow behind the token and the main arrow in front
    token.addChildAt(backArrow, 0);  // Rear arrow goes behind
    token.addChild(mainArrow);        // Main arrow goes on top

    token.directionIndicator = mainArrow;
    token.rearIndicator = backArrow;
}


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
        const size = chassisSize === "heavy" ? 3 : 2;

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

    const size = newSize === "heavy" ? 3 : 2;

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

class IKRPGActor extends Actor {
    prepareData() {
        super.prepareData();
        const data = this.system;

        // Steamjack derived attributes are filled in manually, so they are not computed here.
        if (this.type === "character" || this.type === "npc") {
            this.updateArmorData(data);
        }

        // NPC values typed in by the GM replace the computed ones; blank fields keep the calculation
        if (this.type === "npc") {
            this.computedDerived = {...data.derivedAttributes};
            data.derivedAttributes = applyDerivedOverrides(data.derivedAttributes, data.derivedOverrides);
            data.movement.current = data.derivedAttributes.MOVE;
        }

        // Steamjack health estimate: the boxes of the damage grid that are still working
        if (this.type === "steamjack") {
            const {active, total} = countGridBoxes(data.damageGrid);
            data.hp = {value: active, max: total};
        }

        if (this.type === "character") {
            this.updateCharacterHp(data);
            this.prepareFatigue(data);
            this.prepareFocus(data)
        }
    }

    /** Saves the health estimate together with every change to the damage grid. */
    async _preUpdate(changes, options, user) {
        const allowed = await super._preUpdate?.(changes, options, user);
        if (allowed === false) return false;
        if (this.type !== "steamjack") return;

        const grid = foundry.utils.getProperty(changes, "system.damageGrid") ?? changes["system.damageGrid"];
        if (!grid) return;
        const {active, total} = countGridBoxes(grid);
        changes["system.hp.value"] = active;
        changes["system.hp.max"] = total;
    }

    prepareFatigue(data) {
        if (!data.fatigue.enabled) return;
        data.fatigue.max = data.secondaryAttributes.ARC * 2;
    }

    prepareFocus(data) {
        if (!data.focus.enabled) return;
        data.focus.max = data.secondaryAttributes.ARC;
    }

    updateCharacterHp(data) {
        const agl = data.mainAttributes.AGL;
        const phy = data.mainAttributes.PHY;
        const int = data.mainAttributes.INT;

        data.hp.max = phy + int + agl;
    }

    updateArmorData(data) {
        // ===== Armor integration =====
        // Uses first armor found for now
        const equippedArmors = this.items.filter(i => i.type === "armor" && i.system.isEquipped);

        const totalArmorBonus = equippedArmors.reduce((sum, armor) => sum + (armor.system.armorBonus || 0), 0);
        const totalArmorDefPenalty = equippedArmors.reduce((sum, armor) => sum + (armor.system.defPenalty || 0), 0); //treated in html to always be converted to negative or 0
        const totalArmorSpdPenalty = equippedArmors.reduce((sum, armor) => sum + (armor.system.spdPenalty || 0), 0); //treated in html to always be converted to negative or 0

        data.derivedAttributes = calculateDerivedAttributes(data, {
            speedPenalty: totalArmorSpdPenalty,
            armorBonus: totalArmorBonus,
            defPenalty: totalArmorDefPenalty
        });

        data.movement = {
            base: data.movement.base,
            bonus: 0,
            penalty: totalArmorSpdPenalty,
            current: data.derivedAttributes.MOVE
        };
    }

    getRollData() {
        const data = super.getRollData();
        data.init = this.system.derivedAttributes?.INIT || 0;
        return data;
    }

    /** Codes of the damage grid systems that are fully destroyed. Empty for actors without a grid. */
    get crippledSystems() {
        return this.type === "steamjack" ? getCrippledSystems(this.system.damageGrid) : [];
    }

    /** @param {string} system - A code from GRID_SYSTEMS. */
    isSystemCrippled(system) {
        return this.crippledSystems.includes(system);
    }

    async applyDamage(amount) {
        if (this.type === "steamjack") return this.applyDamageToGrid(amount);

        const hp = foundry.utils.duplicate(this.system.hp);
        const arm = this.system.derivedAttributes?.ARM || 0;
        const {damageTaken, newHP} = calculateDamage(hp.value, arm, amount);
        await this.update({"system.hp.value": newHP});

        ChatMessage.create({
            speaker: ChatMessage.getSpeaker({actor: this}),
            content: game.i18n.format("IKRPG.Chat.Damage.Applied", {
                name: escapeText(this.name),
                damageTaken: damageTaken,
                damageInput: amount,
                armUsed: arm,
                hpAfter: newHP
            })
        });

        return {
            originalHP: hp.value,
            armUsed: arm,
            damageInput: amount,
            damageApplied: damageTaken,
            hpAfter: newHP
        };
    }

    /**
     * Steamjacks have no HP: the damage left after ARM destroys damage grid boxes, starting at a column
     * chosen by a d6 and moving right when it fills up.
     * Fires the `ikrpg.systemsCrippled` hook with (actor, {crippled, newlyCrippled}) when a system is crippled.
     */
    async applyDamageToGrid(amount) {
        const arm = this.system.derivedAttributes?.ARM || 0;
        const {damageTaken} = calculateDamage(0, arm, amount);
        const speaker = ChatMessage.getSpeaker({actor: this});
        const info = {name: escapeText(this.name), damageInput: amount, armUsed: arm, damageTaken};

        if (damageTaken === 0) {
            ChatMessage.create({speaker, content: game.i18n.format("IKRPG.Chat.GridDamage.Absorbed", info)});
            return {armUsed: arm, damageInput: amount, damageApplied: 0, boxesDestroyed: 0, overflow: 0, column: null, crippled: this.crippledSystems, newlyCrippled: []};
        }

        const roll = new Roll("1d6");
        await roll.evaluate();
        await roll.toMessage({speaker, flavor: game.i18n.format("IKRPG.Chat.GridDamage.ColumnRoll", info)});
        const column = roll.total;

        const result = dealDamageToGrid(this.system.damageGrid, damageTaken, column - 1);
        await this.update({"system.damageGrid": result.grid});

        let content = game.i18n.format("IKRPG.Chat.GridDamage.Applied", {...info, column, boxes: result.boxesDestroyed});
        if (result.newlyCrippled.length) {
            const systems = result.newlyCrippled.map(code => game.i18n.localize(`IKRPG.DamageGrid.System.${code}`)).join(", ");
            content += `<br>${game.i18n.format("IKRPG.Chat.GridDamage.Crippled", {systems})}`;
        }
        ChatMessage.create({speaker, content});

        if (result.newlyCrippled.length) {
            Hooks.callAll("ikrpg.systemsCrippled", this, {crippled: result.crippled, newlyCrippled: result.newlyCrippled});
        }

        return {
            armUsed: arm,
            damageInput: amount,
            damageApplied: damageTaken,
            boxesDestroyed: result.boxesDestroyed,
            overflow: result.overflow,
            column,
            crippled: result.crippled,
            newlyCrippled: result.newlyCrippled
        };
    }
}

// ================================
//             Sheets
// ================================
class IKRPGBaseSheet extends ActorSheet {
    activateListeners(html) {
        super.activateListeners(html);

        // Edit and create items
        html.find(".item-edit").click(ev => {
            const li = ev.currentTarget.closest(".item");
            const item = this.actor.items.get(li.dataset.itemId);
            item.sheet.render(true);
        });

        html.find(".item-create").click(ev => {
            const type = ev.currentTarget.dataset.type || "equipment";
            const itemData = {
                name: game.i18n.format("IKRPG.Item.New", {type: game.i18n.localize(`TYPES.Item.${type}`)}),
                type: type,
                system: {}
            };
            this.actor.createEmbeddedDocuments("Item", [itemData]);
        });

        // HP Buttons
        html.find(".hp-plus").click(ev => {
            ev.preventDefault();
            const hp = foundry.utils.duplicate(this.actor.system.hp);
            if (hp.value < hp.max) {
                this.actor.update({"system.hp.value": hp.value + 1});
            }
        });

        html.find(".hp-minus").click(ev => {
            ev.preventDefault();
            const hp = foundry.utils.duplicate(this.actor.system.hp);
            if (hp.value > 0) {
                this.actor.update({"system.hp.value": hp.value - 1});
            }
        });

        // Focus Buttons
        html.find(".focus-plus").click(ev => {
            ev.preventDefault();
            this.actor.update({"system.focus.value": this.actor.system.focus.value + 1});
        });

        html.find(".focus-minus").click(ev => {
            this.actor.update({"system.focus.value": this.actor.system.focus.value - 1});
        });

        // Fatigue Buttons
        html.find(".fatigue-plus").click(ev => {
            ev.preventDefault();
            this.actor.update({"system.fatigue.value": this.actor.system.fatigue.value + 1});
        });

        html.find(".fatigue-minus").click(ev => {
            this.actor.update({"system.fatigue.value": this.actor.system.fatigue.value - 1});
        });

        html.find(".toggle-zero-skills").click(async ev => {
            const current = this.actor.getFlag("ikrpg", "showAllSkills") || false;
            const newVal = !current;
            await this.actor.setFlag("ikrpg", "showAllSkills", newVal);

            const wrapper = html.find(".skills-wrapper");
            const btn = $(ev.currentTarget);
            wrapper.toggleClass("skill-show-all", newVal);
            btn.text(newVal ? game.i18n.localize("IKRPG.Table.Header.HideSkills") : game.i18n.localize("IKRPG.Table.Header.ShowSkills"));
        });

        // Roll attributes
        html.find(".roll-attr").click(async ev => {
            // Ignores clicks from input
            if (ev.target.tagName.toLowerCase() === "input") return;

            ev.preventDefault();

            const attr = ev.currentTarget.dataset.attr;
            const value = this.actor.system.mainAttributes?.[attr]
                ?? this.actor.system.secondaryAttributes?.[attr]
                ?? this.actor.system.derivedAttributes?.[attr]
                ?? 0;

            const formula = await promptBonus(`${value}`);

            const roll = new Roll(formula);
            await roll.evaluate();
            roll.toMessage({
                speaker: ChatMessage.getSpeaker({actor: this.actor}),
                flavor: game.i18n.format("IKRPG.Chat.Fatigue.AttrRoll", {attribute: attr})
            });
        });

        // Roll skills
        html.find(".roll-skill").click(async ev => {
            ev.preventDefault();
            const idx = Number(ev.currentTarget.dataset.idx);
            const skill = this.actor.system.occupationalSkills?.[idx];

            const attrValue = this.actor.system.mainAttributes?.[skill.attr]
                ?? this.actor.system.secondaryAttributes?.[skill.attr]
                ?? 0;
            const level = skill.level || 0;

            const formula = await promptBonus(`${attrValue} + ${level}`);

            const roll = new Roll(formula);

            await roll.evaluate();
            roll.toMessage({
                speaker: ChatMessage.getSpeaker({actor: this.actor}),
                flavor: `${game.i18n.format("IKRPG.Table.Header.Skill")}: ${escapeText(skillLabel(skill.name))}`
            });
        });

        html.find(".roll-military-skill").click(async ev => {
            ev.preventDefault();
            const idx = Number(ev.currentTarget.dataset.idx);
            const skill = this.actor.system.militarySkills?.[idx];

            const attrValue = this.actor.system.mainAttributes?.[skill.attr]
                ?? this.actor.system.secondaryAttributes?.[skill.attr]
                ?? 0;
            const level = skill.level || 0;

            let formula = await promptBonus(`${attrValue} + ${level}`);

            const roll = new Roll(formula);
            await roll.evaluate();

            roll.toMessage({
                speaker: ChatMessage.getSpeaker({actor: this.actor}),
                flavor: `${game.i18n.format("IKRPG.Table.Header.MilSkill")}: ${escapeText(skillLabel(skill.name))}`
            });
        });

        html.find(".item-info").click(ev => {
            const li = ev.currentTarget.closest(".item");
            const item = this.actor.items.get(li.dataset.itemId);

            // Name and description
            let content = `<strong>${escapeText(item.name)}</strong>`;
            if (item.system.description) {
                content += `<br>${escapeText(item.system.description)}`;
            }

            // List of fields in order they will appear
            const fieldLabels = {
                skill: game.i18n.format("IKRPG.Table.Header.MilSkill"),
                cost: game.i18n.format("IKRPG.Table.Header.Cost"),
                pow: game.i18n.format("IKRPG.Table.Header.POW"),
                attackMod: game.i18n.format("IKRPG.Table.Header.AttackMod"),
                tags: game.i18n.format("IKRPG.Table.Header.Tags"),
                effectiveRange: game.i18n.format("IKRPG.Table.Header.EffectiveRange"),
                extremeRange: game.i18n.format("IKRPG.Table.Header.ExtremeRange"),
                AOE: game.i18n.format("IKRPG.Table.Header.AoE"),
                ammo: game.i18n.format("IKRPG.Table.Header.Ammo"),
                upkeep: game.i18n.format("IKRPG.Table.Header.Upkeep"),
                offensive: game.i18n.format("IKRPG.Table.Header.Offensive"),
                armorBonus: game.i18n.format("IKRPG.Sheet.Labels.ARM"),
                defPenalty: game.i18n.format("IKRPG.Sheet.Labels.DEF"),
                spdPenalty: game.i18n.format("IKRPG.Sheet.Labels.SPD")
            };

            // Attribute table
            let attrTable = `<table style="margin-top: 0.5em;">`;
            for (const [key, label] of Object.entries(fieldLabels)) {
                if (item.system[key] !== undefined && item.system[key] !== null && item.system[key] !== "") {
                    attrTable += `<tr><td><strong>${label}:</strong></td><td>${escapeText(item.system[key])}</td></tr>`;
                }
            }
            attrTable += `</table>`;

            content += attrTable;

            ChatMessage.create({
                speaker: ChatMessage.getSpeaker({ actor: this.actor }),
                content
            });
        });


        html.find(".item-delete").click(async ev => {
            ev.preventDefault();
            const li = ev.currentTarget.closest(".item");
            const itemId = li.dataset.itemId;
            const item = this.actor.items.get(itemId);
            if (!item) return;

            // Confirmation dialog
            const confirmed = await foundry.applications.api.DialogV2.confirm({
                window: {title: game.i18n.localize("IKRPG.Dialog.DeleteItem.Title")},
                content: `<p>${game.i18n.format("IKRPG.Dialog.DeleteItem.Content", {name: foundry.utils.escapeHTML(item.name)})}</p>`,
                yes: {label: game.i18n.localize("IKRPG.Dialog.DeleteItem.Confirm"), icon: "fa-solid fa-trash"},
                no: {label: game.i18n.localize("IKRPG.Dialog.DeleteItem.Cancel")},
                rejectClose: false
            });
            if (confirmed) await this.actor.deleteEmbeddedDocuments("Item", [itemId]);
        });
    }
}

class IKRPGItemSheet extends ItemSheet {
    static get defaultOptions() {
        return foundry.utils.mergeObject(super.defaultOptions, {
            classes: ["ikrpg", "sheet", "item", "spell"],
            template: "systems/ikrpg/templates/sheets/item-sheet.html",
            width: 400,
            height: 300
        });
    }

    async _updateObject(event, formData) {
        if (typeof formData["system.tags"] === "string") {
            formData["system.tags"] = formData["system.tags"]
                .split(",")
                .map(t => t.trim())
                .filter(t => t.length > 0);
        }
        return super._updateObject(event, formData);
    }

    getData() {
        const data = super.getData();
        data.system = this.item.system;

        // A weapon of an NPC (or one not owned yet) has a fixed attack value instead of skills
        const owner = this.item.parent;
        data.showAttackValue = !owner || owner.type === "npc";
        data.attackValueLabel = game.i18n.localize(
            this.item.type === "rangedWeapon" ? "IKRPG.Sheet.Item.AttackRAT" : "IKRPG.Sheet.Item.AttackMAT");
        return data;
    }
}

class IKRPGActorSheet extends IKRPGBaseSheet {
    static get defaultOptions() {
        return foundry.utils.mergeObject(super.defaultOptions, {
            classes: ["ikrpg", "sheet", "actor"],
            template: "systems/ikrpg/templates/sheets/actor-sheet.html",
            width: 1000,
            height: 1000,
            resizable: true,
            dragDrop: [],
            scrollY: [".sheet-body"],
            minWidth: 1000,
            minHeight: 1000,
            tabs: [
                {
                    navSelector: ".sheet-primary-tabs",
                    contentSelector: ".sheet-body",
                    initial: "attributes"
                },
                {
                    navSelector: ".sheet-item-tabs",
                    contentSelector: ".sheet-items",
                    initial: "melee"
                },
                {
                    navSelector: ".sheet-info-tabs",
                    contentSelector: ".info-tabs-body",
                    initial: "details"
                }
            ]
        });
    }

    getData() {
        const data = super.getData();
        data.system = this.actor.system;
        data.isCharacter = this.actor.type === "character";
        return data;
    }

    activateListeners(html) {
        super.activateListeners(html);

        const showAll = this.actor.getFlag("ikrpg", "showAllSkills") || false;
        html.find(".skills-wrapper").toggleClass("skill-show-all", showAll);
        html.find(".toggle-zero-skills").text(showAll ? game.i18n.localize("IKRPG.Table.Header.HideSkills") : game.i18n.localize("IKRPG.Table.Header.ShowSkills"));

        html.find(".item-roll").click(async ev => {
            ev.preventDefault();
            const li = ev.currentTarget.closest(".item");
            const item = this.actor.items.get(li.dataset.itemId);
            if (!item) return;

            handleItemRoll(item, this.actor)
        });

        html.find(".spell-roll").click(async ev => {
            ev.preventDefault();
            const li = ev.currentTarget.closest(".item");
            const item = this.actor.items.get(li.dataset.itemId);
            if (!item) return;
            handleSpellRoll(item, this.actor)
        });
    }
}

class IKRPGSteamjackSheet extends IKRPGBaseSheet {
    static get defaultOptions() {
        return foundry.utils.mergeObject(super.defaultOptions, {
            classes: ["ikrpg", "sheet", "steamjack"],
            template: "systems/ikrpg/templates/sheets/steamjack-sheet.html",
            width: 1000,
            height: 800,
            resizable: true,
            scrollY: [".sheet-body"],
        });
    }

    getData() {
        const data = super.getData();
        data.system = this.actor.system;
        data.isSteamjack = this.actor.type === "steamjack";
        data.items = this.actor.items;  // required by the template

        data.editGrid = this._editGrid === true;
        data.gridView = getGridView(this.actor.system.damageGrid);
        for (const system of data.gridView.systems) {
            system.name = game.i18n.localize(`IKRPG.DamageGrid.System.${system.code}`);
        }

        const brush = this._gridBrush ?? "L";
        data.paintingWith = game.i18n.format("IKRPG.Sheet.DamageGrid.Painting", {
            name: game.i18n.localize(brush === "blank" ? "IKRPG.Sheet.DamageGrid.Blank" : `IKRPG.DamageGrid.System.${brush}`)
        });
        data.palette = getGridPalette().map(({code, special}) => ({
            code,
            special,
            selected: code === brush,
            name: game.i18n.localize(code === "blank" ? "IKRPG.Sheet.DamageGrid.Blank" : `IKRPG.DamageGrid.System.${code}`)
        }));
        return data;
    }

    async _updateGrid(change, ...args) {
        if (this.isEditable === false) return;
        await this.actor.update({"system.damageGrid": change(this.actor.system.damageGrid, ...args)});
    }

    activateListeners(html) {
        super.activateListeners(html);

        // Damage grid: clicking a box destroys or repairs it, or changes its type while editing
        html.find(".grid-edit-toggle").click(ev => {
            ev.preventDefault();
            this._editGrid = !this._editGrid;
            this.render();
        });

        html.find(".grid-repair").click(async ev => {
            ev.preventDefault();
            if (this.isEditable === false) return;
            const confirmed = await foundry.applications.api.DialogV2.confirm({
                window: {title: game.i18n.localize("IKRPG.Sheet.DamageGrid.Repair.Title")},
                content: `<p>${game.i18n.localize("IKRPG.Sheet.DamageGrid.Repair.Confirm")}</p>`,
                rejectClose: false
            });
            if (confirmed) return this._updateGrid(repairAllCells);
        });

        html.find(".grid-brush").click(ev => {
            ev.preventDefault();
            this._gridBrush = ev.currentTarget.dataset.type;
            this.render();
        });

        html.find(".grid-cell").click(ev => {
            ev.preventDefault();
            const {col, row} = ev.currentTarget.dataset;
            if (!this._editGrid) return this._updateGrid(toggleCellDestroyed, Number(col), Number(row));
            return this._updateGrid(setCellTypeAt, Number(col), Number(row), this._gridBrush ?? "L");
        });

        html.find(".grid-height").change(ev => {
            const {col} = ev.currentTarget.dataset;
            return this._updateGrid(setColumnHeight, Number(col), ev.currentTarget.value);
        });

        html.find(".item-roll").click(async ev => {
            ev.preventDefault();

            const li = ev.currentTarget.closest(".item");
            const item = this.actor.items.get(li.dataset.itemId);
            if (!item) return;

            // Identify targets
            const targets = Array.from(game.user.targets);

            const formattedTargets = targets.map(t => `<strong>${escapeText(t.name)}</strong>`).join(", ");
            let targetInfo = targets.length > 0
                ? `<p>${game.i18n.format("IKRPG.Chat.Target.List", {formattedTargets: formattedTargets})}</p>`
                : `<p>${game.i18n.format("IKRPG.Chat.Target.Empty")}</p>`;

            const content = `
        <div class="chat-weapon-roll">
            <h3 class="ikrpg-chat-title">${game.i18n.format("IKRPG.Chat.Card.Attacking", {name: escapeText(item.name)})}</h3>
            ${targetInfo}
            <div style="display: flex; gap: 0.5rem; margin-top: 0.5rem;">
                <button type="button" class="attack-roll" data-item-id="${item.id}">🎯 ${game.i18n.localize("IKRPG.Chat.Button.Attack")}</button>
                <button type="button" class="damage-roll" data-item-id="${item.id}">💥 ${game.i18n.localize("IKRPG.Chat.Button.Damage")}</button>
            </div>
        </div>
    `;

            ChatMessage.create({
                speaker: ChatMessage.getSpeaker({actor: this.actor}),
                content: content
            });
        });
    }
}

// ================================
// 🧟 NPC SHEET
// ================================
class IKRPGBasicNPCSheet extends IKRPGBaseSheet {
    static get defaultOptions() {
        return foundry.utils.mergeObject(super.defaultOptions, {
            classes: ["ikrpg", "sheet", "npc"],
            template: "systems/ikrpg/templates/sheets/npc-sheet.html",
            width: 700,
            height: 750,
            dragDrop: [],
            resizable: true,
            minWidth: 600,
            minHeight: 500,
            scrollY: [".sheet-body"]
        });
    }

    getData() {
        const data = super.getData();
        data.system = this.actor.system;
        data.isNPC = this.actor.type === "npc";

        const ofTypes = (...types) => this.actor.items.filter(item => types.includes(item.type));
        const overrides = this.actor.system.derivedOverrides ?? {};
        const computed = this.actor.computedDerived ?? this.actor.system.derivedAttributes ?? {};
        data.derivedRows = Object.keys(this.actor.system.derivedAttributes ?? {}).map(key => ({
            key,
            computed: computed[key],
            override: isOverrideSet(overrides[key]) ? overrides[key] : "",
            overridden: isOverrideSet(overrides[key])
        }));
        data.weapons = ofTypes("meleeWeapon", "rangedWeapon");
        data.spells = ofTypes("spell");
        data.armors = ofTypes("armor");
        return data;
    }

    activateListeners(html) {
        super.activateListeners(html);

        html.find(".item-roll").click(ev => {
            ev.preventDefault();
            const li = ev.currentTarget.closest(".item");
            const item = this.actor.items.get(li.dataset.itemId);
            if (!item) return;
            handleItemRoll(item, this.actor);
        });

        html.find(".spell-roll").click(ev => {
            ev.preventDefault();
            const li = ev.currentTarget.closest(".item");
            const item = this.actor.items.get(li.dataset.itemId);
            if (!item) return;
            handleSpellRoll(item, this.actor);
        });
    }
}
