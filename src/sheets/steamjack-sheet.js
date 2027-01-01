import {
    toggleCellDestroyed,
    repairAllCells,
    setCellTypeAt,
    setColumnHeight,
    getGridPalette,
    getGridView
} from "../damage-grid.js";
import {escapeText, sendRollCard} from "../chat-cards.js";
import {IKRPGBaseSheet} from "./base-sheet.js";

export class IKRPGSteamjackSheet extends IKRPGBaseSheet {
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

        this._onItemButton(html, ".item-roll", item => {
            const title = game.i18n.format("IKRPG.Chat.Card.Attacking", {name: escapeText(item.name)});
            sendRollCard({actor: this.actor, item, cssClass: "chat-weapon-roll", title});
        });
    }
}
