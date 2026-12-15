const {installFoundry} = require("./mocks/foundry");
const logic = require("../src/logic.js");

let env;
beforeEach(() => {
    env = installFoundry();
    CONFIG.statusEffects.push({
        id: "exhausted",
        label: "IKRPG.Status.Exhausted",
        icon: "systems/ikrpg/icons/exhausted.svg",
        flags: {core: {statusId: "exhausted"}}
    });
});

// ARC 8, máximo 16
const willWeaver = (value, enabled = true) => env.createActor({
    system: {secondaryAttributes: {ARC: 8}, fatigue: {enabled, value, max: 16}}
});

describe("increaseFatigue", () => {
    test.each([
        ["até o ARC", 4, 2, 6],
        ["acima do máximo", 16, 1, 17]
    ])("%s: grava o valor sem rolar", async (_, value, cost, expected) => {
        const actor = willWeaver(value);
        jest.spyOn(console, "log").mockImplementation(() => {});

        await logic.increaseFatigue(actor, cost);
        await env.flush();

        expect(actor.system.fatigue.value).toBe(expected);
        expect(env.rolls).toHaveLength(0);
        console.log.mockRestore();
    });

    test("BUG atual: não rola no uso que ultrapassa o ARC", async () => {
        const actor = willWeaver(8);
        await logic.increaseFatigue(actor, 1);
        await env.flush();

        expect(actor.system.fatigue.value).toBe(9);
        expect(env.rolls).toHaveLength(0);
    });

    test("BUG atual: quando rola, compara com a fadiga anterior ao custo", async () => {
        const actor = willWeaver(10);
        env.rollTotals = [10]; // passa contra 10; falharia contra o novo valor, 12

        await logic.increaseFatigue(actor, 2);
        await env.flush();

        expect(env.messages[0].flavor).toContain('"fatigue":10');
        expect(env.messages[1].content).toContain("IKRPG.Chat.Fatigue.Success");
        expect(actor.system.fatigue.value).toBe(12);
    });

    test("fadiga desabilitada não altera nada", async () => {
        const actor = willWeaver(10, false);
        await logic.increaseFatigue(actor, 2);
        expect(actor.update).not.toHaveBeenCalled();
    });
});

describe("fatigueRoll", () => {
    test("não rola se a fadiga não passou do ARC", async () => {
        await logic.fatigueRoll(willWeaver(8));
        expect(env.rolls).toHaveLength(0);
    });

    test("total igual à fadiga é sucesso", async () => {
        const actor = willWeaver(10);
        env.rollTotals = [10];

        await logic.fatigueRoll(actor);

        expect(env.rolls[0].formula).toBe("2d6");
        expect(env.messages[1].content).toContain("IKRPG.Chat.Fatigue.Success");
        expect(actor.update).not.toHaveBeenCalled();
    });

    test("total menor que a fadiga marca exaustão e tenta criar o efeito", async () => {
        const actor = willWeaver(14);
        // A rejeição do efeito é testada abaixo; aqui só registramos o pedido.
        actor.createEmbeddedDocuments.mockResolvedValue([]);
        env.rollTotals = [12];

        await logic.fatigueRoll(actor);
        await env.flush();

        expect(actor.system.fatigue.exhausted).toBe(true);
        expect(env.messages[1].content).toContain("IKRPG.Chat.Fatigue.Fail");
        expect(actor.createEmbeddedDocuments).toHaveBeenCalledWith("ActiveEffect", [expect.any(Object)]);
    });

    test("BUG atual: a mensagem da rolagem sai sem o ator", async () => {
        env.rollTotals = [10];
        await logic.fatigueRoll(willWeaver(10));
        expect(env.messages[0].speaker).toEqual({actor: undefined});
    });
});

describe("applyExhaustedStatus na v14", () => {
    test("BUG atual: efeito sem `name` é rejeitado e não há ícone", async () => {
        const actor = willWeaver(14);

        await expect(logic.applyExhaustedStatus(actor)).rejects.toThrow("name may not be undefined");

        const [, [effect]] = actor.createEmbeddedDocuments.mock.calls[0];
        expect(effect).toEqual({
            label: "IKRPG.Status.Exhausted",
            icon: "systems/ikrpg/icons/exhausted.svg",
            origin: actor.uuid,
            disabled: false,
            flags: {core: {statusId: "exhausted"}}
        });
    });

    test("BUG atual: ator com qualquer efeito lança TypeError (effect.data não existe)", async () => {
        const actor = willWeaver(14);
        actor.effects.set("e1", {id: "e1", name: "Outro", flags: {}, statuses: new Set()});

        await expect(logic.applyExhaustedStatus(actor)).rejects.toThrow(TypeError);
        expect(actor.createEmbeddedDocuments).not.toHaveBeenCalled();
    });
});
