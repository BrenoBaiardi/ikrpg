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
        find: selector => ({click: fn => { handlers[selector] = fn; }, toggleClass() {}, text() {}})
    };
    sheet.activateListeners(html);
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
