import {getAttributeValue} from "../rules.js";
import {escapeText, sendItemInfoCard} from "../chat-cards.js";
import {promptBonus} from "../dialogs.js";
import {skillLabel, handleItemRoll, handleSpellRoll} from "../roll-handlers.js";

// The sheet bases and the sheet registry live under the foundry namespace since v13
const {ActorSheet} = foundry.appv1.sheets;

export class IKRPGBaseSheet extends ActorSheet {
    /** Runs `action` with the item of the row whose `selector` button was clicked. */
    _onItemButton(html, selector, action) {
        html.find(selector).click(ev => {
            ev.preventDefault();
            const li = ev.currentTarget.closest(".item");
            const item = this.actor.items.get(li.dataset.itemId);
            if (!item) return;
            action(item);
        });
    }

    /** The 🎲 buttons of weapons and spells on the character and NPC sheets. */
    _activateItemRolls(html) {
        this._onItemButton(html, ".item-roll", item => handleItemRoll(item, this.actor));
        this._onItemButton(html, ".spell-roll", item => handleSpellRoll(item, this.actor));
    }

    /**
     * Rolls 2d6 + attribute + level of the skill at the index held by the clicked button.
     *
     * @param {Event} ev
     * @param {"occupationalSkills"|"militarySkills"} listKey - Which list of `system` holds the skill.
     * @param {string} labelKey - Translation key of the kind of skill.
     */
    async _rollSkill(ev, listKey, labelKey) {
        ev.preventDefault();
        const idx = Number(ev.currentTarget.dataset.idx);
        const skill = this.actor.system[listKey]?.[idx];

        const attrValue = getAttributeValue(this.actor.system, skill.attr, {derived: false});
        const level = skill.level || 0;

        const formula = await promptBonus(`${attrValue} + ${level}`);

        const roll = new Roll(formula);
        await roll.evaluate();
        roll.toMessage({
            speaker: ChatMessage.getSpeaker({actor: this.actor}),
            flavor: `${game.i18n.format(labelKey)}: ${escapeText(skillLabel(skill.name))}`
        });
    }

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
            const value = getAttributeValue(this.actor.system, attr);

            const formula = await promptBonus(`${value}`);

            const roll = new Roll(formula);
            await roll.evaluate();
            roll.toMessage({
                speaker: ChatMessage.getSpeaker({actor: this.actor}),
                // The key says "Fatigue" but is the label of every attribute roll
                flavor: game.i18n.format("IKRPG.Chat.Fatigue.AttrRoll", {attribute: attr})
            });
        });

        // Roll skills
        html.find(".roll-skill").click(ev => this._rollSkill(ev, "occupationalSkills", "IKRPG.Table.Header.Skill"));
        html.find(".roll-military-skill").click(ev => this._rollSkill(ev, "militarySkills", "IKRPG.Table.Header.MilSkill"));

        html.find(".item-info").click(ev => {
            const li = ev.currentTarget.closest(".item");
            const item = this.actor.items.get(li.dataset.itemId);
            sendItemInfoCard(item, this.actor);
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
