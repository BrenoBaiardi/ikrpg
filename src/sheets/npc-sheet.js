import {isOverrideSet} from "../rules.js";
import {IKRPGBaseSheet} from "./base-sheet.js";

export class IKRPGBasicNPCSheet extends IKRPGBaseSheet {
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

        this._activateItemRolls(html);
    }
}
