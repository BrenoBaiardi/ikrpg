const {installFoundry} = require("./mocks/foundry");
const logic = {
    ...require("../src/rules.js"),
    ...require("../src/damage-grid.js"),
    ...require("../src/fatigue-focus.js")
};

let env;
beforeEach(() => {
    env = installFoundry();
});

describe("focus boundaries", () => {
    const caster = value => env.createActor({system: {focus: {enabled: true, value, max: 8}}});

    test("useFocus can spend exactly all the focus", async () => {
        const actor = caster(3);
        await expect(logic.useFocus(actor, 3)).resolves.toBe(0);
        expect(actor.system.focus.value).toBe(0);
        expect(ui.notifications.warn).not.toHaveBeenCalled();
    });

    test("useFocus refuses one point more than available, with a warning", async () => {
        const actor = caster(3);
        await expect(logic.useFocus(actor, 4)).resolves.toBe(3);
        expect(actor.update).not.toHaveBeenCalled();
        expect(ui.notifications.warn).toHaveBeenCalledTimes(1);
    });

    test.each([[3, 3, true], [3, 4, false], [3, 2, true]])("checkFocus with %i focus and cost %i is %s", (value, cost, expected) => {
        expect(logic.checkFocus(caster(value), cost)).toBe(expected);
    });
});

describe("fatigue boundaries", () => {
    // ARC 8, maximum 16
    const weaver = value => env.createActor({system: {secondaryAttributes: {ARC: 8}, fatigue: {enabled: true, value, max: 16}}});

    test("reaching exactly the maximum is stored and still rolls the fatigue check", async () => {
        const actor = weaver(14);
        env.rollTotals = [20];
        jest.spyOn(console, "log").mockImplementation(() => {});

        await logic.increaseFatigue(actor, 2);
        await env.flush();

        expect(actor.system.fatigue.value).toBe(16);
        expect(env.rolls).toHaveLength(1);
        expect(console.log).not.toHaveBeenCalled();
        console.log.mockRestore();
    });

    test("going past the maximum takes the no-roll branch", async () => {
        const actor = weaver(15);
        jest.spyOn(console, "log").mockImplementation(() => {});

        await logic.increaseFatigue(actor, 2);
        await env.flush();

        expect(console.log).toHaveBeenCalledTimes(1);
        expect(env.rolls).toHaveLength(0);
        console.log.mockRestore();
    });
});

describe("damage start column validation", () => {
    const grid = () => ({columns: Array.from({length: 6}, () => ({height: 2, cells: [
        {type: "blank", destroyed: false}, {type: "blank", destroyed: false}
    ]}))});
    const destroyedPerColumn = g => g.columns.map(c => c.cells.filter(x => x.destroyed).length);

    afterEach(() => jest.restoreAllMocks());

    test.each([[0, [1, 0, 0, 0, 0, 0]], [5, [0, 0, 0, 0, 0, 1]], [3, [0, 0, 0, 1, 0, 0]]])(
        "a valid start column %i is used", (start, expected) => {
            const random = jest.spyOn(Math, "random");
            expect(destroyedPerColumn(logic.applyDamageToGridData(grid(), 1, start))).toEqual(expected);
            expect(random).not.toHaveBeenCalled();
        });

    test.each([[-1], [6], [7], [1.5], [NaN], ["2"], [null], [undefined]])(
        "an invalid start column %p falls back to a random column", start => {
            jest.spyOn(Math, "random").mockReturnValue(0.99); // the last column
            expect(destroyedPerColumn(logic.applyDamageToGridData(grid(), 1, start))).toEqual([0, 0, 0, 0, 0, 1]);
        });

    test("an empty grid or zero damage returns the grid unchanged", () => {
        const empty = {columns: []};
        expect(logic.applyDamageToGridData(empty, 3)).toEqual({columns: []});
        expect(logic.applyDamageToGridData({}, 3)).toEqual({});

        const full = grid();
        logic.applyDamageToGridData(full, 0, 0);
        logic.applyDamageToGridData(full, -2, 0);
        logic.applyDamageToGridData(full, 0.9, 0);
        expect(destroyedPerColumn(full)).toEqual([0, 0, 0, 0, 0, 0]);
    });

    test("fractional damage is floored", () => {
        expect(destroyedPerColumn(logic.applyDamageToGridData(grid(), 2.9, 0))).toEqual([2, 0, 0, 0, 0, 0]);
    });
});

describe("dealDamageToGrid counts", () => {
    test("counts only the boxes destroyed by this hit, not the ones already destroyed", () => {
        const cell = destroyed => ({type: "blank", destroyed});
        const grid = {columns: Array.from({length: 6}, (_, i) => ({height: 3, cells: [cell(i === 0), cell(false), cell(false)]}))};

        const result = logic.dealDamageToGrid(grid, 2, 0);

        expect(result.boxesDestroyed).toBe(2);
        expect(result.grid.columns[0].cells.map(c => c.destroyed)).toEqual([true, true, true]);
    });
});

describe("derived overrides", () => {
    test.each([[5, true], [0, true], ["7", true], [-2, true], [null, false], [undefined, false], ["", false], ["abc", false], [NaN, false]])(
        "isOverrideSet(%p) is %s", (value, expected) => {
            expect(logic.isOverrideSet(value)).toBe(expected);
        });

    test("typed values replace the computed ones and blank ones keep them", () => {
        const derived = {MOVE: 5, INIT: 13, DEF: 11, ARM: 9, WILL: 9};
        const result = logic.applyDerivedOverrides(derived, {MOVE: null, INIT: "", DEF: 15, ARM: 0, WILL: "abc"});

        expect(result).toEqual({MOVE: 5, INIT: 13, DEF: 15, ARM: 0, WILL: 9});
        expect(derived.DEF).toBe(11);
    });

    test("without overrides the values are copied unchanged", () => {
        const derived = {DEF: 11};
        expect(logic.applyDerivedOverrides(derived, undefined)).toEqual({DEF: 11});
        expect(logic.applyDerivedOverrides(derived, undefined)).not.toBe(derived);
    });

    test("an override for an unknown attribute is added as typed", () => {
        expect(logic.applyDerivedOverrides({DEF: 1}, {EXTRA: "4"})).toEqual({DEF: 1, EXTRA: 4});
    });
});
