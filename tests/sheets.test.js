const fs = require("fs");
const path = require("path");
const {installFoundry, clickEvent} = require("./mocks/foundry");

let env;
beforeEach(() => {
    jest.resetModules();
    env = installFoundry();
    require("../src/ikrpg.js");
    env.callHook("init");
});

/** Opens a registered actor sheet for the actor and returns the click handlers it binds. */
function openSheet(actor) {
    const {sheetClass: Sheet} = env.sheets.actor.find(s => s.options.types.includes(actor.type));
    const sheet = new Sheet();
    sheet.actor = actor;
    const handlers = {};
    const html = {
        find: selector => ({
            click: fn => { handlers[selector] = fn; },
            change: fn => { handlers[selector] = fn; },
            toggleClass() {},
            text() {}
        })
    };
    sheet.activateListeners(html);
    handlers.sheet = sheet;
    return handlers;
}

const npcWith = hp => env.createActor({type: "npc", system: {hp}});

describe("HP buttons", () => {
    test("+ raises the HP while it is below the maximum", () => {
        const actor = npcWith({value: 3, max: 10});
        openSheet(actor)[".hp-plus"](clickEvent({}));
        expect(actor.update).toHaveBeenCalledWith({"system.hp.value": 4});
    });

    test("+ does nothing at the maximum", () => {
        const actor = npcWith({value: 10, max: 10});
        openSheet(actor)[".hp-plus"](clickEvent({}));
        expect(actor.update).not.toHaveBeenCalled();
    });

    test("+ does nothing while the maximum is 0, so the NPC maximum must be editable", () => {
        const actor = npcWith({value: 0, max: 0});
        openSheet(actor)[".hp-plus"](clickEvent({}));
        expect(actor.update).not.toHaveBeenCalled();
    });

    test("- lowers the HP down to 0", () => {
        const actor = npcWith({value: 1, max: 10});
        const handlers = openSheet(actor);

        handlers[".hp-minus"](clickEvent({}));
        expect(actor.update).toHaveBeenCalledWith({"system.hp.value": 0});

        actor.system.hp.value = 0;
        actor.update.mockClear();
        handlers[".hp-minus"](clickEvent({}));
        expect(actor.update).not.toHaveBeenCalled();
    });
});

describe("NPC sheet", () => {
    const html = fs.readFileSync(path.join(__dirname, "..", "templates", "sheets", "npc-sheet.html"), "utf8");

    test("the maximum HP is editable, because it is not computed for NPCs", () => {
        const input = html.match(/<input[^>]*name="system\.hp\.max"[^>]*>/)[0];
        expect(input).not.toMatch(/\bdisabled\b/);
    });

    test("NPC maximum HP is kept as typed when the actor data is prepared", () => {
        const {CONFIG: config} = global;
        const actor = Object.assign(new config.Actor.documentClass(), npcWith({value: 5, max: 12}));

        actor.prepareData();

        expect(actor.system.hp).toEqual({value: 5, max: 12});
    });
});

describe("steamjack damage grid", () => {
    const blank = () => ({type: "blank", destroyed: false});
    const gridData = () => ({columns: Array.from({length: 6}, () => ({height: 2, cells: [blank(), blank()]}))});
    const jack = () => env.createActor({type: "steamjack", system: {damageGrid: gridData()}});
    const lastGrid = actor => actor.update.mock.calls.at(-1)[0]["system.damageGrid"];
    const click = (handlers, selector, dataset) => handlers[selector]({preventDefault() {}, currentTarget: {dataset}});

    describe("full repair", () => {
        const damaged = () => {
            const actor = jack();
            actor.system.damageGrid.columns[0].cells[0].destroyed = true;
            actor.system.damageGrid.columns[3].cells[1].destroyed = true;
            return actor;
        };

        test("asks for confirmation and repairs every box when confirmed", async () => {
            const actor = damaged();
            env.confirmAnswer = true;

            await click(openSheet(actor), ".grid-repair", {});

            expect(env.confirmations).toHaveLength(1);
            expect(env.confirmations[0].content).toContain("IKRPG.Sheet.DamageGrid.Repair.Confirm");
            expect(env.confirmations[0].window.title).toBe("IKRPG.Sheet.DamageGrid.Repair.Title");
            expect(lastGrid(actor).columns.flatMap(c => c.cells).some(c => c.destroyed)).toBe(false);
        });

        test("changes nothing when the confirmation is refused", async () => {
            const actor = damaged();
            env.confirmAnswer = false;

            await click(openSheet(actor), ".grid-repair", {});

            expect(env.confirmations).toHaveLength(1);
            expect(actor.update).not.toHaveBeenCalled();
        });

        test("does not even ask when the sheet is read-only", async () => {
            const handlers = openSheet(damaged());
            handlers.sheet.isEditable = false;
            env.confirmAnswer = true;

            await click(handlers, ".grid-repair", {});

            expect(env.confirmations).toHaveLength(0);
        });

        test("the button sits next to the edit button in the template", () => {
            const html = fs.readFileSync(path.join(__dirname, "..", "templates", "sheets", "steamjack-sheet.html"), "utf8");
            expect(html).toMatch(/class="grid-actions">\s*<button[^>]*class="grid-repair">[\s\S]*?<button[^>]*class="grid-edit-toggle"/);
        });
    });

    test("clicking a box destroys it and clicking again repairs it", async () => {
        const actor = jack();
        const handlers = openSheet(actor);

        await click(handlers, ".grid-cell", {col: "2", row: "1"});
        expect(lastGrid(actor).columns[2].cells[1].destroyed).toBe(true);

        await click(handlers, ".grid-cell", {col: "2", row: "1"});
        expect(lastGrid(actor).columns[2].cells[1].destroyed).toBe(false);
    });

    test("the edit button switches modes and redraws the sheet", () => {
        const actor = jack();
        const handlers = openSheet(actor);
        handlers.sheet.render = jest.fn();

        handlers[".grid-edit-toggle"]({preventDefault() {}});

        expect(handlers.sheet._editGrid).toBe(true);
        expect(handlers.sheet.render).toHaveBeenCalled();
    });

    test("while editing, clicking a box paints it with the chosen type instead of destroying it", async () => {
        const actor = jack();
        const handlers = openSheet(actor);
        handlers.sheet.render = jest.fn();
        handlers[".grid-edit-toggle"]({preventDefault() {}});

        await click(handlers, ".grid-cell", {col: "0", row: "0"});
        expect(lastGrid(actor).columns[0].cells[0]).toEqual({type: "L", destroyed: false});

        handlers[".grid-brush"]({preventDefault() {}, currentTarget: {dataset: {type: "A"}}});
        await click(handlers, ".grid-cell", {col: "1", row: "1"});

        expect(handlers.sheet._gridBrush).toBe("A");
        expect(lastGrid(actor).columns[1].cells[1]).toEqual({type: "A", destroyed: false});
    });

    test("changing a column height resizes it from the top", async () => {
        const actor = jack();
        const handlers = openSheet(actor);

        await handlers[".grid-height"]({currentTarget: {dataset: {col: "1"}, value: "4"}});

        expect(lastGrid(actor).columns[1].cells).toHaveLength(4);
    });

    test("read-only sheets do not change the grid", async () => {
        const actor = jack();
        const handlers = openSheet(actor);
        Object.defineProperty(handlers.sheet, "isEditable", {value: false});

        await click(handlers, ".grid-cell", {col: "0", row: "0"});

        expect(actor.update).not.toHaveBeenCalled();
    });

    test("getData gives the template the grid view and the system names", () => {
        const actor = jack();
        const {sheet} = openSheet(actor);

        const data = sheet.getData();

        expect(data.gridView.columns).toHaveLength(6);
        expect(data.editGrid).toBe(false);
        expect(data.palette.map(p => p.code)).toEqual(["blank", "L", "R", "H", "M", "C", "A", "S", "G", "I", "B"]);
        expect(data.palette.find(p => p.selected).code).toBe("L");
        expect(data.paintingWith).toContain("IKRPG.Sheet.DamageGrid.Painting");
        expect(data.paintingWith).toContain("IKRPG.DamageGrid.System.L");
        expect(data.palette.find(p => p.code === "H").name).toBe("IKRPG.DamageGrid.System.H");
    });

    test("getData names the systems that are on the grid", () => {
        const actor = env.createActor({type: "steamjack", system: {damageGrid: {columns: [{height: 1, cells: [{type: "M", destroyed: false}]}]}}});
        const data = openSheet(actor).sheet.getData();

        expect(data.gridView.systems).toEqual([{code: "M", crippled: false, name: "IKRPG.DamageGrid.System.M"}]);
    });

    test("the instructions are only shown while editing", () => {
        const html = fs.readFileSync(path.join(__dirname, "..", "templates", "sheets", "steamjack-sheet.html"), "utf8");
        const block = html.match(/\{\{#if editGrid\}\}\s*<div class="grid-help">[\s\S]*?\{\{\/if\}\}/);

        expect(block).not.toBeNull();
        for (const key of ["Help.Paint", "Help.Height", "Help.Done"]) {
            expect(block[0]).toContain(`IKRPG.Sheet.DamageGrid.${key}`);
        }
        expect(block[0]).toContain("{{paintingWith}}");
    });

    test("the grid markup has no named inputs, so saving the sheet never overwrites the grid", () => {
        const html = fs.readFileSync(path.join(__dirname, "..", "templates", "sheets", "steamjack-sheet.html"), "utf8");
        const grid = html.slice(html.indexOf('class="damage-grid card"'), html.indexOf('<div class="tab card">'));

        expect(grid).toContain('class="grid-cell');
        expect(grid).not.toMatch(/\sname=/);
    });
});

describe("focus and fatigue buttons", () => {
    const resources = () => env.createActor({system: {focus: {enabled: true, value: 2}, fatigue: {enabled: true, value: 5}}});

    test.each([
        [".focus-plus", "system.focus.value", 3],
        [".focus-minus", "system.focus.value", 1],
        [".fatigue-plus", "system.fatigue.value", 6],
        [".fatigue-minus", "system.fatigue.value", 4]
    ])("%s sets %s to %i", (selector, path, expected) => {
        const actor = resources();
        openSheet(actor)[selector](clickEvent({}));
        expect(actor.update).toHaveBeenCalledTimes(1);
        expect(actor.update).toHaveBeenCalledWith({[path]: expected});
    });
});

describe("steamjack sheet data", () => {
    test("flags only steamjack actors", () => {
        const jack = openSheet(env.createActor({type: "steamjack"})).sheet;
        expect(jack.getData().isSteamjack).toBe(true);

        jack.actor = env.createActor({type: "npc"});
        expect(jack.getData().isSteamjack).toBe(false);
    });
});

describe("character sheet rolls", () => {
    const character = () => env.createActor({system: {
        occupationalSkills: [{name: "Lore", attr: "INT", level: 2}, {name: "Sneak", attr: "AGL"}],
        militarySkills: [{name: "Sword", attr: "PRW", level: 3}, {name: "Dodge", attr: "PRW"}]
    }});
    beforeEach(() => { env.rollTotals = [7, 7, 7]; });
    const rollEvent = dataset => ({preventDefault: jest.fn(), target: {tagName: "DIV"}, currentTarget: {dataset}});

    test("attribute roll uses the attribute value and names it in the flavor", async () => {
        const handlers = openSheet(character());
        await handlers[".roll-attr"](rollEvent({attr: "PHY"}));
        await env.flush();

        expect(env.rolls.map(r => r.formula)).toEqual(["2d6+6+0"]);
        expect(env.messages[0].flavor).toContain("IKRPG.Chat.Fatigue.AttrRoll");
        expect(env.messages[0].flavor).toContain("PHY");
    });

    test("attribute roll looks in secondary and derived attributes and defaults to 0", async () => {
        const handlers = openSheet(character());
        await handlers[".roll-attr"](rollEvent({attr: "SPD"}));
        await handlers[".roll-attr"](rollEvent({attr: "DEF"}));
        await handlers[".roll-attr"](rollEvent({attr: "NOPE"}));

        expect(env.rolls.map(r => r.formula)).toEqual(["2d6+6+0", "2d6+13+0", "2d6+0+0"]);
    });

    test("clicking an input inside the attribute cell does not roll", async () => {
        const handlers = openSheet(character());
        await handlers[".roll-attr"]({preventDefault() {}, target: {tagName: "INPUT"}, currentTarget: {dataset: {attr: "PHY"}}});
        expect(env.rolls).toHaveLength(0);
    });

    test.each([
        [".roll-skill", 0, "2d6+3 + 2+0", "IKRPG.Table.Header.Skill: IKRPG.Sheet.Skills.Lore"],
        [".roll-skill", 1, "2d6+4 + 0+0", "IKRPG.Table.Header.Skill: IKRPG.Sheet.Skills.Sneak"],
        [".roll-military-skill", 0, "2d6+4 + 3+0", "IKRPG.Table.Header.MilSkill: IKRPG.Sheet.Skills.Sword"],
        [".roll-military-skill", 1, "2d6+4 + 0+0", "IKRPG.Table.Header.MilSkill: IKRPG.Sheet.Skills.Dodge"]
    ])("%s %i rolls attribute plus skill level", async (selector, idx, formula, flavor) => {
        const handlers = openSheet(character());
        await handlers[selector](rollEvent({idx: String(idx)}));
        await env.flush();

        expect(env.rolls.map(r => r.formula)).toEqual([formula]);
        expect(env.messages[0].flavor).toBe(flavor);
    });
});

describe("show all skills toggle", () => {
    beforeEach(() => { global.$ = () => ({text() {}}); });

    test("stores the opposite of the current flag every time", async () => {
        const actor = env.createActor();
        const handlers = openSheet(actor);
        const event = {currentTarget: {}};

        await handlers[".toggle-zero-skills"](event);
        expect(actor.getFlag("ikrpg", "showAllSkills")).toBe(true);

        await handlers[".toggle-zero-skills"](event);
        expect(actor.getFlag("ikrpg", "showAllSkills")).toBe(false);
        expect(actor.setFlag).toHaveBeenCalledTimes(2);
    });
});

describe("NPC sheet and item templates", () => {
    const read = file => fs.readFileSync(path.join(__dirname, "..", "templates", "sheets", file), "utf8");
    const template = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "template.json"), "utf8"));

    test("the NPC sheet lists weapons, spells and armor with buttons to add each kind", () => {
        const html = read("npc-sheet.html");
        for (const list of ["weapons", "spells", "armors"]) expect(html).toContain(`{{#each ${list} as |item|}}`);
        for (const type of ["meleeWeapon", "rangedWeapon", "spell", "armor"]) {
            expect(html).toContain(`class="item-create" data-type="${type}"`);
        }
        for (const button of ["item-roll", "spell-roll", "item-info", "item-edit", "item-delete"]) {
            expect(html).toContain(button);
        }
    });

    test("the NPC weapon row shows MAT for melee and RAT for ranged weapons", () => {
        expect(read("npc-sheet.html")).toMatch(/eq item\.type "meleeWeapon"\)\}\}\{\{t "IKRPG\.Sheet\.Labels\.MAT"\}\}\{\{else\}\}\{\{t "IKRPG\.Sheet\.Labels\.RAT"/);
    });

    test("both weapon types store a fixed attack value, edited only when the sheet allows it", () => {
        expect(template.Item.templates.meleeWeapon.system.attackValue).toBe(0);
        expect(template.Item.templates.rangedWeapon.system.attackValue).toBe(0);

        const field = /\{\{#if showAttackValue\}\}[\s\S]*?name="system\.attackValue"[\s\S]*?\{\{\/if\}\}/g;
        expect(read("item-sheet.html").match(field)).toHaveLength(2);
    });
});

describe("NPC derived rows", () => {
    test("each row shows the computed value, the typed one and whether it replaces the calculation", () => {
        const data = env.createActor({type: "npc"});
        data.system.derivedOverrides = {MOVE: null, INIT: "", DEF: 17, ARM: 0, WILL: null};
        const actor = Object.assign(new CONFIG.Actor.documentClass(), data);
        actor.prepareData();
        const {sheetClass: Sheet} = env.sheets.actor.find(s => s.options.types.includes("npc"));
        const sheet = new Sheet();
        sheet.actor = actor;

        const rows = Object.fromEntries(sheet.getData().derivedRows.map(row => [row.key, row]));

        expect(rows.DEF).toEqual({key: "DEF", computed: 13, override: 17, overridden: true});
        expect(rows.ARM).toEqual({key: "ARM", computed: 6, override: 0, overridden: true});
        expect(rows.INIT).toEqual({key: "INIT", computed: 13, override: "", overridden: false});
        expect(Object.keys(rows)).toEqual(["MOVE", "INIT", "DEF", "ARM", "WILL"]);
    });
});

describe("notes and manual fields in the templates", () => {
    const read = file => fs.readFileSync(path.join(__dirname, "..", "templates", "sheets", file), "utf8");
    const template = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "template.json"), "utf8"));

    test("the data model has the new fields", () => {
        expect(template.Actor.npc.derivedOverrides).toEqual({MOVE: null, INIT: null, DEF: null, ARM: null, WILL: null});
        expect(template.Actor.character.notes).toBe("");
        expect(template.Actor.steamjack.notes).toBe("");
    });

    test("the NPC derived values are typed into the override fields, which show the computed value as a hint", () => {
        const html = read("npc-sheet.html");
        expect(html).toContain('name="system.derivedOverrides.{{key}}"');
        expect(html).toContain('placeholder="{{computed}}"');
        expect(html).not.toContain('name="system.derivedAttributes');
    });

    test("the character header has the name on top, then the details next to the portrait", () => {
        const html = read("actor-sheet.html");
        const at = text => html.indexOf(text);
        const details = html.slice(at('class="details-grid"'), at('class="caster-groups"'));
        for (const field of ["player", "archetype", "race", "careers", "height", "weight", "sex", "faith"]) {
            expect(details).toContain(`name="system.${field}"`);
        }
        expect(at('class="character-name"')).toBeLessThan(at('id="img-profile"'));
        expect(at('id="img-profile"')).toBeLessThan(at('class="details-grid"'));
        // Three columns below the name: portrait with HP, details, and the switches on the far right
        expect(at('class="details-grid"')).toBeLessThan(at('class="caster-groups"'));
        expect(html).not.toContain("header-side");
        expect(html).not.toContain("sheet-info-tabs");
        expect(html).not.toContain("info-tabs-body");
    });

    test("the notes are a tab after the spells tab, and the header has no tab group", () => {
        const html = read("actor-sheet.html");
        const nav = html.slice(html.indexOf('class="sheet-item-tabs'), html.indexOf("</nav>", html.indexOf('class="sheet-item-tabs')));
        const order = [...nav.matchAll(/data-tab="(\w+)"/g)].map(match => match[1]);
        expect(order).toEqual(["weapons", "equipment", "spells", "notes"]);

        const content = html.slice(html.indexOf('class="sheet-items'));
        const notes = content.slice(content.indexOf('data-group="inventory" data-tab="notes"'));
        expect(notes).toContain('name="system.notes"');
        expect(content.indexOf('data-tab="spells"')).toBeLessThan(content.indexOf('data-group="inventory" data-tab="notes"'));
        expect(html.match(/name="system\.notes"/g)).toHaveLength(1);

        const {sheetClass} = env.sheets.actor.find(sheet => sheet.options.types.includes("character"));
        const groups = sheetClass.defaultOptions.tabs.map(tab => tab.navSelector);
        expect(groups).toEqual([".sheet-primary-tabs", ".sheet-item-tabs"]);
    });

    test("the steamjack attributes card takes 60% of the row, the notes card 40%, and they resize together", () => {
        const css = fs.readFileSync(path.join(__dirname, "..", "styles", "ikrpg.css"), "utf8");
        const rule = selector => css.match(new RegExp(`${selector.replace(/[.>]/g, "\\$&")}\\s*\\{([^}]*)\\}`))[1];

        const shares = {".steamjack-sheet .steamjack-bottom > .tabbed-area": 3, ".steamjack-sheet .steamjack-notes": 2};
        for (const [selector, share] of Object.entries(shares)) {
            expect(rule(selector)).toMatch(new RegExp(`flex:\\s*${share} 1 0;`));
            expect(rule(selector)).toMatch(/min-width:\s*0;/);
        }
    });

    test("the steamjack name is on top of the header and the integrity sits right below the portrait", () => {
        const html = read("steamjack-sheet.html");
        const at = text => html.indexOf(text);
        expect(at('class="character-name"')).toBeGreaterThan(-1);
        expect(at('class="character-name"')).toBeLessThan(at('id="img-profile"'));
        expect(at('class="character-name"')).toBeLessThan(at('class="info-block"'));

        const column = html.slice(at('class="portrait-column"'), at('class="chassis-radial"'));
        expect(column).toContain('id="img-profile"');
        expect(column.indexOf("img-profile")).toBeLessThan(column.indexOf("integrity"));
        expect(html.slice(at('class="info-block"'), at('class="damage-grid card"'))).not.toContain("character-name");
        expect(html.match(/name="name"/g)).toHaveLength(1);
    });

    test("the steamjack header shows the integrity as text, not as a field", () => {
        const html = read("steamjack-sheet.html");
        const block = html.slice(html.indexOf('integrity"'), html.indexOf('class="chassis-radial"'));
        expect(block).toContain("IKRPG.Sheet.Labels.Integrity");
        expect(block).toMatch(/\{\{system\.hp\.value\}\} \/ \{\{system\.hp\.max\}\}/);
        expect(block).not.toMatch(/<input/);
        expect(html).not.toMatch(/name="system\.hp/);
        expect(html).toMatch(/class="info-attribute integrity" data-tooltip="\{\{t "IKRPG\.Sheet\.Hint\.Integrity"\}\}"/);
    });

    test("the character sheet can be resized horizontally without overflowing", () => {
        const css = fs.readFileSync(path.join(__dirname, "..", "styles", "ikrpg.css"), "utf8");
        const rule = selector => css.match(new RegExp(`${selector.replace(/[.>]/g, "\\$&")}\\s*\\{([^}]*)\\}`))[1];

        // The window itself is not locked: no resize: none and no maximum width
        const windowRule = rule(".window-app.ikrpg.sheet.actor");
        expect(windowRule).not.toMatch(/resize:\s*none/);
        expect(windowRule).not.toMatch(/max-width/);
        expect(windowRule).not.toMatch(/min-width:[^;]*!important/);
        expect(css).not.toMatch(/max-width:\s*\d+px\s*!important/);

        // The form follows the window width instead of being locked to a fixed size
        expect(rule(".sheet-ikrpg")).toMatch(/width:\s*100%;/);
        expect(rule(".sheet-ikrpg")).not.toMatch(/\d+px\s*!important/);
        expect(rule(".sheet-ikrpg .attribute-section")).toMatch(/max-width:\s*none;/);
        expect(rule(".sheet-ikrpg .skills-wrapper")).toMatch(/flex-wrap:\s*wrap;/);
        expect(rule(".sheet-ikrpg .skills-wrapper > .skills-table")).toMatch(/flex:\s*1 1 22rem;/);

        // The window is resizable and its minimum size is smaller than the default
        const {sheetClass} = env.sheets.actor.find(s => s.options.types.includes("character"));
        const options = sheetClass.defaultOptions;
        expect(options.resizable).toBe(true);
        expect(options.minWidth).toBeLessThan(options.width);
        expect(options.minHeight).toBeLessThan(options.height);
        expect(options.minWidth).toBeGreaterThanOrEqual(600);
    });

    test("feat points and gold sit side by side in smaller boxes", () => {
        const css = fs.readFileSync(path.join(__dirname, "..", "styles", "ikrpg.css"), "utf8");
        const rule = selector => css.match(new RegExp(`${selector.replace(/[.>]/g, "\\$&")}\\s*\\{([^}]*)\\}`))[1];
        expect(rule(".additional-fields")).toMatch(/flex-direction:\s*row;/);
        expect(rule(".additional-fields")).toMatch(/flex-wrap:\s*wrap;/);
        expect(rule("input.big-input")).toMatch(/font-size:\s*1\.2rem;/);
        expect(rule("input.big-input")).toMatch(/width:\s*5ch;/);

        const html = read("actor-sheet.html");
        const fields = html.slice(html.indexOf('class="additional-fields"'));
        expect(fields.indexOf('name="system.featPoints"')).toBeLessThan(fields.indexOf('name="system.gold"'));
        expect(html.match(/class="additional-fields"/g)).toHaveLength(1);
    });

    test("the character vitals are tiles with a title, a value with -/+ buttons and the maximum", () => {
        const html = read("actor-sheet.html");
        const header = html.slice(html.indexOf('class="portrait-column"'), html.indexOf("</header>"));

        for (const [name, button] of [["hp", "hp"], ["fatigue", "fatigue"], ["focus", "focus"]]) {
            expect(header).toContain(`name="system.${name}.value"`);
            expect(header).toContain(`class="${button}-minus control-button"`);
            expect(header).toContain(`class="${button}-plus control-button"`);
            expect(header).toMatch(new RegExp(`IKRPG\\.Sheet\\.Labels\\.Max"\\}\\}: <strong>\\{\\{system\\.${name}\\.max\\}\\}`));
        }
        // The maximums are shown as text, not as disabled fields
        expect(header).not.toMatch(/disabled/);
        expect(header.match(/class="vital /g)).toHaveLength(3);

        // HP is right below the portrait; fatigue and focus sit on the far right, each under its own switch
        const column = header.slice(0, header.indexOf('class="details-grid"'));
        expect(column).toContain('id="img-profile"');
        expect(column.indexOf("img-profile")).toBeLessThan(column.indexOf('name="system.hp.value"'));
        expect(column).not.toContain("fatigue");
        expect(header.slice(header.indexOf('class="details-grid"'))).not.toContain('name="system.hp.value"');
        // Fatigue and focus only show when enabled
        expect(header).toMatch(/\{\{#if system\.fatigue\.enabled\}\}[\s\S]*fatigue-minus[\s\S]*\{\{\/if\}\}/);
        expect(header).toMatch(/\{\{#if system\.focus\.enabled\}\}[\s\S]*focus-minus[\s\S]*\{\{\/if\}\}/);
    });

    test("the name sits above the portrait and the details only, and the switches take the last third", () => {
        const css = fs.readFileSync(path.join(__dirname, "..", "styles", "ikrpg.css"), "utf8");
        const rule = selector => css.match(new RegExp(`${selector.replace(/[.>]/g, "\\$&")}\\s*\\{([^}]*)\\}`))[1];
        expect(rule(".sheet-ikrpg .sheet-header")).toMatch(/flex-direction:\s*row;/);
        expect(rule(".sheet-ikrpg .sheet-header")).toMatch(/flex-wrap:\s*wrap;/);
        expect(rule(".sheet-ikrpg .header-main")).toMatch(/flex:\s*2 1 28rem;/);
        expect(rule(".sheet-ikrpg .caster-groups")).toMatch(/flex:\s*1 1 11rem;/);
        // The switches are centered vertically in the height of the header
        expect(rule(".sheet-ikrpg .caster-groups")).toMatch(/align-self:\s*stretch;/);
        expect(rule(".sheet-ikrpg .caster-groups")).toMatch(/justify-content:\s*center;/);
        expect(rule(".sheet-ikrpg #img-profile")).toMatch(/width:\s*200px;/);
        expect(rule(".sheet-ikrpg #img-profile")).toMatch(/height:\s*200px;/);

        // The name is inside the left part, with the portrait and details; the switches are outside it
        const html = read("actor-sheet.html");
        const main = html.slice(html.indexOf('class="header-main"'), html.indexOf('class="caster-groups"'));
        expect(main).toContain('class="character-name"');
        expect(main).toContain('id="img-profile"');
        expect(main).toContain('class="details-grid"');
        expect(main).not.toContain("caster-toggle");
        expect(rule(".sheet-ikrpg .caster-groups")).toMatch(/flex-direction:\s*column;/);
        expect(rule(".sheet-ikrpg .details-grid")).toMatch(/flex:\s*1 1 0;/);
    });

    test("each switch has its own group, and its tile appears under it only when on", () => {
        const html = read("actor-sheet.html");
        const groups = html.slice(html.indexOf('class="caster-groups"'), html.indexOf("</header>"));
        const [weaver, focuser] = groups.split('class="caster-group"').slice(1);

        expect(weaver).toContain('name="system.fatigue.enabled"');
        expect(weaver).toContain("IKRPG.Sheet.Labels.Weaver");
        expect(weaver.indexOf("fatigue.enabled")).toBeLessThan(weaver.indexOf("{{#if system.fatigue.enabled}}"));
        expect(weaver).toContain('name="system.fatigue.value"');
        expect(weaver).not.toContain("focus");

        expect(focuser).toContain('name="system.focus.enabled"');
        expect(focuser).toContain("IKRPG.Sheet.Labels.Focuser");
        expect(focuser.indexOf("focus.enabled")).toBeLessThan(focuser.indexOf("{{#if system.focus.enabled}}"));
        expect(focuser).toContain('name="system.focus.value"');
        expect(focuser).not.toContain("fatigue");
    });

    test("the vitals set their own dark text color so they stay readable on any theme", () => {
        const css = fs.readFileSync(path.join(__dirname, "..", "styles", "ikrpg.css"), "utf8");
        const rule = selector => css.match(new RegExp(`${selector.replace(/[.>]/g, "\\$&")}\\s*\\{([^}]*)\\}`))[1];
        for (const selector of [".sheet-ikrpg .vital", ".sheet-ikrpg .caster-toggle", ".sheet-ikrpg .vital-value"]) {
            expect(rule(selector)).toMatch(/(^|[;\s])color:\s*#[0-9a-f]{3,6};/i);
        }
        expect(rule(".sheet-ikrpg .vital-value")).toMatch(/background:\s*#fff;/);
    });

    test("the steamjack equipment card lists only melee and ranged weapons, with no armor", () => {
        const html = read("steamjack-sheet.html");
        expect(html).not.toMatch(/armor/i);
        expect(html).not.toContain("IKRPG.Table.Header.ARM");
        expect(html).toContain('data-type="meleeWeapon"');
        expect(html).toContain('data-type="rangedWeapon"');
        expect(html.match(/<table class="item-table">/g)).toHaveLength(2);
    });

    test("the steamjack attributes and notes cards share one row", () => {
        const html = read("steamjack-sheet.html");
        const row = html.slice(html.indexOf('class="steamjack-bottom"'), html.indexOf("</form>"));
        expect(row.indexOf('class="sheet-body tabbed-area card"')).toBeGreaterThan(-1);
        expect(row.indexOf('class="sheet-body tabbed-area card"')).toBeLessThan(row.indexOf('class="card steamjack-notes"'));
        expect(row).toMatch(/steamjack-notes[\s\S]*<\/section>\s*<\/div>\s*<\/div>\s*$/);
    });

    test("the steamjack sheet ends with a notes card", () => {
        const html = read("steamjack-sheet.html");
        expect(html).toMatch(/steamjack-notes[\s\S]*name="system\.notes"[\s\S]*<\/form>/);
    });
});
