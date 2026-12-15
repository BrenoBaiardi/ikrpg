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

describe("manifest", () => {
    test("requires Foundry v13, the first version with the native token ruler", () => {
        expect(manifest.compatibility.minimum).toBe("13");
    });

    test("each grid square is worth 1", () => {
        expect(manifest.grid).toEqual({distance: 1, units: ""});
    });

    test.each([...manifest.esmodules, ...manifest.styles, ...manifest.languages.map(l => l.path)])(
        "declared file exists: %s", file => {
            expect(fs.existsSync(path.join(root, file))).toBe(true);
        });

    test("relative imports in src/ point to existing files and have an extension", () => {
        for (const file of fs.readdirSync(path.join(root, "src"))) {
            const source = fs.readFileSync(path.join(root, "src", file), "utf8");
            for (const [, target] of source.matchAll(/from\s+["'](\.[^"']+)["']/g)) {
                // The browser does not add the extension the way Jest does.
                expect(target).toMatch(/\.js$/);
                expect(fs.existsSync(path.join(root, "src", target))).toBe(true);
            }
        }
    });
});

describe("loading src/ikrpg.js", () => {
    test("loads and registers the hooks", () => {
        load();
        expect(Object.keys(env.hooks).sort()).toEqual([
            "controlToken", "init", "preCreateActor", "refreshToken",
            "renderChatMessageHTML", "updateActor", "updateCombat", "updateToken"
        ]);
    });

    test("init registers the actor, initiative and sheets without errors", () => {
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

    test("init replaces the core sheets through DocumentSheetConfig and uses no deprecated globals", () => {
        load();
        env.callHook("init");

        const {unregisterSheet} = foundry.applications.apps.DocumentSheetConfig;
        expect(unregisterSheet).toHaveBeenCalledWith(Actor, "core", foundry.appv1.sheets.ActorSheet);
        expect(unregisterSheet).toHaveBeenCalledWith(Item, "core", foundry.appv1.sheets.ItemSheet);
        for (const name of ["Actors", "Items", "ActorSheet", "ItemSheet", "Dialog"]) {
            expect(global[name]).toBeUndefined();
        }
    });

    test("init registers the exhausted status with the v13+ field names", () => {
        load();
        env.callHook("init");
        expect(CONFIG.statusEffects).toEqual([{
            id: "exhausted",
            name: "IKRPG.Status.Exhausted",
            img: "systems/ikrpg/icons/exhausted.svg"
        }]);
    });
});
