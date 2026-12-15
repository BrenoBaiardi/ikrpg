const fs = require("fs");
const path = require("path");
const {installFoundry} = require("./mocks/foundry");

const root = path.join(__dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "system.json"), "utf8"));

let env;
beforeEach(() => {
    jest.resetModules();
    env = installFoundry();
});

const load = () => require("../src/ikrpg.js");

describe("manifesto", () => {
    test("cada quadrado do grid vale 1", () => {
        expect(manifest.grid).toEqual({distance: 1, units: ""});
    });

    test.each([...manifest.esmodules, ...manifest.scripts, ...manifest.styles, ...manifest.languages.map(l => l.path)])(
        "arquivo declarado existe: %s", file => {
            expect(fs.existsSync(path.join(root, file))).toBe(true);
        });

    test("imports relativos de src/ apontam para arquivos existentes e têm extensão", () => {
        for (const file of fs.readdirSync(path.join(root, "src"))) {
            const source = fs.readFileSync(path.join(root, "src", file), "utf8");
            for (const [, target] of source.matchAll(/from\s+["'](\.[^"']+)["']/g)) {
                // O navegador não completa a extensão como o Jest faz.
                expect(target).toMatch(/\.js$/);
                expect(fs.existsSync(path.join(root, "src", target))).toBe(true);
            }
        }
    });
});

describe("carga de src/ikrpg.js", () => {
    test("carrega e registra os hooks", () => {
        load();
        expect(Object.keys(env.hooks).sort()).toEqual([
            "controlToken", "init", "preCreateActor", "ready", "refreshToken",
            "renderChatMessage", "updateActor", "updateCombat", "updateToken"
        ]);
    });

    test("init registra o ator, a iniciativa e as fichas sem erros", () => {
        load();
        expect(() => env.callHook("init")).not.toThrow();

        expect(CONFIG.Actor.documentClass.name).toBe("IKRPGActor");
        expect(CONFIG.Combat.initiative).toEqual({formula: "2d6 + @init", decimals: 0});
        expect(env.sheets.actor.map(s => [s.sheetClass.name, s.options.types[0]])).toEqual([
            ["IKRPGActorSheet", "character"],
            ["IKRPGSteamjackSheet", "steamjack"],
            ["IKRPGBasicNPCSheet", "npc"]
        ]);
        expect(env.sheets.item.map(s => s.sheetClass.name)).toEqual(["IKRPGItemSheet"]);
    });

    test("ready roda sem erros", () => {
        load();
        expect(() => env.callHook("ready")).not.toThrow();
    });
});
