import {calculateDamage, calculateDerivedAttributes, applyDerivedOverrides} from "./rules.js";
import {getCrippledSystems, dealDamageToGrid, countGridBoxes} from "./damage-grid.js";
import {escapeText} from "./chat-cards.js";

export class IKRPGActor extends Actor {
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

        // Steamjack integrity: the boxes of the damage grid that are still working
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

    /** Saves the integrity together with every change to the damage grid. */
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
        // Every equipped armor adds up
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
