const {installFoundry} = require("./mocks/foundry");
const logic = require("../src/logic.js");

let env;
beforeEach(() => {
    jest.resetModules();
    env = installFoundry();
    require("../src/ikrpg.js");
    env.callHook("init");
});

function openSheet(actor) {
    const {sheetClass: Sheet} = env.sheets.actor.find(s => s.options.types.includes(actor.type));
    const sheet = new Sheet();
    sheet.actor = actor;
    const handlers = {};
    const html = {find: selector => ({
        click: fn => { handlers[selector] = fn; }, change: fn => { handlers[selector] = fn; }, toggleClass() {}, text() {}
    })};
    sheet.activateListeners(html);
    return handlers;
}
const onItem = (itemId, extra = {}) => ({preventDefault() {}, currentTarget: {closest: () => ({dataset: {itemId}}), dataset: {}, ...extra}});

describe.each(["character", "steamjack"])("%s sheet item buttons", type => {
    const setup = () => {
        const actor = env.createActor({type});
        actor.deleteEmbeddedDocuments = jest.fn();
        const item = env.createItem(actor, {id: "i1", name: "Rifle", type: "rangedWeapon", system: {}});
        item.sheet = {render: jest.fn()};
        return {actor, item, handlers: openSheet(actor)};
    };

    test("edit opens the item sheet", () => {
        const {item, handlers} = setup();
        handlers[".item-edit"](onItem("i1"));
        expect(item.sheet.render).toHaveBeenCalledWith(true);
    });

    test("create makes a named item of the button type", () => {
        const {actor, handlers} = setup();
        handlers[".item-create"]({currentTarget: {dataset: {type: "spell"}}});
        expect(actor.createEmbeddedDocuments).toHaveBeenCalledWith("Item", [
            {name: 'IKRPG.Item.New {"type":"TYPES.Item.spell"}', type: "spell", system: {}}
        ]);
    });

    test("create without a type makes equipment", () => {
        const {actor, handlers} = setup();
        handlers[".item-create"]({currentTarget: {dataset: {}}});
        expect(actor.createEmbeddedDocuments.mock.calls[0][1][0]).toMatchObject({type: "equipment"});
    });

    test("roll posts the weapon card, and does nothing for an unknown item", async () => {
        const {handlers} = setup();
        await handlers[".item-roll"](onItem("missing"));
        expect(env.messages).toHaveLength(0);

        await handlers[".item-roll"](onItem("i1"));
        expect(env.messages).toHaveLength(1);
        expect(env.messages[0].content).toContain('class="attack-roll" data-item-id="i1"');
        expect(env.messages[0].content).toContain("Rifle");
    });
});

describe("steamjack weapon card targets", () => {
    test.each([[0, "IKRPG.Chat.Target.Empty"], [1, "IKRPG.Chat.Target.List"]])("with %i target(s) shows %s", async (count, expected) => {
        const actor = env.createActor({type: "steamjack"});
        env.createItem(actor, {id: "i1", name: "Cannon", type: "rangedWeapon"});
        game.user.targets = new Set(Array.from({length: count}, (_, i) => ({id: `t${i}`, name: `T${i}`})));

        await openSheet(actor)[".item-roll"](onItem("i1"));

        expect(env.messages[0].content).toContain(expected);
        expect(env.messages[0].content).toContain("Attacking with Cannon");
    });
});

describe("character sheet rolls from the item list", () => {
    test("spell button casts and ignores an unknown item", async () => {
        const actor = env.createActor({system: {focus: {enabled: true, value: 4}}});
        env.createItem(actor, {id: "s1", name: "Bolt", type: "spell", system: {cost: 1, offensive: true}});
        const handlers = openSheet(actor);

        await handlers[".spell-roll"](onItem("nope"));
        expect(env.messages).toHaveLength(0);

        await handlers[".spell-roll"](onItem("s1"));
        expect(env.messages[0].content).toContain("Casting -> Bolt");
    });
});

describe("item info button", () => {
    const info = (item, itemSystem) => {
        const actor = env.createActor();
        env.createItem(actor, {id: "i1", name: "Rifle", type: "rangedWeapon", system: itemSystem, ...item});
        openSheet(actor)[".item-info"](onItem("i1"));
        return env.messages[0].content;
    };

    test("shows the name and the description", () => {
        const content = info({}, {description: "Long gun"});
        expect(content).toContain("<strong>Rifle</strong><br>Long gun");
    });

    test("omits the description line when there is none", () => {
        expect(info({}, {})).not.toContain("<br>");
    });

    test("lists the filled fields, including zero, and skips empty ones", () => {
        const content = info({}, {cost: 0, pow: 5, tags: "", ammo: null, AOE: undefined, upkeep: "x"});

        expect(content).toContain("<strong>IKRPG.Table.Header.Cost:</strong></td><td>0<");
        expect(content).toContain("<strong>IKRPG.Table.Header.POW:</strong></td><td>5<");
        expect(content).toContain("<strong>IKRPG.Table.Header.Upkeep:</strong></td><td>x<");
        for (const empty of ["Tags", "Ammo", "AoE", "EffectiveRange"]) {
            expect(content).not.toContain(`IKRPG.Table.Header.${empty}:`);
        }
    });
});

describe("item delete button", () => {
    const setup = () => {
        const actor = env.createActor();
        actor.deleteEmbeddedDocuments = jest.fn();
        env.createItem(actor, {id: "i1", name: "Rifle", type: "rangedWeapon"});
        env.dialogAnswer = null;
        openSheet(actor)[".item-delete"](onItem("i1"));
        return actor;
    };

    test("asks first, with no as the default, and deletes only when confirmed", () => {
        const actor = setup();
        const [dialog] = env.dialogs;

        expect(dialog.config.default).toBe("no");
        expect(dialog.config.content).toContain("Rifle");
        expect(actor.deleteEmbeddedDocuments).not.toHaveBeenCalled();

        env.answer(dialog, "yes");
        expect(actor.deleteEmbeddedDocuments).toHaveBeenCalledWith("Item", ["i1"]);
    });
});

describe("NPC items", () => {
    test("CURRENT BUG: an NPC weapon attack uses no attribute at all", () => {
        const npc = env.createActor({type: "npc"});
        jest.spyOn(console, "warn").mockImplementation(() => {});

        expect(logic.getAttackValues(npc, {type: "meleeWeapon"})).toEqual({attr: 0, skill: 0});
        expect(console.warn).toHaveBeenCalledWith("No character type configured for -> npc");
        console.warn.mockRestore();
    });

    test("an NPC spell attack uses ARC", () => {
        const npc = env.createActor({type: "npc"});
        expect(logic.getAttackValues(npc, {type: "spell"})).toEqual({attr: 4, skill: 0});
    });

    test("an NPC casting does not spend focus or fatigue, even when they are enabled", async () => {
        const npc = env.createActor({type: "npc", system: {focus: {enabled: true, value: 4}, fatigue: {enabled: true, value: 0}}});
        const spell = env.createItem(npc, {name: "Bolt", type: "spell", system: {cost: 2, offensive: true}});

        await logic.handleSpellRoll(spell, npc);
        await env.flush();

        expect(npc.system.focus.value).toBe(4);
        expect(npc.system.fatigue.value).toBe(0);
        expect(env.messages).toHaveLength(1);
    });

    test("CURRENT BUG: casting from an NPC fails because the template has no focus or fatigue", async () => {
        const npc = env.createActor({type: "npc"});
        delete npc.system.focus;
        delete npc.system.fatigue;
        const spell = env.createItem(npc, {name: "Bolt", type: "spell", system: {cost: 2, offensive: true}});

        await expect(logic.handleSpellRoll(spell, npc)).rejects.toThrow(TypeError);
    });
});

describe("spell card without targets", () => {
    test("lists no targets", async () => {
        const actor = env.createActor({system: {focus: {enabled: true, value: 4}}});
        const spell = env.createItem(actor, {name: "Bolt", type: "spell", system: {cost: 1, offensive: true}});
        game.user.targets = new Set();

        await logic.handleSpellRoll(spell, actor);

        expect(env.messages[0].content).toContain("IKRPG.Chat.Target.Empty");
        expect(env.messages[0].content).not.toContain("IKRPG.Chat.Target.List");
    });
});

describe("exhaustion token", () => {
    test("only the token of the exhausted actor gets the effect icon", async () => {
        const icon = CONFIG.statusEffects.find(e => e.id === "exhausted").icon;
        const actor = env.createActor();
        const other = env.createActor();
        actor.createEmbeddedDocuments = jest.fn().mockResolvedValue([]);
        const theirs = env.createToken("a", other, {toggleEffect: jest.fn()});
        const mine = env.createToken("b", actor, {toggleEffect: jest.fn()});

        await logic.applyExhaustedStatus(actor);

        expect(mine.toggleEffect).toHaveBeenCalledWith(icon);
        expect(theirs.toggleEffect).not.toHaveBeenCalled();
    });
});

describe("item sheet", () => {
    const itemSheet = () => {
        const {sheetClass: Sheet} = env.sheets.item[0];
        const sheet = new Sheet();
        sheet.item = {system: {cost: 1}};
        return sheet;
    };

    test("turns the comma separated tags into a clean list", async () => {
        const sheet = itemSheet();
        await sheet._updateObject({}, {"system.tags": " fire, , ice ,x", "system.cost": 2});
        expect(sheet.saved).toEqual({"system.tags": ["fire", "ice", "x"], "system.cost": 2});
    });

    test("an empty tag text becomes an empty list and other values are left alone", async () => {
        const sheet = itemSheet();
        await sheet._updateObject({}, {"system.tags": " , "});
        expect(sheet.saved["system.tags"]).toEqual([]);

        await sheet._updateObject({}, {"system.tags": ["already"], "system.name": "x"});
        expect(sheet.saved).toEqual({"system.tags": ["already"], "system.name": "x"});
    });

    test("gives the template the item system data", () => {
        expect(itemSheet().getData().system).toEqual({cost: 1});
    });
});

describe("sheet type flags", () => {
    const dataFor = actor => {
        const {sheetClass: Sheet} = env.sheets.actor.find(s => s.options.types.includes(actor.type));
        const sheet = new Sheet();
        sheet.actor = actor;
        return sheet.getData();
    };

    test("only characters are flagged on the character sheet", () => {
        expect(dataFor(env.createActor()).isCharacter).toBe(true);
    });

    test("only NPCs are flagged on the NPC sheet", () => {
        expect(dataFor(env.createActor({type: "npc"})).isNPC).toBe(true);
    });
});

describe("show all skills on open", () => {
    test.each([[true, true, "IKRPG.Table.Header.HideSkills"], [false, false, "IKRPG.Table.Header.ShowSkills"]])(
        "flag %s sets the wrapper class to %s and the button text", (flag, shown, label) => {
            const actor = env.createActor();
            actor.flags["ikrpg.showAllSkills"] = flag;
            const sheet = new (env.sheets.actor.find(s => s.options.types.includes("character")).sheetClass)();
            sheet.actor = actor;
            const toggled = [];
            const texts = [];
            sheet.activateListeners({find: selector => ({
                click() {}, change() {},
                toggleClass: (cls, on) => toggled.push([selector, cls, on]),
                text: value => texts.push([selector, value])
            })});

            expect(toggled).toContainEqual([".skills-wrapper", "skill-show-all", shown]);
            expect(texts).toContainEqual([".toggle-zero-skills", label]);
        });
});
