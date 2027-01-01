const {ItemSheet} = foundry.appv1.sheets;

export class IKRPGItemSheet extends ItemSheet {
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
