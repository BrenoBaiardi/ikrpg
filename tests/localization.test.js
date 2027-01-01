const fs = require("fs");
const {GRID_SYSTEMS} = require("../src/damage-grid.js");
const path = require("path");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const en = JSON.parse(read("lang/en.json"));
const ptBR = JSON.parse(read("lang/pt-BR.json"));
const template = JSON.parse(read("template.json"));

const sources = [
    ...fs.readdirSync(path.join(root, "src"), {recursive: true}).filter(f => f.endsWith(".js")).map(f => `src/${f}`),
    ...fs.readdirSync(path.join(root, "templates/sheets")).map(f => `templates/sheets/${f}`)
];
const usedKeys = new Set(sources.flatMap(f => [...read(f).matchAll(/["'](IKRPG\.[\w.]*\w)["']/g)].map(m => m[1])));
const gridKeys = [...GRID_SYSTEMS.map(code => `IKRPG.DamageGrid.System.${code}`), "IKRPG.Sheet.DamageGrid.Blank"];
const typeKeys = ["Actor", "Item"].flatMap(doc => template[doc].types.map(type => `TYPES.${doc}.${type}`));

describe("localization", () => {
    test("en and pt-BR have the same keys", () => {
        expect(Object.keys(ptBR).sort()).toEqual(Object.keys(en).sort());
    });

    test("notifications and chat texts are not written as fixed English strings", () => {
        const fixed = sources
            .filter(file => file.endsWith(".js"))
            .flatMap(file => read(file).split("\n").map((line, i) => ({file, line, number: i + 1})))
            .filter(({line}) => /ui\.notifications\.\w+\(\s*["'`]/.test(line))
            .map(({file, number}) => `${file}:${number}`);
        expect(fixed).toEqual([]);
    });

    test("chat titles use the small title class instead of bare headings", () => {
        const bare = sources
            .filter(file => file.endsWith(".js"))
            .flatMap(file => read(file).split("\n").map((line, i) => ({file, line, number: i + 1})))
            .filter(({line}) => /<h[1-6]>/.test(line))
            .map(({file, number}) => `${file}:${number}`);
        expect(bare).toEqual([]);

        const css = read("styles/ikrpg.css");
        expect(css).toMatch(/\.ikrpg-chat-title\s*\{[^}]*font-size:\s*1\.05em/);
    });

    // Foundry expands dotted keys into nested objects, so a key that is also the start of another
    // one cannot be expanded; the whole file then fails to load and every text shows its key.
    test.each([["en", en], ["pt-BR", ptBR]])("%s has no key that is the start of another key", (_, lang) => {
        const keys = Object.keys(lang);
        expect(keys.filter(key => keys.some(other => other.startsWith(`${key}.`)))).toEqual([]);
    });

    test.each([["en", en], ["pt-BR", ptBR]])("%s translates every key used in the code and every type", (_, lang) => {
        expect([...usedKeys, ...typeKeys, ...gridKeys].filter(key => !(key in lang))).toEqual([]);
    });
});

describe("skills", () => {
    const skills = ["occupationalSkills", "militarySkills"].flatMap(group => template.Actor.character[group].map(skill => skill.name));
    const en = JSON.parse(read("lang/en.json"));
    const pt = JSON.parse(read("lang/pt-BR.json"));

    test("skills are stored by ids without spaces", () => {
        expect(skills.filter(name => !/^[A-Za-z]+$/.test(name))).toEqual([]);
    });

    test.each([["en", en], ["pt-BR", pt]])("every skill has a name in %s", (_, lang) => {
        expect(skills.filter(name => !lang[`IKRPG.Sheet.Skills.${name}`])).toEqual([]);
    });

    test("the weapon skill options use the same ids as the actor", () => {
        const militarySkills = template.Actor.character.militarySkills.map(skill => skill.name);
        const html = read("templates/sheets/item-sheet.html");
        const options = [...html.matchAll(/<option value="([A-Za-z ]+)" \{\{#if \(eq system\.skill/g)].map(match => match[1]);
        expect(options.length).toBeGreaterThan(0);
        expect(options.filter(option => !militarySkills.includes(option))).toEqual([]);
    });
});
