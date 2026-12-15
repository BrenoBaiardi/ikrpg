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

// ARC 8, maximum 16
const willWeaver = (value, enabled = true) => env.createActor({
    system: {secondaryAttributes: {ARC: 8}, fatigue: {enabled, value, max: 16}}
});

describe("increaseFatigue", () => {
    test.each([
        ["up to ARC", 4, 2, 6],
        ["above the maximum", 16, 1, 17]
    ])("%s: stores the value without rolling", async (_, value, cost, expected) => {
        const actor = willWeaver(value);
        jest.spyOn(console, "log").mockImplementation(() => {});

        await logic.increaseFatigue(actor, cost);
        await env.flush();

        expect(actor.system.fatigue.value).toBe(expected);
        expect(env.rolls).toHaveLength(0);
        console.log.mockRestore();
    });

    test("CURRENT BUG: does not roll on the use that exceeds ARC", async () => {
        const actor = willWeaver(8);
        await logic.increaseFatigue(actor, 1);
        await env.flush();

        expect(actor.system.fatigue.value).toBe(9);
        expect(env.rolls).toHaveLength(0);
    });

    test("CURRENT BUG: when it rolls, compares against the fatigue before the cost", async () => {
        const actor = willWeaver(10);
        env.rollTotals = [10]; // passes against 10; would fail against the new value, 12

        await logic.increaseFatigue(actor, 2);
        await env.flush();

        expect(env.messages[0].flavor).toContain('"fatigue":10');
        expect(env.messages[1].content).toContain("IKRPG.Chat.Fatigue.Success");
        expect(actor.system.fatigue.value).toBe(12);
    });

    test("disabled fatigue changes nothing", async () => {
        const actor = willWeaver(10, false);
        await logic.increaseFatigue(actor, 2);
        expect(actor.update).not.toHaveBeenCalled();
    });
});

describe("fatigueRoll", () => {
    test("does not roll if fatigue has not exceeded ARC", async () => {
        await logic.fatigueRoll(willWeaver(8));
        expect(env.rolls).toHaveLength(0);
    });

    test("total equal to fatigue is a success", async () => {
        const actor = willWeaver(10);
        env.rollTotals = [10];

        await logic.fatigueRoll(actor);

        expect(env.rolls[0].formula).toBe("2d6");
        expect(env.messages[1].content).toContain("IKRPG.Chat.Fatigue.Success");
        expect(actor.update).not.toHaveBeenCalled();
    });

    test("total below fatigue marks exhaustion and tries to create the effect", async () => {
        const actor = willWeaver(14);
        // The effect rejection is tested below; here we only record the request.
        actor.createEmbeddedDocuments.mockResolvedValue([]);
        env.rollTotals = [12];

        await logic.fatigueRoll(actor);
        await env.flush();

        expect(actor.system.fatigue.exhausted).toBe(true);
        expect(env.messages[1].content).toContain("IKRPG.Chat.Fatigue.Fail");
        expect(actor.createEmbeddedDocuments).toHaveBeenCalledWith("ActiveEffect", [expect.any(Object)]);
    });

    test("CURRENT BUG: the roll message is sent without the actor", async () => {
        env.rollTotals = [10];
        await logic.fatigueRoll(willWeaver(10));
        expect(env.messages[0].speaker).toEqual({actor: undefined});
    });
});

describe("applyExhaustedStatus on v14", () => {
    test("CURRENT BUG: effect without `name` is rejected and there is no icon", async () => {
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

    test("CURRENT BUG: actor with any effect throws TypeError (effect.data does not exist)", async () => {
        const actor = willWeaver(14);
        actor.effects.set("e1", {id: "e1", name: "Other", flags: {}, statuses: new Set()});

        await expect(logic.applyExhaustedStatus(actor)).rejects.toThrow(TypeError);
        expect(actor.createEmbeddedDocuments).not.toHaveBeenCalled();
    });
});
