const {installFoundry, clickEvent} = require("./mocks/foundry");
const logic = {
    ...require("../src/dialogs.js"),
    ...require("../src/roll-handlers.js")
};

let env;
beforeEach(() => {
    env = installFoundry();
});

const speakerOf = actor => ({speaker: {actor: actor.id}});
const target = (name, DEF, id = name) => ({id, name, actor: {system: {derivedAttributes: {DEF}}}});

describe("promptBonus", () => {
    test.each([
        ["roll", "", "2d6+5+2+0"],
        ["roll", " 3 ", "2d6+5+2+3"],
        ["boost", "", "3d6kh2+5+2+0"],
        ["close", "", "2d6+5+2"]
    ])("%s button with bonus '%s' produces %s", async (button, bonus, formula) => {
        env.dialogAnswer = {button, bonus};
        await expect(logic.promptBonus("5+2")).resolves.toBe(formula);
    });

    test("a dismissed dialog gives a normal roll with the default modifiers", async () => {
        env.dialogAnswer = null;
        await expect(logic.promptBonus("5+2")).resolves.toBe("2d6+5+2");
    });

    test("the dialog offers a bonus field and the roll and boost buttons, all translated", async () => {
        await logic.promptBonus("1");

        const [dialog] = env.dialogs;
        expect(dialog.window.title).toBe("IKRPG.Dialog.Bonus.Title");
        expect(dialog.content).toContain('name="bonus"');
        expect(dialog.content).toContain("IKRPG.Dialog.Bonus.Label");
        expect(dialog.buttons.map(b => [b.action, b.label, b.default ?? false])).toEqual([
            ["roll", "IKRPG.Dialog.Bonus.Roll", true],
            ["boost", "IKRPG.Dialog.Bonus.Boost", false]
        ]);
        expect(dialog.rejectClose).toBe(false);
    });
});

describe("handleAttackRoll", () => {
    test("weapon: adds attribute, skill and modifier and posts the result per target", async () => {
        const actor = env.createActor({system: {militarySkills: [{name: "Sword", attr: "PRW", level: 2}]}});
        env.createItem(actor, {id: "w", name: "Sword blade", type: "meleeWeapon", system: {skill: "Sword", attackMod: 1}});
        game.user.targets = new Set([target("Target A", 12), target("Target B", 14)]);
        env.rollTotals = [13];

        await logic.handleAttackRoll(clickEvent({itemId: "w"}), speakerOf(actor));

        expect(env.rolls.map(r => r.formula)).toEqual(["2d6+4 + 2 + 1+0"]);
        expect(env.messages).toHaveLength(2);
        expect(env.messages[1].content).toContain('IKRPG.Chat.Attack.Hit</strong> IKRPG.Chat.Attack.Versus {"name":"Target A","def":12}');
        expect(env.messages[1].content).toContain('IKRPG.Chat.Attack.Miss</strong> IKRPG.Chat.Attack.Versus {"name":"Target B","def":14}');
    });

    test("without targets posts only the roll", async () => {
        const actor = env.createActor();
        env.createItem(actor, {id: "s", type: "spell"});
        env.rollTotals = [9];

        await logic.handleAttackRoll(clickEvent({itemId: "s"}), speakerOf(actor));

        expect(env.rolls[0].formula).toBe("2d6+4 + 0 + 0+0");
        expect(env.messages).toHaveLength(1);
    });

    test.each([
        ["actor", {speaker: {actor: "missing"}}, "IKRPG.Notify.ActorMissing"],
        ["item", null, "IKRPG.Notify.ItemMissing"]
    ])("warns when the %s is missing and does not roll", async (_, message, warning) => {
        const actor = env.createActor();
        await logic.handleAttackRoll(clickEvent({itemId: "x"}), message ?? speakerOf(actor));
        expect(ui.notifications.warn).toHaveBeenCalledWith(warning);
        expect(env.rolls).toHaveLength(0);
    });
});

describe("handleDamageRoll", () => {
    test.each([
        ["meleeWeapon", "2d6+3 + 5+0"],
        ["rangedWeapon", "2d6+3+0"],
        ["spell", "2d6+3+0"]
    ])("%s uses the formula %s", async (type, formula) => {
        const actor = env.createActor();
        env.createItem(actor, {id: "i", type, system: {pow: 3}});
        env.rollTotals = [11];

        await logic.handleDamageRoll(clickEvent({itemId: "i"}), speakerOf(actor));

        expect(env.rolls.at(-1).formula).toBe(formula);
        expect(env.messages).toHaveLength(1);
    });

    test("other item types roll 2d6 without opening the dialog", async () => {
        const actor = env.createActor();
        env.createItem(actor, {id: "i", type: "equipment"});
        env.rollTotals = [7];

        await logic.handleDamageRoll(clickEvent({itemId: "i"}), speakerOf(actor));

        expect(env.rolls.map(r => r.formula)).toEqual(["2d6"]);
        expect(env.dialogs).toHaveLength(0);
    });

    test("with targets offers an apply damage button for each one", async () => {
        const actor = env.createActor();
        env.createItem(actor, {id: "i", type: "rangedWeapon", system: {pow: 10}});
        game.user.targets = new Set([target("A", 10, "tA"), target("B", 10, "tB")]);
        env.rollTotals = [17];

        await logic.handleDamageRoll(clickEvent({itemId: "i"}), speakerOf(actor));

        const {content} = env.messages[1];
        expect(content).toContain('data-target-id="tA" data-damage="17"');
        expect(content).toContain('data-target-id="tB" data-damage="17"');
    });
});

describe("handleItemRoll", () => {
    test("posts the card with attack and damage buttons", async () => {
        const actor = env.createActor();
        const item = env.createItem(actor, {id: "i", name: "Rifle"});

        await logic.handleItemRoll(item, actor);

        expect(env.messages[0].content).toContain('class="attack-roll" data-item-id="i"');
        expect(env.messages[0].content).toContain('class="damage-roll" data-item-id="i"');
        expect(env.messages[0].content).toContain("IKRPG.Chat.Target.Empty");
    });
});

describe("handleSpellRoll", () => {
    const spell = (actor, system) => env.createItem(actor, {name: "Bolt", type: "spell", system});

    test("enough focus: posts the offensive card, announces the cost and subtracts it", async () => {
        const actor = env.createActor({system: {focus: {enabled: true, value: 4}}});

        await logic.handleSpellRoll(spell(actor, {cost: 3, offensive: true}), actor);
        await env.flush();

        expect(env.messages).toHaveLength(2);
        expect(env.messages[0].content).toContain('IKRPG.Chat.Card.Casting {"name":"Bolt"}');
        expect(env.messages[1].content).toContain('IKRPG.Chat.Spell.Focus {"name":"Actor","itemName":"Bolt","itemSystemCost":3}');
        expect(actor.system.focus.value).toBe(1);
    });

    test("not enough focus: only warns", async () => {
        const actor = env.createActor({system: {focus: {enabled: true, value: 1}}});

        await logic.handleSpellRoll(spell(actor, {cost: 3, offensive: true}), actor);
        await env.flush();

        expect(env.messages).toHaveLength(0);
        expect(actor.system.focus.value).toBe(1);
        expect(ui.notifications.warn).toHaveBeenCalledWith("IKRPG.Notify.NotEnoughFocus");
    });

    test("fatigue: non-offensive spell only records the cost", async () => {
        const actor = env.createActor({system: {fatigue: {enabled: true, value: 0}}});

        await logic.handleSpellRoll(spell(actor, {cost: 2, offensive: false}), actor);
        await env.flush();

        expect(env.messages).toHaveLength(1);
        expect(env.messages[0].content).toContain("IKRPG.Chat.Spell.Fatigue");
        expect(actor.system.fatigue.value).toBe(2);
    });

    test("without focus or fatigue does nothing", async () => {
        const actor = env.createActor();
        await logic.handleSpellRoll(spell(actor, {cost: 1, offensive: true}), actor);
        expect(env.messages).toHaveLength(0);
        expect(actor.update).not.toHaveBeenCalled();
    });
});

describe("a single target", () => {
    const one = () => { game.user.targets = new Set([target("Only", 10, "t1")]); };

    test("attack roll posts the result for one target", async () => {
        const actor = env.createActor();
        env.createItem(actor, {id: "w", type: "meleeWeapon", system: {}});
        one();
        env.rollTotals = [12];

        await logic.handleAttackRoll(clickEvent({itemId: "w"}), speakerOf(actor));

        expect(env.messages).toHaveLength(2);
        expect(env.messages[1].content).toContain('{"name":"Only","def":10}');
    });

    test("damage roll offers the apply button, titled with the item", async () => {
        const actor = env.createActor();
        env.createItem(actor, {id: "i", name: "Rifle", type: "rangedWeapon", system: {pow: 10}});
        one();
        env.rollTotals = [9];

        await logic.handleDamageRoll(clickEvent({itemId: "i"}), speakerOf(actor));

        expect(env.messages).toHaveLength(2);
        expect(env.messages[1].content).toMatch(/^<h3 class="ikrpg-chat-title">IKRPG\.Chat\.Damage\.Apply .*Rifle.*<\/h3>/);
        expect(env.messages[1].content).toContain('data-target-id="t1" data-damage="9"');
    });

    test("item card lists the target instead of the empty notice", async () => {
        const actor = env.createActor();
        const item = env.createItem(actor, {id: "i", name: "Rifle"});
        one();

        await logic.handleItemRoll(item, actor);

        expect(env.messages[0].content).toContain("IKRPG.Chat.Target.List");
        expect(env.messages[0].content).not.toContain("IKRPG.Chat.Target.Empty");
    });

    test("offensive spell card lists the target instead of the empty notice", async () => {
        const actor = env.createActor({system: {focus: {enabled: true, value: 4}}});
        const item = env.createItem(actor, {name: "Bolt", type: "spell", system: {cost: 1, offensive: true}});
        one();

        await logic.handleSpellRoll(item, actor);

        expect(env.messages[0].content).toContain("IKRPG.Chat.Target.List");
        expect(env.messages[0].content).not.toContain("IKRPG.Chat.Target.Empty");
    });
});

describe("skill names", () => {
    const logic = {
        ...require("../src/dialogs.js"),
        ...require("../src/roll-handlers.js")
    };

    test("skillLabel translates a known id and keeps an unknown name", () => {
        game.i18n.has = key => key === "IKRPG.Sheet.Skills.GreatWeapon";
        expect(logic.skillLabel("GreatWeapon")).toBe("IKRPG.Sheet.Skills.GreatWeapon");
        expect(logic.skillLabel("Great Weapon")).toBe("IKRPG.Sheet.Skills.GreatWeapon");
        expect(logic.skillLabel("My Custom Skill")).toBe("My Custom Skill");
        expect(logic.skillLabel(undefined)).toBe("");
    });

    test("an item finds the skill of a character saved with the old name", () => {
        const actor = {system: {militarySkills: [{name: "Great Weapon", attr: "PRW", level: 2}]}};
        expect(logic.findMilitarySkill({system: {skill: "GreatWeapon"}}, actor).level).toBe(2);
    });
});
