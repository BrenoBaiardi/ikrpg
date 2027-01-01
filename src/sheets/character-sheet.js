import {IKRPGBaseSheet} from "./base-sheet.js";

export class IKRPGActorSheet extends IKRPGBaseSheet {
    static get defaultOptions() {
        return foundry.utils.mergeObject(super.defaultOptions, {
            classes: ["ikrpg", "sheet", "actor"],
            template: "systems/ikrpg/templates/sheets/actor-sheet.html",
            width: 1000,
            height: 1000,
            resizable: true,
            dragDrop: [],
            scrollY: [".sheet-body"],
            minWidth: 700,
            minHeight: 600,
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

        this._activateItemRolls(html);
    }
}
