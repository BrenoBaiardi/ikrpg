const {installFoundry} = require("./mocks/foundry");
const logic = require("../src/fatigue-focus.js");

let env;
beforeEach(() => {
    env = installFoundry();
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

    test("rolls on the use that exceeds ARC, without waiting for a later action", async () => {
        const actor = willWeaver(8);
        env.rollTotals = [12];

        await logic.increaseFatigue(actor, 1);

        expect(actor.system.fatigue.value).toBe(9);
        expect(env.rolls.map(r => r.formula)).toEqual(["2d6"]);
        expect(env.messages[0].flavor).toContain('"fatigue":9');
        expect(env.messages[1].content).toContain("IKRPG.Chat.Fatigue.Success");
    });

    test("rolls against the fatigue after the cost, and fails when the roll is below it", async () => {
        const actor = willWeaver(10);
        env.rollTotals = [10]; // would pass against the old 10, fails against the new 12

        await logic.increaseFatigue(actor, 2);

        expect(actor.system.fatigue.value).toBe(12);
        expect(env.messages[0].flavor).toContain('"fatigue":12');
        expect(env.messages[1].content).toContain("IKRPG.Chat.Fatigue.Fail");
        expect(actor.system.fatigue.exhausted).toBe(true);
        expect(actor.statuses.has("exhausted")).toBe(true);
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

    test("total below fatigue marks exhaustion and applies the status", async () => {
        const actor = willWeaver(14);
        env.rollTotals = [12];

        await logic.fatigueRoll(actor);
        await env.flush();

        expect(actor.system.fatigue.exhausted).toBe(true);
        expect(env.messages[1].content).toContain("IKRPG.Chat.Fatigue.Fail");
        expect(actor.toggleStatusEffect).toHaveBeenCalledWith("exhausted", {active: true});
    });

    test("the roll message is sent in the name of the actor", async () => {
        env.rollTotals = [10];
        const actor = willWeaver(10);
        await logic.fatigueRoll(actor);
        expect(env.messages[0].speaker).toEqual({actor: actor.id});
    });
});

describe("applyExhaustedStatus", () => {
    test("reminds the player once that the character must rest for 1 hour", async () => {
        const actor = willWeaver(14);
        const before = env.messages.length;

        await logic.applyExhaustedStatus(actor);
        await logic.applyExhaustedStatus(actor);

        const reminders = env.messages.slice(before);
        expect(reminders).toHaveLength(1);
        expect(reminders[0].content).toContain("IKRPG.Chat.Exhausted.Rest");
    });

    test("applies the exhausted status once", async () => {
        const actor = willWeaver(14);

        await logic.applyExhaustedStatus(actor);
        await logic.applyExhaustedStatus(actor);

        expect(actor.toggleStatusEffect).toHaveBeenCalledTimes(1);
        expect(actor.toggleStatusEffect).toHaveBeenCalledWith("exhausted", {active: true});
        expect(actor.statuses.has("exhausted")).toBe(true);
    });

    test("does nothing when the actor is already exhausted", async () => {
        const actor = willWeaver(14);
        actor.statuses.add("exhausted");

        await logic.applyExhaustedStatus(actor);

        expect(actor.toggleStatusEffect).not.toHaveBeenCalled();
    });
});
