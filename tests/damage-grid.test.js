const logic = require("../src/damage-grid.js");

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

describe("system types", () => {
    test("there are six core systems and four special ones, without repeated codes", () => {
        expect(logic.GRID_CORE_SYSTEMS).toEqual(["L", "R", "H", "M", "C", "A"]);
        expect(logic.GRID_SPECIAL_SYSTEMS).toEqual(["S", "G", "I", "B"]);
        expect(new Set(logic.GRID_SYSTEMS).size).toBe(10);
    });

    test("the palette starts with blank and sets the special systems apart", () => {
        const palette = logic.getGridPalette();
        expect(palette.map(p => p.code)).toEqual(["blank", ...logic.GRID_SYSTEMS]);
        expect(palette.filter(p => p.special).map(p => p.code)).toEqual(["S", "G", "I", "B"]);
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

    test.each(["L", "R", "H", "M", "C", "A", "S", "G", "I", "B", "blank"])("setCellTypeAt can set %s", type => {
        const grid = sample();
        const result = logic.setCellTypeAt(grid, 3, 1, type);

        expect(result.columns[3].cells[1].type).toBe(type);
        expect(grid.columns[3].cells[1].type).toBe("blank");
    });

    test("setCellTypeAt ignores unknown types and boxes", () => {
        expect(logic.setCellTypeAt(sample(), 0, 0, "Z")).toEqual(sample());
        expect(logic.setCellTypeAt(sample(), 0, 0, "l")).toEqual(sample());
        expect(logic.setCellTypeAt(sample(), 9, 9, "L")).toEqual(sample());
    });

    test("setColumnHeight adds blank boxes on top and keeps the bottom ones", () => {
        const grid = sample();
        grid.columns[1].cells[2].destroyed = true;

        const taller = logic.setColumnHeight(grid, 1, 5);

        expect(taller.columns[1].height).toBe(5);
        expect(taller.columns[1].cells.map(c => c.type)).toEqual(["blank", "blank", "blank", "L", "L"]);
        expect(taller.columns[1].cells.map(c => c.destroyed)).toEqual([false, false, false, false, true]);
    });

    test("setColumnHeight removes boxes from the top and keeps the bottom ones", () => {
        const grid = sample();
        grid.columns[1].cells[2].destroyed = true;

        const shorter = logic.setColumnHeight(grid, 1, 2);

        expect(shorter.columns[1].cells).toEqual([cell("L"), cell("L", true)]);
        expect(logic.setColumnHeight(grid, 5, 1).columns[5].cells).toEqual([cell("C")]);
    });

    test("setColumnHeight keeps the other columns as they are", () => {
        const resized = logic.setColumnHeight(sample(), 1, 6);
        expect(resized.columns[0]).toEqual(sample().columns[0]);
        expect(resized.columns[2]).toEqual(sample().columns[2]);
    });

    test("resizing there and back keeps the bottom systems", () => {
        const result = logic.setColumnHeight(logic.setColumnHeight(sample(), 5, 8), 5, 3);
        expect(result.columns[5].cells).toEqual(sample().columns[5].cells);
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

describe("repairAllCells", () => {
    test("repairs every box on a copy and keeps types and heights", () => {
        const grid = sample();
        grid.columns[0].cells[1].destroyed = true;
        grid.columns[5].cells[2].destroyed = true;
        const result = logic.repairAllCells(grid);

        expect(logic.countDestroyedCells(result)).toBe(0);
        expect(result.columns.map(c => c.cells.map(x => x.type))).toEqual(sample().columns.map(c => c.cells.map(x => x.type)));
        expect(result.columns.map(c => c.height)).toEqual([3, 3, 3, 3, 3, 3]);
        expect(logic.countDestroyedCells(grid)).toBe(2);
    });

    test("also repairs the crippled systems", () => {
        const grid = sample();
        grid.columns[5].cells[2].destroyed = true;
        expect(logic.getCrippledSystems(logic.repairAllCells(grid))).toEqual([]);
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

    test("lists only the systems the steamjack has, so the sheet stays short", () => {
        const grid = gridOf(column(cell("H"), cell("B", true)), column(cell("blank")));

        expect(logic.getGridView(grid).systems).toEqual([
            {code: "H", crippled: false}, {code: "B", crippled: true}
        ]);
        expect(logic.getGridView(gridOf(column(cell()))).systems).toEqual([]);
    });

    test("shows the new letters on the boxes", () => {
        const view = logic.getGridView(gridOf(column(cell("A"), cell("S"), cell("Z"))));
        expect(view.columns[0].cells.map(c => c.letter)).toEqual(["A", "S", ""]);
    });

    test("builds an empty six column grid when there is no data", () => {
        expect(logic.getGridView(undefined).columns).toHaveLength(6);
    });
});
