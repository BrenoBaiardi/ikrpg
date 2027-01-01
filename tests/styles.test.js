const fs = require("fs");
const path = require("path");

const css = fs.readFileSync(path.join(__dirname, "..", "styles", "ikrpg.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const selectors = [...css.matchAll(/(?:^|})\s*([^{}@]+)\{/g)].flatMap(match => match[1].split(",").map(item => item.trim()));

// The stylesheet is loaded in every world that uses the system, so a rule on a name that Foundry's own windows
// also use (the Module Management tags, for example) restyles them. These names are used by Foundry itself, or are
// generic enough to collide with it and with modules.
const FOUNDRY_NAMES = /(^|[\s>+~])(h[1-6]|\.tag|\.tabs|\.attribute|\.action-buttons|\.form-group|\.package|\.card|\.inline-group|\.sheet-body|\.sheet-items)(?![\w-])/;
const isScoped = selector => /\.ikrpg\b|\.steamjack-sheet/.test(selector);

describe("stylesheet", () => {
    test("rules on names that Foundry's own windows use are scoped to the system", () => {
        expect(selectors.length).toBeGreaterThan(50);
        const leaking = selectors.filter(selector => FOUNDRY_NAMES.test(selector) && !isScoped(selector));
        expect(leaking).toEqual([]);
    });
});
