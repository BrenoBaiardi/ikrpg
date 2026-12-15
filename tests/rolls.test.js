const {installFoundry, clickEvent} = require("./mocks/foundry");
const logic = require("../src/logic.js");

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
    ])("botão %s com bônus '%s' gera %s", async (button, bonus, formula) => {
        env.dialogAnswer = {button, bonus};
        await expect(logic.promptBonus("5+2")).resolves.toBe(formula);
    });
});

describe("handleAttackRoll", () => {
    test("arma: soma atributo, perícia e modificador e publica o resultado por alvo", async () => {
        const actor = env.createActor({system: {militarySkills: [{name: "Sword", attr: "PRW", level: 2}]}});
        env.createItem(actor, {id: "w", name: "Espada", type: "meleeWeapon", system: {skill: "Sword", attackMod: 1}});
        game.user.targets = new Set([target("Alvo A", 12), target("Alvo B", 14)]);
        env.rollTotals = [13];

        await logic.handleAttackRoll(clickEvent({itemId: "w"}), speakerOf(actor));

        expect(env.rolls.map(r => r.formula)).toEqual(["2d6+4 + 2 + 1+0"]);
        expect(env.messages).toHaveLength(2);
        expect(env.messages[1].content).toContain("✅ Hit! </strong> Contra Alvo A: DEF 12");
        expect(env.messages[1].content).toContain("❌ Miss! </strong> Contra Alvo B: DEF 14");
    });

    test("sem alvos publica só a rolagem", async () => {
        const actor = env.createActor();
        env.createItem(actor, {id: "s", type: "spell"});
        env.rollTotals = [9];

        await logic.handleAttackRoll(clickEvent({itemId: "s"}), speakerOf(actor));

        expect(env.rolls[0].formula).toBe("2d6+4 + 0 + 0+0");
        expect(env.messages).toHaveLength(1);
    });

    test.each([
        ["ator", {speaker: {actor: "nao-existe"}}, "Actor does not exist."],
        ["item", null, "Item does not exist."]
    ])("avisa quando falta o %s e não rola", async (_, message, warning) => {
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
    ])("%s usa a fórmula %s", async (type, formula) => {
        const actor = env.createActor();
        env.createItem(actor, {id: "i", type, system: {pow: 3}});
        env.rollTotals = [11];

        await logic.handleDamageRoll(clickEvent({itemId: "i"}), speakerOf(actor));

        expect(env.rolls.at(-1).formula).toBe(formula);
        expect(env.messages).toHaveLength(1);
    });

    test("outro tipo de item rola 2d6 sem abrir o diálogo", async () => {
        const actor = env.createActor();
        env.createItem(actor, {id: "i", type: "equipment"});
        env.rollTotals = [7];

        await logic.handleDamageRoll(clickEvent({itemId: "i"}), speakerOf(actor));

        expect(env.rolls.map(r => r.formula)).toEqual(["2d6"]);
        expect(env.dialogs).toHaveLength(0);
    });

    test("com alvos oferece um botão de aplicar dano para cada um", async () => {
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
    test("publica o card com os botões de ataque e dano", async () => {
        const actor = env.createActor();
        const item = env.createItem(actor, {id: "i", name: "Rifle"});

        await logic.handleItemRoll(item, actor);

        expect(env.messages[0].content).toContain('class="attack-roll" data-item-id="i"');
        expect(env.messages[0].content).toContain('class="damage-roll" data-item-id="i"');
        expect(env.messages[0].content).toContain("IKRPG.Chat.Target.Empty");
    });
});

describe("handleSpellRoll", () => {
    const spell = (actor, system) => env.createItem(actor, {name: "Raio", type: "spell", system});

    test("foco suficiente: publica o card ofensivo, avisa o gasto e desconta", async () => {
        const actor = env.createActor({system: {focus: {enabled: true, value: 4}}});

        await logic.handleSpellRoll(spell(actor, {cost: 3, offensive: true}), actor);
        await env.flush();

        expect(env.messages).toHaveLength(2);
        expect(env.messages[0].content).toContain("Casting -> Raio");
        expect(env.messages[1].content).toContain("spent <strong>3</strong> Focus");
        expect(actor.system.focus.value).toBe(1);
    });

    test("foco insuficiente: só avisa", async () => {
        const actor = env.createActor({system: {focus: {enabled: true, value: 1}}});

        await logic.handleSpellRoll(spell(actor, {cost: 3, offensive: true}), actor);
        await env.flush();

        expect(env.messages).toHaveLength(0);
        expect(actor.system.focus.value).toBe(1);
        expect(ui.notifications.warn).toHaveBeenCalledWith("Not enough Focus to cast the spell!");
    });

    test("fadiga: feitiço não ofensivo só registra o custo", async () => {
        const actor = env.createActor({system: {fatigue: {enabled: true, value: 0}}});

        await logic.handleSpellRoll(spell(actor, {cost: 2, offensive: false}), actor);
        await env.flush();

        expect(env.messages).toHaveLength(1);
        expect(env.messages[0].content).toContain("point(s) of Fatigue");
        expect(actor.system.fatigue.value).toBe(2);
    });

    test("sem foco nem fadiga não faz nada", async () => {
        const actor = env.createActor();
        await logic.handleSpellRoll(spell(actor, {cost: 1, offensive: true}), actor);
        expect(env.messages).toHaveLength(0);
        expect(actor.update).not.toHaveBeenCalled();
    });
});
