const fs = require("fs");
const path = require("path");
const {installFoundry, clickEvent} = require("./mocks/foundry");

let env;
beforeEach(() => {
    jest.resetModules();
    env = installFoundry();
    require("../src/ikrpg.js");
    env.callHook("init");
});

/** Opens a registered actor sheet for the actor and returns the click handlers it binds. */
function openSheet(actor) {
    const {sheetClass: Sheet} = env.sheets.actor.find(s => s.options.types.includes(actor.type));
    const sheet = new Sheet();
    sheet.actor = actor;
    const handlers = {};
    const html = {
        find: selector => ({
            click: fn => { handlers[selector] = fn; },
            change: fn => { handlers[selector] = fn; },
            toggleClass() {},
            text() {}
        })
    };
    sheet.activateListeners(html);
    handlers.sheet = sheet;
    return handlers;
}

const npcWith = hp => env.createActor({type: "npc", system: {hp}});

describe("HP buttons", () => {
    test("+ raises the HP while it is below the maximum", () => {
        const actor = npcWith({value: 3, max: 10});
        openSheet(actor)[".hp-plus"](clickEvent({}));
        expect(actor.update).toHaveBeenCalledWith({"system.hp.value": 4});
    });

    test("+ does nothing at the maximum", () => {
        const actor = npcWith({value: 10, max: 10});
        openSheet(actor)[".hp-plus"](clickEvent({}));
        expect(actor.update).not.toHaveBeenCalled();
    });

    test("+ does nothing while the maximum is 0, so the NPC maximum must be editable", () => {
        const actor = npcWith({value: 0, max: 0});
        openSheet(actor)[".hp-plus"](clickEvent({}));
        expect(actor.update).not.toHaveBeenCalled();
    });

    test("- lowers the HP down to 0", () => {
        const actor = npcWith({value: 1, max: 10});
        const handlers = openSheet(actor);

        handlers[".hp-minus"](clickEvent({}));
        expect(actor.update).toHaveBeenCalledWith({"system.hp.value": 0});

        actor.system.hp.value = 0;
        actor.update.mockClear();
        handlers[".hp-minus"](clickEvent({}));
        expect(actor.update).not.toHaveBeenCalled();
    });
});

describe("NPC sheet", () => {
    const html = fs.readFileSync(path.join(__dirname, "..", "templates", "sheets", "npc-sheet.html"), "utf8");

    test("the maximum HP is editable, because it is not computed for NPCs", () => {
        const input = html.match(/<input[^>]*name="system\.hp\.max"[^>]*>/)[0];
        expect(input).not.toMatch(/\bdisabled\b/);
    });

    test("NPC maximum HP is kept as typed when the actor data is prepared", () => {
        const {CONFIG: config} = global;
        const actor = Object.assign(new config.Actor.documentClass(), npcWith({value: 5, max: 12}));

        actor.prepareData();

        expect(actor.system.hp).toEqual({value: 5, max: 12});
    });
});

describe("steamjack damage grid", () => {
    const blank = () => ({type: "blank", destroyed: false});
    const gridData = () => ({columns: Array.from({length: 6}, () => ({height: 2, cells: [blank(), blank()]}))});
    const jack = () => env.createActor({type: "steamjack", system: {damageGrid: gridData()}});
    const lastGrid = actor => actor.update.mock.calls.at(-1)[0]["system.damageGrid"];
    const click = (handlers, selector, dataset) => handlers[selector]({preventDefault() {}, currentTarget: {dataset}});

    test("clicking a box destroys it and clicking again repairs it", async () => {
        const actor = jack();
        const handlers = openSheet(actor);

        await click(handlers, ".grid-cell", {col: "2", row: "1"});
        expect(lastGrid(actor).columns[2].cells[1].destroyed).toBe(true);

        await click(handlers, ".grid-cell", {col: "2", row: "1"});
        expect(lastGrid(actor).columns[2].cells[1].destroyed).toBe(false);
    });

    test("the edit button switches modes and redraws the sheet", () => {
        const actor = jack();
        const handlers = openSheet(actor);
        handlers.sheet.render = jest.fn();

        handlers[".grid-edit-toggle"]({preventDefault() {}});

        expect(handlers.sheet._editGrid).toBe(true);
        expect(handlers.sheet.render).toHaveBeenCalled();
    });

    test("while editing, clicking a box changes its type instead of destroying it", async () => {
        const actor = jack();
        const handlers = openSheet(actor);
        handlers.sheet.render = jest.fn();
        handlers[".grid-edit-toggle"]({preventDefault() {}});

        await click(handlers, ".grid-cell", {col: "0", row: "0"});

        expect(lastGrid(actor).columns[0].cells[0]).toEqual({type: "L", destroyed: false});
    });

    test("changing a column height resizes it from the top", async () => {
        const actor = jack();
        const handlers = openSheet(actor);

        await handlers[".grid-height"]({currentTarget: {dataset: {col: "1"}, value: "4"}});

        expect(lastGrid(actor).columns[1].cells).toHaveLength(4);
    });

    test("read-only sheets do not change the grid", async () => {
        const actor = jack();
        const handlers = openSheet(actor);
        Object.defineProperty(handlers.sheet, "isEditable", {value: false});

        await click(handlers, ".grid-cell", {col: "0", row: "0"});

        expect(actor.update).not.toHaveBeenCalled();
    });

    test("getData gives the template the grid view and the system names", () => {
        const actor = jack();
        const {sheet} = openSheet(actor);

        const data = sheet.getData();

        expect(data.gridView.columns).toHaveLength(6);
        expect(data.gridView.systems.map(s => s.name)).toEqual([
            "IKRPG.DamageGrid.System.L", "IKRPG.DamageGrid.System.R", "IKRPG.DamageGrid.System.M", "IKRPG.DamageGrid.System.C"
        ]);
        expect(data.editGrid).toBe(false);
    });

    test("the grid markup has no named inputs, so saving the sheet never overwrites the grid", () => {
        const html = fs.readFileSync(path.join(__dirname, "..", "templates", "sheets", "steamjack-sheet.html"), "utf8");
        const grid = html.slice(html.indexOf('class="damage-grid card"'), html.indexOf('<div class="tab card">'));

        expect(grid).toContain('class="grid-cell');
        expect(grid).not.toMatch(/\sname=/);
    });
});
