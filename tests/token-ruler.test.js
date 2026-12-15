const {installFoundry} = require("./mocks/foundry");

let env;
beforeEach(() => {
    jest.resetModules();
    env = installFoundry();
});

const GREEN = 0x00FF00;
const ORANGE = 0xFFB733;
const RED = 0xFF2222;
const DEFAULT = 0x123456;

const waypoint = (cost, extra = {}) => ({measurement: {cost}, ...extra});

function rulerFor(type, MOVE) {
    const {IKRPGTokenRuler} = require("../src/token-ruler.js");
    const actor = env.createActor({type, system: {derivedAttributes: {MOVE}}});
    return new IKRPGTokenRuler({actor});
}

describe("token ruler", () => {
    test.each([
        [0, GREEN], [6, GREEN], [7, ORANGE], [12, ORANGE], [13, RED], [40, RED]
    ])("with MOVE 6, a cost of %i colors the path and the grid", (cost, color) => {
        const ruler = rulerFor("character", 6);

        expect(ruler._getSegmentStyle(waypoint(cost))).toEqual({width: 4, color, alpha: 1});
        expect(ruler._getGridHighlightStyle(waypoint(cost))).toEqual({color, alpha: 0.5});
    });

    test("MOVE 0 makes any movement red", () => {
        expect(rulerFor("character", 0)._getSegmentStyle(waypoint(1)).color).toBe(RED);
    });

    test("unreachable spaces stay hidden", () => {
        const style = rulerFor("character", 6)._getGridHighlightStyle(waypoint(3, {unreachable: true}));
        expect(style.alpha).toBe(0);
    });

    test.each(["npc", "steamjack"])("%s follows the same colors", type => {
        const ruler = rulerFor(type, 6);

        expect(ruler._getSegmentStyle(waypoint(6)).color).toBe(GREEN);
        expect(ruler._getSegmentStyle(waypoint(12)).color).toBe(ORANGE);
        expect(ruler._getGridHighlightStyle(waypoint(13)).color).toBe(RED);
    });

    test("an actor without MOVE keeps the default style", () => {
        const ruler = rulerFor("npc", undefined);

        expect(ruler._getSegmentStyle(waypoint(9)).color).toBe(DEFAULT);
        expect(ruler._getGridHighlightStyle(waypoint(9)).color).toBe(DEFAULT);
    });

    test("init registers the ruler class", () => {
        require("../src/ikrpg.js");
        env.callHook("init");
        expect(CONFIG.Token.rulerClass.name).toBe("IKRPGTokenRuler");
    });
});
