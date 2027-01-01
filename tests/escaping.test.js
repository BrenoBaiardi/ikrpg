const {installFoundry} = require("./mocks/foundry");
const {installFakeJQuery} = require("./mocks/jquery");
const logic = {
    ...require("../src/chat-cards.js"),
    ...require("../src/fatigue-focus.js"),
    ...require("../src/roll-handlers.js")
};

const EVIL = "<img src=x onerror=alert(1)>";
const SAFE = "&lt;img src=x onerror=alert(1)&gt;";
let env;
beforeEach(() => {
    env = installFoundry();
});

const everything = () => env.messages.map(m => `${m.content ?? ""}${m.flavor ?? ""}`).join("\n");
const expectEscaped = text => {
    expect(text).toContain(SAFE);
    expect(text).not.toContain(EVIL);
};

describe("escapeText", () => {
    test.each([["<b>&\"'", "&lt;b&gt;&amp;&quot;&#x27;"], [null, ""], [undefined, ""], [12, "12"], ["plain", "plain"]])(
        "%p becomes %p", (input, expected) => {
            expect(logic.escapeText(input)).toBe(expected);
        });
});

describe("names and text in chat messages are escaped", () => {
    test("item card with a hostile item and target name", async () => {
        const actor = env.createActor();
        const item = env.createItem(actor, {id: "i", name: EVIL, type: "meleeWeapon"});
        game.user.targets = new Set([{id: "t", name: EVIL}]);

        await logic.handleItemRoll(item, actor);

        expectEscaped(everything());
    });

    test("spell card, fatigue and focus messages", async () => {
        const actor = env.createActor({name: EVIL, system: {focus: {enabled: true, value: 4}, fatigue: {enabled: true, value: 0, max: 8}}});
        const spell = env.createItem(actor, {id: "s", name: EVIL, type: "spell", system: {cost: 1, offensive: true}});
        game.user.targets = new Set([{id: "t", name: EVIL}]);

        await logic.handleSpellRoll(spell, actor);
        await logic.regenerateFatigue(actor);
        await logic.clearFocus(actor);
        await logic.addFocus(actor);

        expectEscaped(everything());
    });

    test("attack result lines and damage buttons", async () => {
        const target = {id: "t", name: EVIL, actor: {system: {derivedAttributes: {DEF: 10}}}};
        expectEscaped(logic.buildHitResult([target], {total: 12}));

        const actor = env.createActor();
        env.createItem(actor, {id: "w", name: EVIL, type: "rangedWeapon", system: {pow: 5}});
        game.user.targets = new Set([target]);
        env.rollTotals = [7];
        await logic.handleDamageRoll({preventDefault() {}, currentTarget: {dataset: {itemId: "w"}}}, {speaker: {actor: actor.id}});

        expectEscaped(everything());
    });

    test("fatigue results", async () => {
        const actor = env.createActor({name: EVIL, system: {secondaryAttributes: {ARC: 4}, fatigue: {enabled: true, value: 9, max: 8}}});
        env.rollTotals = [2];

        await logic.fatigueRoll(actor);

        expectEscaped(everything());
    });
});

describe("names and text in the sheets and the HUD are escaped", () => {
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
        sheet.activateListeners({find: selector => ({click: fn => { handlers[selector] = fn; }, change() {}, toggleClass() {}, text() {}})});
        return handlers;
    }

    test("the item info card escapes the name, the description and the fields", () => {
        const actor = env.createActor();
        env.createItem(actor, {id: "i", name: EVIL, type: "spell", system: {description: EVIL, rng: EVIL}});

        openSheet(actor)[".item-info"]({currentTarget: {closest: () => ({dataset: {itemId: "i"}})}});

        expectEscaped(everything());
    });

    test("the steamjack weapon card escapes the item and target names", async () => {
        const actor = env.createActor({type: "steamjack"});
        env.createItem(actor, {id: "i", name: EVIL, type: "rangedWeapon"});
        game.user.targets = new Set([{id: "t", name: EVIL}]);

        await openSheet(actor)[".item-roll"]({preventDefault() {}, currentTarget: {closest: () => ({dataset: {itemId: "i"}})}});

        expectEscaped(everything());
    });

    test("damage messages escape the actor name", async () => {
        const Actor = CONFIG.Actor.documentClass;
        const actor = Object.assign(new Actor(), env.createActor({name: EVIL}));

        await actor.applyDamage(5);

        expectEscaped(everything());
    });

    test("the HUD escapes item names", () => {
        const huds = installFakeJQuery();
        const actor = env.createActor();
        env.createItem(actor, {id: "i", name: EVIL, type: "meleeWeapon"});

        env.callHook("controlToken", {actor}, true);

        const button = huds[0].children[0]._part.items.children[0];
        expect(button.text).toBe(SAFE);
    });
});
