// Damage grid of the steamjacks. Plain data in, plain data out: nothing here depends on Foundry.

/** Core system box types. Any other box is a plain (blank) box. */
export const GRID_CORE_SYSTEMS = ["L", "R", "H", "M", "C", "A"];

/** Box types that only some chassis, factions or upgrades have. */
export const GRID_SPECIAL_SYSTEMS = ["S", "G", "I", "B"];

/** Every system box type, core ones first. */
export const GRID_SYSTEMS = [...GRID_CORE_SYSTEMS, ...GRID_SPECIAL_SYSTEMS];
const BLANK_TYPE = "blank";
const DEFAULT_HEIGHT = 1;
const DEFAULT_CELL = {type: "blank", destroyed: false};
const REQUIRED_COLUMNS = 6;

function ensureColumnsArray(damageGrid) {
    if (!Array.isArray(damageGrid.columns)) {
        damageGrid.columns = [];
    }
}

/**
 * Ensures number of column is REQUIRED_COLUMNS
 *
 * @param {object} column - cells: { type: string, destroyed: boolean }[]
 */
function ensureColumnCount(columns) {
    if (columns.length < REQUIRED_COLUMNS) {
        const missing = REQUIRED_COLUMNS - columns.length;
        for (let i = 0; i < missing; i++) {
            columns.push({height: DEFAULT_HEIGHT, cells: [{...DEFAULT_CELL}]});
        }
    } else if (columns.length > REQUIRED_COLUMNS) {
        columns.length = REQUIRED_COLUMNS;
    }
}

/**
 * Ensures column height exists.
 * If missing or invalid, assumed DEFAULT_HEIGHT
 *
 * @param {object} column - cells: { type: string, destroyed: boolean }[]
 */
function ensureHeight(column) {
    if (typeof column.height !== 'number') {
        column.height = DEFAULT_HEIGHT;
    } else {
        column.height = Math.max(0, Math.floor(column.height));
    }
}

function ensureCellsArray(column) {
    if (!Array.isArray(column.cells)) {
        column.cells = [];
    }
}

function fillCells(column) {
    const {height, cells} = column;
    const missing = height - cells.length;
    for (let i = 0; i < missing; i++) {
        cells.push({...DEFAULT_CELL});
    }
}

/**
 * If height is less than the current cells, exceeding cells are removed
 * @param column cells: { type: string, destroyed: boolean }[]
 */
function truncateCells(column) {
    if (column.cells.length > column.height) {
        column.cells.length = column.height;
    }
}

/**
 * Applies normalization to received column:
 * - Ensures valid height
 * - Ensures cell array
 * - Fills or truncate cells according to height
 *
 * @param {object} column - cells: { type: string, destroyed: boolean }[]
 * @returns {object} the same column after transformation
 */
function normalizeColumn(column) {
    ensureHeight(column);
    ensureCellsArray(column);
    fillCells(column);
    truncateCells(column);
    return column;
}

/**
 * Normalizes the grid so that it follows these rules. Mutates the argument.
 * 1. Ensures grid size format
 * 2. For each column, updates height
 *
 * @param {object} damageGrid - {{ columns: { cells: { type: string, destroyed: boolean }[] }[] }}
 * @returns {object} the same damageGrid object
 */
export function normalizeDamageGrid(damageGrid) {
    ensureColumnsArray(damageGrid);
    ensureColumnCount(damageGrid.columns);
    damageGrid.columns.forEach(normalizeColumn);
    return damageGrid;
}

/**
 * Floors and clamps the incoming damage value to a non-negative integer.
 *
 * @param {number} damageValue - The raw damage amount.
 * @returns {number} A non-negative integer representing the damage to apply.
 */
function normalizeDamageValue(damageValue) {
    const val = Math.floor(damageValue);
    return val > 0 ? val : 0;
}

/**
 * Safely retrieves the `columns` array from the grid, defaulting to an empty array.
 *
 * @param {{ columns?: any[] }} damageGrid - The grid object.
 * @returns {any[]} The columns array (never null/undefined).
 */
function getColumns(damageGrid) {
    return Array.isArray(damageGrid.columns) ? damageGrid.columns : [];
}

/**
 * Determines a valid starting index for damage distribution.
 *
 * @param {number} totalCols - Total number of columns in the grid.
 * @param {number} [startColumn] - Optional user-specified start index.
 * @returns {number} An index in [0, totalCols-1].
 */
function determineStartIndex(totalCols, startColumn) {
    if (
        typeof startColumn === "number" &&
        Number.isInteger(startColumn) &&
        startColumn >= 0 &&
        startColumn < totalCols
    ) {
        return startColumn;
    }
    // Without a start column the choice is random. The tests pin it by mocking Math.random.
    return Math.floor(Math.random() * totalCols);
}

/**
 * Applies as much damage as possible to one column, marking cells destroyed in order.
 *
 * @param {{ cells: { destroyed: boolean }[] }} column - A single damage column.
 * @param {number} remaining - Damage points remaining to apply.
 * @returns {number} Updated remaining damage after this column.
 */
function applyDamageToColumn(column, remaining) {
    for (const cell of column.cells) {
        if (remaining <= 0) break;
        if (!cell.destroyed) {
            cell.destroyed = true;
            remaining--;
        }
    }
    return remaining;
}

/**
 * Distributes damage in a circular sweep over all columns,
 * stopping when either damage is exhausted or a full cycle completes.
 *
 * @param {Array<{ cells: { destroyed: boolean }[] }>} columns - The grid's columns.
 * @param {number} remaining - Initial damage points to distribute.
 * @param {number} startIdx - Index at which to begin distribution.
 */
function distributeDamageCircular(columns, remaining, startIdx) {
    let idx = startIdx;
    do {
        remaining = applyDamageToColumn(columns[idx], remaining);
        idx = (idx + 1) % columns.length;
    } while (idx !== startIdx && remaining > 0);
}

/**
 * Applies damage to the grid by marking cells as destroyed. Mutates the argument.
 *
 * @param {{ columns: Array<{ cells: { destroyed: boolean }[] }> }} damageGrid
 *   The damage grid to modify in-place.
 * @param {number} damageValue
 *   Total damage points to apply.
 * @param {number} [startColumn]
 *   Optional column index at which to begin applying damage. Uses random number if not given.
 * @returns {{ columns: Array }} The same damageGrid object.
 */
export function applyDamageToGridData(damageGrid, damageValue, startColumn) {
    const columns = getColumns(damageGrid);
    const remainingDamage = normalizeDamageValue(damageValue);
    if (columns.length === 0 || remainingDamage === 0) {
        return damageGrid;
    }
    const startIdx = determineStartIndex(columns.length, startColumn);
    distributeDamageCircular(columns, remainingDamage, startIdx);
    return damageGrid;
}

/**
 * Checks whether every cell in every column is destroyed. Does not change the argument.
 *
 * @param {{ columns?: Array<{ cells?: { destroyed: boolean }[] }> }} damageGrid
 *   The grid to inspect.
 * @returns {boolean} True if all existing cells are marked destroyed, false otherwise.
 */
export function isAllDestroyed(damageGrid) {
    return Array.isArray(damageGrid.columns) &&
        damageGrid.columns.every(column => {
            const cells = Array.isArray(column.cells) ? column.cells : [];
            return cells.every(cell => cell.destroyed === true);
        });
}

/**
 * Normalizes the grid (mutates the argument) and checks whether every box is destroyed.
 *
 * @param {{ columns?: { cells?: { destroyed: boolean }[] }[] }} damageGrid
 * @returns {boolean}
 */
export function updateIsGridDestroyed(damageGrid) {
    normalizeDamageGrid(damageGrid);
    return isAllDestroyed(damageGrid);
}

/**
 * Whether the grid has boxes of the type and all of them are destroyed. Does not change the argument.
 *
 * @param {{ columns: { cells: { type: string, destroyed: boolean }[] }[] }} damageGrid
 * @param {string} targetType
 * @returns {boolean}
 */
export function areAllCellsOfTypeDestroyed(damageGrid, targetType) {
    const lower = targetType.toLowerCase();

    //Builds a sub grid to reuse isAllDestroyed method
    let totalMatched = 0;
    const filteredGrid = {
        columns: damageGrid.columns.map(column => {
            const matched = column.cells.filter(cell => cell.type.toLowerCase() === lower);
            totalMatched += matched.length;
            return {cells: matched};
        })
    };

    if (totalMatched === 0) {
        return false;
    }

    return isAllDestroyed(filteredGrid);
}

// Damage grid editing and system status

const cloneGrid = grid => JSON.parse(JSON.stringify(grid));

function isBlankType(type) {
    return typeof type !== "string" || ["", BLANK_TYPE].includes(type.trim().toLowerCase());
}

function withCell(grid, columnIndex, rowIndex, change) {
    const copy = normalizeDamageGrid(cloneGrid(grid));
    const cell = copy.columns[columnIndex]?.cells[rowIndex];
    if (cell) change(cell);
    return copy;
}

/** Returns a copy of the grid with the box destroyed or repaired. The given grid is not changed. */
export function toggleCellDestroyed(grid, columnIndex, rowIndex) {
    return withCell(grid, columnIndex, rowIndex, cell => { cell.destroyed = !cell.destroyed; });
}

/** Returns a copy of the grid with every box repaired. The given grid is not changed. */
export function repairAllCells(grid) {
    const copy = normalizeDamageGrid(cloneGrid(grid));
    for (const column of copy.columns) {
        for (const cell of column.cells) cell.destroyed = false;
    }
    return copy;
}

/**
 * Returns a copy of the grid with the box set to the given type ("blank" or a code from GRID_SYSTEMS).
 * The given grid is not changed. An unknown type changes nothing.
 */
export function setCellTypeAt(grid, columnIndex, rowIndex, type) {
    const valid = type === BLANK_TYPE || GRID_SYSTEMS.includes(type);
    return withCell(grid, columnIndex, rowIndex, cell => { if (valid) cell.type = type; });
}

/**
 * Returns a copy of the grid with the column resized from the top: new blank boxes are added above and
 * removed boxes are taken from the top, so the bottom boxes (usually systems) are kept.
 * Damage also fills a column from the top.
 */
export function setColumnHeight(grid, columnIndex, height) {
    const copy = normalizeDamageGrid(cloneGrid(grid));
    const column = copy.columns[columnIndex];
    if (!column || !Number.isFinite(Number(height))) return copy;

    const newHeight = Math.max(0, Math.floor(Number(height)));
    if (newHeight > column.cells.length) {
        column.cells.unshift(...Array.from({length: newHeight - column.cells.length}, () => ({...DEFAULT_CELL})));
    } else {
        column.cells.splice(0, column.cells.length - newHeight);
    }
    column.height = newHeight;
    return copy;
}

/** @returns {number} How many boxes are destroyed. Does not change the argument. */
export function countDestroyedCells(grid) {
    return (grid?.columns ?? []).reduce((total, column) =>
        total + (column.cells ?? []).filter(cell => cell.destroyed === true).length, 0);
}

/**
 * Systems whose boxes are all destroyed. A system with no boxes in the grid is never crippled.
 * Does not change the argument.
 *
 * @param {object} grid
 * @returns {string[]} Codes from GRID_SYSTEMS.
 */
export function getCrippledSystems(grid) {
    if (!Array.isArray(grid?.columns)) return [];
    const normalized = normalizeDamageGrid(cloneGrid(grid));
    return GRID_SYSTEMS.filter(system => areAllCellsOfTypeDestroyed(normalized, system));
}

/**
 * Applies damage on a copy of the grid, starting at the given column and moving right when it fills up.
 *
 * @param {object} grid - The current grid. It is not changed.
 * @param {number} damage - Boxes to destroy.
 * @param {number} [startColumn] - Zero-based column. Random if omitted.
 * @returns {{grid: object, boxesDestroyed: number, overflow: number, crippled: string[], newlyCrippled: string[]}}
 */
export function dealDamageToGrid(grid, damage, startColumn) {
    const before = normalizeDamageGrid(cloneGrid(grid));
    const crippledBefore = getCrippledSystems(before);
    const after = applyDamageToGridData(cloneGrid(before), damage, startColumn);
    const boxesDestroyed = countDestroyedCells(after) - countDestroyedCells(before);
    const crippled = getCrippledSystems(after);

    return {
        grid: after,
        boxesDestroyed,
        overflow: Math.max(0, Math.floor(damage) - boxesDestroyed),
        crippled,
        newlyCrippled: crippled.filter(system => !crippledBefore.includes(system))
    };
}

/**
 * The box types to choose from when editing: blank first, then the core systems, then the special ones.
 *
 * @returns {{code: string, special: boolean}[]}
 */
export function getGridPalette() {
    return [
        {code: BLANK_TYPE, special: false},
        ...GRID_CORE_SYSTEMS.map(code => ({code, special: false})),
        ...GRID_SPECIAL_SYSTEMS.map(code => ({code, special: true}))
    ];
}

/**
 * Counts the boxes of a damage grid. Every box counts, whatever its system type.
 * Does not change the argument.
 * @returns {{active: number, total: number}} boxes not destroyed yet, and all boxes
 */
export function countGridBoxes(grid) {
    const {columns} = normalizeDamageGrid(cloneGrid(grid ?? {}));
    const boxes = columns.flatMap(column => column.cells);
    return {active: boxes.filter(cell => cell.destroyed !== true).length, total: boxes.length};
}

/**
 * Prepares the grid for the sheet template. `systems` lists only the systems this grid has boxes for.
 * Does not change the argument.
 *
 * @param {object} grid
 * @returns {{columns: {index: number, number: number, height: number, cells: {row: number, type: string, letter: string, destroyed: boolean}[]}[],
 *            systems: {code: string, crippled: boolean}[]}}
 */
export function getGridView(grid) {
    const normalized = normalizeDamageGrid(cloneGrid(grid ?? {}));
    const crippled = getCrippledSystems(normalized);
    return {
        columns: normalized.columns.map((column, index) => ({
            index,
            number: index + 1,
            height: column.height,
            cells: column.cells.map((cell, row) => ({
                row,
                type: cell.type,
                letter: GRID_SYSTEMS.includes(String(cell.type).trim().toUpperCase()) ? String(cell.type).trim().toUpperCase() : "",
                destroyed: cell.destroyed === true
            }))
        })),
        systems: GRID_SYSTEMS
            .filter(code => normalized.columns.some(column => column.cells.some(cell => String(cell.type).trim().toUpperCase() === code)))
            .map(code => ({code, crippled: crippled.includes(code)}))
    };
}
