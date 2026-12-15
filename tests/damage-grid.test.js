const logic = require("../src/logic.js");

const cell = (type = "blank", destroyed = false) => ({type, destroyed});
const column = (...cells) => ({height: cells.length, cells});
const gridOf = (...columns) => ({columns});
// Six columns of three boxes: M in the middle of column 1, C at the bottom of column 6.
const sample = () => gridOf(
    column(cell(), cell("M"), cell()),
    column(cell(), cell("L"), cell("L")),
    column(cell(), cell("R"), cell()),
    column(cell(), cell(), cell()),
    column(cell(), cell(), cell()),
    column(cell(), cell(), cell("C"))
);

describe("cycleCellType", () => {
    test.each([
        ["blank", "L"], ["L", "R"], ["R", "M"], ["M", "C"], ["C", "blank"],
        [" Blank", "L"], ["", "L"], ["unknown", "L"], ["m", "C"]
    ])("%s becomes %s", (type, next) => {
        expect(logic.cycleCellType(type)).toBe(next);
    });
});

describe("editing helpers", () => {
    test("toggleCellDestroyed flips one box and leaves the given grid untouched", () => {
        const grid = sample();
        const result = logic.toggleCellDestroyed(grid, 1, 2);

        expect(result.columns[1].cells[2].destroyed).toBe(true);
        expect(logic.toggleCellDestroyed(result, 1, 2).columns[1].cells[2].destroyed).toBe(false);
        expect(grid.columns[1].cells[2].destroyed).toBe(false);
    });

    test("cycleCellTypeAt changes the type of one box", () => {
        expect(logic.cycleCellTypeAt(sample(), 0, 0).columns[0].cells[0].type).toBe("L");
        expect(logic.cycleCellTypeAt(sample(), 0, 1).columns[0].cells[1].type).toBe("C");
    });

    test("setColumnHeight adds blank boxes or removes the extra ones", () => {
        const taller = logic.setColumnHeight(sample(), 0, 5);
        expect(taller.columns[0].cells).toHaveLength(5);
        expect(taller.columns[0].cells[4]).toEqual(cell());

        const shorter = logic.setColumnHeight(sample(), 1, 1);
        expect(shorter.columns[1].cells).toEqual([cell()]);
    });

    test("setColumnHeight ignores invalid values and unknown columns", () => {
        expect(logic.setColumnHeight(sample(), 0, "abc").columns[0].height).toBe(3);
        expect(logic.setColumnHeight(sample(), 0, -4).columns[0].height).toBe(0);
        expect(logic.setColumnHeight(sample(), 9, 5).columns).toHaveLength(6);
    });
});

describe("getCrippledSystems", () => {
    test("nothing is crippled while a box of the system remains", () => {
        const grid = sample();
        grid.columns[1].cells[1].destroyed = true;
        expect(logic.getCrippledSystems(grid)).toEqual([]);
    });

    test("a system is crippled when all of its boxes are destroyed", () => {
        const grid = sample();
        grid.columns[1].cells[1].destroyed = true;
        grid.columns[1].cells[2].destroyed = true;
        grid.columns[5].cells[2].destroyed = true;
        expect(logic.getCrippledSystems(grid)).toEqual(["L", "C"]);
    });

    test("a system without boxes is never crippled", () => {
        const grid = gridOf(column(cell(), cell("M", true)));
        expect(logic.getCrippledSystems(grid)).toEqual(["M"]);
        expect(logic.getCrippledSystems(gridOf(column(cell(), cell())))).toEqual([]);
    });

    test("is safe with missing data", () => {
        expect(logic.getCrippledSystems(undefined)).toEqual([]);
        expect(logic.getCrippledSystems({})).toEqual([]);
    });
});

describe("dealDamageToGrid", () => {
    test("fills the chosen column from the top and moves right when it is full", () => {
        const result = logic.dealDamageToGrid(sample(), 4, 0);

        expect(result.boxesDestroyed).toBe(4);
        expect(result.grid.columns[0].cells.map(c => c.destroyed)).toEqual([true, true, true]);
        expect(result.grid.columns[1].cells.map(c => c.destroyed)).toEqual([true, false, false]);
    });

    test("wraps from the last column to the first", () => {
        const result = logic.dealDamageToGrid(sample(), 4, 5);

        expect(result.grid.columns[5].cells.every(c => c.destroyed)).toBe(true);
        expect(result.grid.columns[0].cells[0].destroyed).toBe(true);
    });

    test("reports the systems that became crippled", () => {
        const first = logic.dealDamageToGrid(sample(), 3, 5);
        expect(first.crippled).toEqual(["C"]);
        expect(first.newlyCrippled).toEqual(["C"]);

        const second = logic.dealDamageToGrid(first.grid, 1, 5);
        expect(second.crippled).toEqual(["C"]);
        expect(second.newlyCrippled).toEqual([]);
    });

    test("reports the damage that did not fit", () => {
        const sixBoxes = gridOf(...Array.from({length: 6}, () => column(cell())));
        const result = logic.dealDamageToGrid(sixBoxes, 9, 0);
        expect(result.boxesDestroyed).toBe(6);
        expect(result.overflow).toBe(3);
    });

    test("does not change the grid it receives", () => {
        const grid = sample();
        logic.dealDamageToGrid(grid, 6, 0);
        expect(logic.countDestroyedCells(grid)).toBe(0);
    });

    test("no damage changes nothing", () => {
        const result = logic.dealDamageToGrid(sample(), 0, 0);
        expect(result.boxesDestroyed).toBe(0);
        expect(result.overflow).toBe(0);
    });
});

describe("getGridView", () => {
    test("describes the columns, letters and systems for the sheet", () => {
        const grid = sample();
        grid.columns[5].cells[2].destroyed = true;
        const view = logic.getGridView(grid);

        expect(view.columns).toHaveLength(6);
        expect(view.columns[0]).toMatchObject({index: 0, number: 1, height: 3});
        expect(view.columns[0].cells[1]).toEqual({row: 1, type: "M", letter: "M", destroyed: false});
        expect(view.columns[0].cells[0].letter).toBe("");
        expect(view.systems).toEqual([
            {code: "L", crippled: false}, {code: "R", crippled: false},
            {code: "M", crippled: false}, {code: "C", crippled: true}
        ]);
    });

    test("builds an empty six column grid when there is no data", () => {
        expect(logic.getGridView(undefined).columns).toHaveLength(6);
    });
});
