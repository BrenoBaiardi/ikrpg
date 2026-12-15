const {installFoundry} = require("./mocks/foundry");
const {installFakeJQuery} = require("./mocks/jquery");

let env;
let huds;
beforeEach(() => {
    jest.resetModules();
    env = installFoundry();
    huds = installFakeJQuery();
    require("../src/ikrpg.js");
    env.callHook("init");
});

const control = (token, controlled = true) => env.callHook("controlToken", token, controlled);
const sections = () => huds[0].children;
const labels = () => sections().map(s => s._part.header.text);

describe("token HUD", () => {
    const withItems = types => {
        const actor = env.createActor({system: {focus: {enabled: true, value: 4}}});
        types.forEach((type, i) => env.createItem(actor, {id: `i${i}`, name: `${type} ${i}`, type, system: {cost: 1, offensive: true}}));
        return {actor, token: {actor}};
    };

    test("shows one section per category that has items, in a fixed order", () => {
        control(withItems(["spell", "meleeWeapon", "equipment", "rangedWeapon", "meleeWeapon"]).token);
        expect(labels()).toEqual(["IKRPG.Hud.Melee", "IKRPG.Hud.Ranged", "IKRPG.Hud.Spell", "IKRPG.Hud.Equipment"]);
        expect(sections()[0]._part.items.children.map(b => b.text)).toEqual(["meleeWeapon 1", "meleeWeapon 4"]);
    });

    test("armor has no section and an actor without items gets an empty HUD", () => {
        control(withItems(["armor"]).token);
        expect(huds).toHaveLength(1);
        expect(sections()).toHaveLength(0);
    });

    test("losing control removes the HUD and builds nothing", () => {
        control(withItems(["spell"]).token);
        expect(huds).toHaveLength(1);

        control({actor: env.createActor()}, false);
        expect(huds).toHaveLength(0);
    });

    test("a token without an actor gets no HUD", () => {
        control({actor: null});
        expect(huds).toHaveLength(0);
    });

    test("controlling another token replaces the previous HUD", () => {
        control(withItems(["spell"]).token);
        control(withItems(["meleeWeapon"]).token);
        expect(huds).toHaveLength(1);
        expect(labels()).toEqual(["IKRPG.Hud.Melee"]);
    });

    test("the header opens and closes its section and shows the arrow", () => {
        control(withItems(["meleeWeapon"]).token);
        const section = sections()[0];
        const {header, items} = section._part;
        expect(items.visible).toBe(false);

        header.handlers.click();
        expect(items.visible).toBe(true);
        expect(header.text).toBe("▼ IKRPG.Hud.Melee");

        header.handlers.click();
        expect(items.visible).toBe(false);
        expect(header.text).toBe("▶ IKRPG.Hud.Melee");
    });

    test("a weapon button posts the item card and a spell button casts the spell", () => {
        const {token} = withItems(["meleeWeapon", "spell"]);
        control(token);

        sections()[0]._part.items.children[0].handlers.click();
        expect(env.messages[0].content).toContain('class="attack-roll" data-item-id="i0"');

        sections()[1]._part.items.children[0].handlers.click();
        expect(env.messages[1].content).toContain('IKRPG.Chat.Card.Casting {"name":"spell 1"}');
        expect(env.messages[1].content).toContain('data-item-id="i1"');
    });
});

describe("direction indicator", () => {
    const logic = require("../src/logic.js");

    function graphics() {
        return class {
            constructor() { this.calls = []; this.position = {set: (x, y) => { this.at = [x, y]; }}; }
            beginFill(...a) { this.calls.push(["beginFill", ...a]); }
            lineStyle() {}
            moveTo(...a) { this.calls.push(["moveTo", ...a]); }
            lineTo(...a) { this.calls.push(["lineTo", ...a]); }
            endFill() {}
            destroy() { this.destroyed = true; }
        };
    }
    const makeToken = (extra = {}) => ({
        w: 100, h: 240, document: {rotation: 90},
        children: [],
        addChildAt(child, index) { this.children.splice(index, 0, child); },
        addChild(child) { this.children.push(child); },
        removeChild(child) { this.children.splice(this.children.indexOf(child), 1); },
        ...extra
    });
    beforeEach(() => { global.PIXI = {Graphics: graphics()}; });

    const refresh = token => env.callHook("refreshToken", token);

    test("draws the rear arrow behind the token and the main arrow in front, at the center", () => {
        const token = makeToken();
        refresh(token);

        expect(token.children).toEqual([token.rearIndicator, token.directionIndicator]);
        expect(token.directionIndicator.at).toEqual([50, 120]);
        expect(token.rearIndicator.at).toEqual([50, 120]);
    });

    test("the main arrow scales with the token height", () => {
        const token = makeToken();
        refresh(token);

        const {calls} = token.directionIndicator;
        expect(calls).toContainEqual(["moveTo", -30, 100]); // 50 * 240 / 120
        expect(calls).toContainEqual(["lineTo", 0, 130]);   // 65 * 240 / 120
        expect(calls).toContainEqual(["lineTo", 30, 100]);
        expect(token.rearIndicator.calls).toContainEqual(["moveTo", -84, 0]);
        expect(token.rearIndicator.calls).toContainEqual(["lineTo", 44, -75]);
    });

    test("both arrows follow the snapped rotation", () => {
        const token = makeToken({document: {rotation: 100}});
        refresh(token);

        const radians = logic.getSnappedRotation(100, 1) * (Math.PI / 180);
        expect(radians).toBeCloseTo(Math.PI / 2);
        expect(token.directionIndicator.rotation).toBeCloseTo(radians);
        expect(token.rearIndicator.rotation).toBeCloseTo(radians);
    });

    test("redrawing replaces and destroys the previous arrows", () => {
        const token = makeToken();
        refresh(token);
        const [oldRear, oldMain] = [token.rearIndicator, token.directionIndicator];

        refresh(token);

        expect(oldRear.destroyed).toBe(true);
        expect(oldMain.destroyed).toBe(true);
        expect(token.children).toHaveLength(2);
        expect(token.children).not.toContain(oldMain);
    });

    test("without a token nothing happens", () => {
        expect(() => refresh(undefined)).not.toThrow();
    });
});
