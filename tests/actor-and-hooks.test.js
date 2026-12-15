const {installFoundry, clickEvent, createCombat} = require("./mocks/foundry");

let env;
let IKRPGActor;

beforeEach(() => {
    jest.resetModules(); // resets the global _lastTurnIndex between tests
    env = installFoundry();
    require("../src/ikrpg.js");
    env.callHook("init");
    IKRPGActor = CONFIG.Actor.documentClass;
});

/** A real IKRPGActor instance with the test actor data. */
const asActor = data => Object.assign(new IKRPGActor(), data);

describe("IKRPGActor", () => {
    test("prepareData computes HP, maximums, derived values and movement with equipped armor", () => {
        const data = env.createActor({system: {fatigue: {enabled: true}, focus: {enabled: true}}});
        env.createItem(data, {type: "armor", system: {isEquipped: true, armorBonus: 5, defPenalty: -2, spdPenalty: -1}});
        env.createItem(data, {type: "armor", system: {isEquipped: false, armorBonus: 9, defPenalty: -9, spdPenalty: -9}});
        const actor = asActor(data);

        actor.prepareData();

        expect(actor.system.hp.max).toBe(13);
        expect(actor.system.fatigue.max).toBe(8);
        expect(actor.system.focus.max).toBe(4);
        expect(actor.system.derivedAttributes).toEqual({MOVE: 5, INIT: 13, DEF: 11, ARM: 11, WILL: 9});
        expect(actor.system.movement).toEqual({base: 6, bonus: 0, penalty: -1, current: 5});
        expect(actor.getRollData().init).toBe(13);
    });

    test("npc gets the same derived attributes as a character, but keeps its HP", () => {
        const data = env.createActor({type: "npc"});
        env.createItem(data, {type: "armor", system: {isEquipped: true, armorBonus: 5, defPenalty: -2, spdPenalty: -1}});
        const actor = asActor(data);
        const hp = {...actor.system.hp};

        actor.prepareData();

        expect(actor.system.derivedAttributes).toEqual({MOVE: 5, INIT: 13, DEF: 11, ARM: 11, WILL: 9});
        expect(actor.system.movement.current).toBe(5);
        expect(actor.system.hp).toEqual(hp);
    });

    test("steamjack derived attributes stay as filled in", () => {
        const actor = asActor(env.createActor({type: "steamjack", system: {derivedAttributes: {MOVE: 4}}}));
        const before = JSON.stringify(actor.system.derivedAttributes);

        actor.prepareData();

        expect(JSON.stringify(actor.system.derivedAttributes)).toBe(before);
    });

    test("applyDamage subtracts ARM, updates HP and posts to chat", async () => {
        const actor = asActor(env.createActor());

        const result = await actor.applyDamage(9);

        expect(result).toEqual({originalHP: 10, armUsed: 6, damageInput: 9, damageApplied: 3, hpAfter: 7});
        expect(actor.update).toHaveBeenCalledWith({"system.hp.value": 7});
        expect(env.messages[0].content).toContain("IKRPG.Chat.Damage.Applied");
    });
});

describe("combat turns", () => {
    const withResources = (type = "character", focus = 1) => env.createActor({type, system: {
        fatigue: {enabled: true, value: 6}, focus: {enabled: true, value: focus}
    }});

    /** Moves the encounter to a turn the way Foundry does and waits for the hook to finish. */
    const advance = async (combat, index) => {
        combat.previous = combat.turn === null ? undefined : {combatantId: combat.turns[combat.turn].id};
        combat.turn = index;
        await Promise.all(env.callHook("updateCombat", combat, {turn: index}));
    };

    test("turn start recovers ARC fatigue and fills focus", async () => {
        const actor = withResources();
        await advance(createCombat([actor]), 0);

        expect(actor.system.fatigue.value).toBe(2);
        expect(actor.system.focus.value).toBe(4);
    });

    test("next turn clears the focus of who just finished and fills the new one", async () => {
        const first = withResources();
        const second = withResources();
        const combat = createCombat([first, second]);

        await advance(combat, 0);
        await advance(combat, 1);

        expect(first.system.focus.value).toBe(0);
        expect(second.system.focus.value).toBe(4);
    });

    test("when the round ends on the same combatant, the focus is cleared and then filled again", async () => {
        const actor = withResources();
        const combat = createCombat([actor]);

        await advance(combat, 0);
        await advance(combat, 0);

        expect(actor.system.focus.value).toBe(4);
        expect(actor.system.fatigue.value).toBe(0);
    });

    test("two encounters do not share the previous turn", async () => {
        const [a1, a2, b1, b2] = [withResources(), withResources(), withResources(), withResources()];
        const first = createCombat([a1, a2]);
        const second = createCombat([b1, b2]);

        await advance(first, 0);
        await advance(second, 1);   // nobody before it in this encounter
        await advance(first, 1);

        expect(a1.system.focus.value).toBe(0);
        expect(b1.system.focus.value).toBe(1);
    });

    test("only the active GM changes the actors", async () => {
        game.user.isActiveGM = false;
        const actor = withResources();

        await advance(createCombat([actor]), 0);

        expect(actor.update).not.toHaveBeenCalled();
    });

    test("a change without `turn` or without a current combatant is ignored", async () => {
        const actor = withResources();
        const combat = createCombat([actor]);

        await Promise.all(env.callHook("updateCombat", combat, {round: 2}));
        await Promise.all(env.callHook("updateCombat", combat, {turn: null})); // no turn has started
        expect(actor.update).not.toHaveBeenCalled();
        expect(env.messages).toHaveLength(0);
    });

    test.each(["npc", "steamjack"])("a %s with resources enabled is left alone on its turn", async type => {
        const actor = withResources(type, 3);
        await advance(createCombat([actor]), 0);
        expect(actor.update).not.toHaveBeenCalled();
    });

    test("an npc that just finished its turn keeps its focus", async () => {
        const npc = withResources("npc", 3);
        const character = withResources();
        const combat = createCombat([npc, character]);

        await advance(combat, 0);
        await advance(combat, 1);

        expect(npc.update).not.toHaveBeenCalled();
        expect(npc.system.focus.value).toBe(3);
    });

    test("a character without resources enabled is not changed", async () => {
        const actor = env.createActor();
        await advance(createCombat([actor]), 0);
        expect(actor.update).not.toHaveBeenCalled();
    });
});

describe("preCreateActor", () => {
    const create = (type, system) => {
        const actor = {type, updateSource: jest.fn()};
        env.callHook("preCreateActor", actor, {system}, {}, "u");
        return actor.updateSource.mock.calls[0][0].prototypeToken;
    };

    test("character: linked token with HP bar", () => {
        expect(create("character")).toEqual({bar1: {attribute: "hp"}, actorLink: true, displayName: 30, displayBars: 40});
    });

    test("npc: unlinked token", () => {
        expect(create("npc")).toEqual({bar1: {attribute: "hp"}, actorLink: false});
    });

    test.each([[undefined, 2], ["light", 2], ["heavy", 3]])("steamjack %s takes %i squares", (chassisSize, size) => {
        expect(create("steamjack", {chassisSize})).toMatchObject({width: size, height: size});
    });
});

describe("updateActor", () => {
    test("changing the steamjack chassis resizes the actor and its tokens", async () => {
        const actor = env.createActor({type: "steamjack"});
        const token = env.createToken("t", actor);

        await Promise.all(env.callHook("updateActor", actor, {system: {chassisSize: "heavy"}}, {}, "u"));

        expect(actor.update).toHaveBeenCalledWith({"prototypeToken.width": 3, "prototypeToken.height": 3});
        expect(token.document.update).toHaveBeenCalledWith({width: 3, height: 3});
    });
});

describe("chat buttons", () => {
    /** A chat message element with one fake button for each selector the hook looks for. */
    function render(speaker = {}) {
        const handlers = {};
        const html = {querySelectorAll: selector => [{addEventListener: (type, fn) => { handlers[selector] = {type, fn}; }}]};
        env.callHook("renderChatMessageHTML", {speaker}, html, {});
        return handlers;
    }
    const click = (handlers, selector, dataset) => handlers[selector].fn(clickEvent(dataset));

    test("the old jQuery hook is no longer used", () => {
        expect(env.hooks.renderChatMessage).toBeUndefined();
    });

    test("binds the three buttons to the click event", () => {
        const handlers = render();
        expect(Object.keys(handlers)).toEqual([".attack-roll", ".damage-roll", ".apply-damage"]);
        expect(Object.values(handlers).map(h => h.type)).toEqual(["click", "click", "click"]);
    });

    test("an element without those buttons binds nothing", () => {
        expect(() => env.callHook("renderChatMessageHTML", {speaker: {}}, {querySelectorAll: () => []}, {})).not.toThrow();
    });

    test.each([
        [".attack-roll", "IKRPG.Chat.Attack.Result"],
        [".damage-roll", "IKRPG.Chat.Damage.Description"]
    ])("the %s button makes the matching roll", async (selector, flavor) => {
        const actor = env.createActor();
        env.createItem(actor, {id: "s", type: "spell"});
        env.rollTotals = [9];

        click(render({actor: actor.id}), selector, {itemId: "s"});
        await env.flush();

        expect(env.messages[0].flavor).toContain(flavor);
    });

    test("apply damage calls the target token actor", async () => {
        const actor = {applyDamage: jest.fn()};
        env.createToken("t", actor);
        await click(render(), ".apply-damage", {targetId: "t", damage: "12"});
        expect(actor.applyDamage).toHaveBeenCalledWith(12);
    });

    test("missing target shows an error", async () => {
        await click(render(), ".apply-damage", {targetId: "x", damage: "1"});
        expect(ui.notifications.error).toHaveBeenCalledWith("IKRPG.Notify.TargetNotFound");
    });
});

describe("steamjack damage", () => {
    const cell = (type = "blank", destroyed = false) => ({type, destroyed});
    const sixColumns = () => ({columns: Array.from({length: 6}, (_, i) => ({
        height: 3,
        cells: [cell(), cell(i === 2 ? "M" : "blank"), cell(i === 2 ? "M" : "blank")]
    }))});
    const jack = (arm = 4) => asActor(env.createActor({
        type: "steamjack",
        system: {derivedAttributes: {ARM: arm}, damageGrid: sixColumns()}
    }));

    test("damage after ARM destroys boxes in the column given by the d6", async () => {
        const actor = jack();
        env.rollTotals = [3];

        const result = await actor.applyDamage(9);

        expect(env.rolls.map(r => r.formula)).toEqual(["1d6"]);
        expect(result).toMatchObject({damageApplied: 5, boxesDestroyed: 5, column: 3, overflow: 0});
        const grid = actor.system.damageGrid.columns;
        expect(grid[2].cells.every(c => c.destroyed)).toBe(true);
        expect(grid[3].cells.filter(c => c.destroyed)).toHaveLength(2);
        expect(env.messages.at(-1).content).toContain("IKRPG.Chat.GridDamage.Applied");
    });

    describe("health estimate", () => {
        test("counts the boxes that are still working, whatever their type", () => {
            const actor = jack();
            actor.system.damageGrid.columns[0].cells[0].destroyed = true;
            actor.system.damageGrid.columns[2].cells[1].destroyed = true;

            actor.prepareData();

            expect(actor.system.hp).toEqual({value: 16, max: 18});
        });

        test("an empty grid counts as the default grid, all boxes working", () => {
            const actor = asActor(env.createActor({type: "steamjack", system: {damageGrid: {}}}));
            actor.prepareData();
            expect(actor.system.hp.value).toBe(actor.system.hp.max);
            expect(actor.system.hp.max).toBeGreaterThan(0);
        });

        test("is saved with every change to the damage grid", async () => {
            const actor = jack();
            const grid = JSON.parse(JSON.stringify(actor.system.damageGrid));
            grid.columns[1].cells.forEach(c => { c.destroyed = true; });
            const changes = {"system.damageGrid": grid};

            await actor._preUpdate(changes, {}, {});

            expect(changes).toMatchObject({"system.hp.value": 15, "system.hp.max": 18});
        });

        test("updates that do not touch the grid, and other actor types, are left alone", async () => {
            const changes = {"system.notes": "x"};
            await jack()._preUpdate(changes, {}, {});
            expect(changes).toEqual({"system.notes": "x"});

            const character = asActor(env.createActor({type: "character"}));
            const other = {"system.damageGrid": {columns: []}};
            await character._preUpdate(other, {}, {});
            expect(other).toEqual({"system.damageGrid": {columns: []}});
        });

        test("an applied hit keeps the saved estimate in step", async () => {
            const actor = jack();
            env.rollTotals = [3];
            await actor.applyDamage(9);
            actor.prepareData();
            expect(actor.system.hp.value).toBe(13);
        });
    });

    test("never touches HP", async () => {
        const actor = jack();
        env.rollTotals = [1];
        await actor.applyDamage(9);
        expect(actor.update.mock.calls.flatMap(([changes]) => Object.keys(changes))).toEqual(["system.damageGrid"]);
    });

    test("damage that ARM absorbs does not roll or change the grid", async () => {
        const actor = jack(10);

        const result = await actor.applyDamage(6);

        expect(result).toMatchObject({damageApplied: 0, boxesDestroyed: 0});
        expect(env.rolls).toHaveLength(0);
        expect(actor.update).not.toHaveBeenCalled();
        expect(env.messages[0].content).toContain("IKRPG.Chat.GridDamage.Absorbed");
    });

    test("crippling a system is announced and fires the hook", async () => {
        const actor = jack(0);
        const listener = jest.fn();
        Hooks.on("ikrpg.systemsCrippled", listener);
        env.rollTotals = [3];

        const result = await actor.applyDamage(1);
        expect(result.newlyCrippled).toEqual([]);

        env.rollTotals = [3];
        const second = await actor.applyDamage(2);

        expect(second.newlyCrippled).toEqual(["M"]);
        expect(actor.crippledSystems).toEqual(["M"]);
        expect(actor.isSystemCrippled("M")).toBe(true);
        expect(actor.isSystemCrippled("C")).toBe(false);
        expect(env.messages.at(-1).content).toContain("IKRPG.Chat.GridDamage.Crippled");
        expect(listener).toHaveBeenCalledWith(actor, {crippled: ["M"], newlyCrippled: ["M"]});
    });

    test("characters and NPCs have no crippled systems", () => {
        expect(asActor(env.createActor()).crippledSystems).toEqual([]);
    });

    test("steamjack tokens have no resource bar", () => {
        const actor = {type: "steamjack", updateSource: jest.fn()};
        env.callHook("preCreateActor", actor, {system: {}}, {}, "u");
        expect(actor.updateSource.mock.calls[0][0].prototypeToken.bar1).toBeUndefined();
    });
});

describe("resource maximums", () => {
    test("disabled fatigue and focus keep their stored maximum", () => {
        const actor = asActor(env.createActor({system: {fatigue: {enabled: false, max: 99}, focus: {enabled: false, max: 77}}}));
        actor.prepareData();
        expect(actor.system.fatigue.max).toBe(99);
        expect(actor.system.focus.max).toBe(77);
    });

    test("enabled fatigue is twice ARC and focus equals ARC", () => {
        const actor = asActor(env.createActor({system: {fatigue: {enabled: true, max: 99}, focus: {enabled: true, max: 77}}}));
        actor.prepareData();
        expect(actor.system.fatigue.max).toBe(8);
        expect(actor.system.focus.max).toBe(4);
    });
});

describe("updateActor chassis sizes", () => {
    test.each([["light", 2], ["medium", 2], ["heavy", 3]])("%s chassis resizes to %i squares", async (chassisSize, size) => {
        const actor = env.createActor({type: "steamjack"});
        const token = env.createToken("t", actor);

        await Promise.all(env.callHook("updateActor", actor, {system: {chassisSize}}, {}, "u"));

        expect(actor.update).toHaveBeenCalledWith({"prototypeToken.width": size, "prototypeToken.height": size});
        expect(token.document.update).toHaveBeenCalledWith({width: size, height: size});
    });

    test("only tokens of that actor are resized and other actors are ignored", async () => {
        const jack = env.createActor({type: "steamjack"});
        const other = env.createActor({type: "steamjack"});
        env.createToken("mine", jack);
        const stranger = env.createToken("other", other);

        await Promise.all(env.callHook("updateActor", jack, {system: {chassisSize: "heavy"}}, {}, "u"));
        expect(stranger.document.update).not.toHaveBeenCalled();

        const npc = env.createActor({type: "npc"});
        await Promise.all(env.callHook("updateActor", npc, {system: {chassisSize: "heavy"}}, {}, "u"));
        expect(npc.update).not.toHaveBeenCalled();
    });
});

describe("NPC derived overrides", () => {
    const npc = (overrides, type = "npc") => {
        const data = env.createActor({type});
        data.system.derivedOverrides = overrides;
        return asActor(data);
    };
    // The default test actor computes {MOVE: 6, INIT: 13, DEF: 13, ARM: 6, WILL: 9}
    const computed = {MOVE: 6, INIT: 13, DEF: 13, ARM: 6, WILL: 9};

    test("blank fields keep the calculation", () => {
        const actor = npc({MOVE: null, INIT: null, DEF: "", ARM: null, WILL: null});
        actor.prepareData();
        expect(actor.system.derivedAttributes).toEqual(computed);
    });

    test("typed fields replace only their own value", () => {
        const actor = npc({DEF: 17, ARM: null});
        actor.prepareData();
        expect(actor.system.derivedAttributes).toEqual({...computed, DEF: 17});
    });

    test("zero is a valid override", () => {
        const actor = npc({ARM: 0});
        actor.prepareData();
        expect(actor.system.derivedAttributes.ARM).toBe(0);
    });

    test("a MOVE override also sets the current movement used by the ruler", () => {
        const actor = npc({MOVE: 9});
        actor.prepareData();
        expect(actor.system.derivedAttributes.MOVE).toBe(9);
        expect(actor.system.movement.current).toBe(9);
    });

    test("the overrides do not change the stored HP or the computed values kept for the sheet", () => {
        const actor = npc({DEF: 17});
        const hp = {...actor.system.hp};
        actor.prepareData();
        expect(actor.system.hp).toEqual(hp);
        expect(actor.computedDerived.DEF).toBe(13);
        expect(actor.system.derivedOverrides.DEF).toBe(17);
    });

    test("preparing twice gives the same result", () => {
        const actor = npc({DEF: 17});
        actor.prepareData();
        actor.prepareData();
        expect(actor.system.derivedAttributes.DEF).toBe(17);
    });

    test.each(["character", "steamjack"])("a %s ignores overrides", type => {
        const actor = npc({DEF: 99}, type);
        actor.system.derivedAttributes = {DEF: 5};
        actor.prepareData();
        expect(actor.system.derivedAttributes.DEF).toBe(type === "character" ? 13 : 5);
    });
});
