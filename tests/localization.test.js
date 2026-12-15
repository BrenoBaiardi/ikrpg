const fs = require("fs");
const {GRID_SYSTEMS} = require("../src/logic.js");
const path = require("path");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const en = JSON.parse(read("lang/en.json"));
const ptBR = JSON.parse(read("lang/pt-BR.json"));
const template = JSON.parse(read("template.json"));

const sources = [
    ...fs.readdirSync(path.join(root, "src")).map(f => `src/${f}`),
    ...fs.readdirSync(path.join(root, "templates/sheets")).map(f => `templates/sheets/${f}`)
];
const usedKeys = new Set(sources.flatMap(f => [...read(f).matchAll(/["'](IKRPG\.[\w.]*\w)["']/g)].map(m => m[1])));
const gridKeys = [...GRID_SYSTEMS.map(code => `IKRPG.DamageGrid.System.${code}`), "IKRPG.Sheet.DamageGrid.Blank"];
const typeKeys = ["Actor", "Item"].flatMap(doc => template[doc].types.map(type => `TYPES.${doc}.${type}`));

describe("localization", () => {
    test("en and pt-BR have the same keys", () => {
        expect(Object.keys(ptBR).sort()).toEqual(Object.keys(en).sort());
    });

    test.each([["en", en], ["pt-BR", ptBR]])("%s translates every key used in the code and every type", (_, lang) => {
        expect([...usedKeys, ...typeKeys, ...gridKeys].filter(key => !(key in lang))).toEqual([]);
    });
});
