const {installFoundry, clickEvent} = require("./mocks/foundry");

let env;
let IKRPGActor;

beforeEach(() => {
    jest.resetModules(); // zera o _lastTurnIndex global entre os testes
    env = installFoundry();
    require("../src/ikrpg.js");
    try {
        env.callHook("init");
    } catch (error) {
        if (!/IKRPGSpellSheet/.test(error.message)) throw error; // erro conhecido
    }
    IKRPGActor = CONFIG.Actor.documentClass;
});

/** Instância real de IKRPGActor com os dados do ator de teste. */
const asActor = data => Object.assign(new IKRPGActor(), data);

describe("IKRPGActor", () => {
    test("prepareData calcula HP, máximos, derivados e movimento com armadura equipada", () => {
        const data = env.createActor({system: {fatigue: {enabled: true}, focus: {enabled: true}}});
        env.createItem(data, {type: "armor", system: {isEquipped: true, armorBonus: 5, defPenalty: -2, spdPenalty: -1}});
        env.createItem(data, {type: "armor", system: {isEquipped: false, armorBonus: 9, defPenalty: -9, spdPenalty: -9}});
        const actor = asActor(data);

        actor.prepareData();

        expect(actor.system.hp.max).toBe(13);
        expect(actor.system.fatigue.max).toBe(8);
        expect(actor.system.focus.max).toBe(4);
        expect(actor.system.derivedAttributes).toEqual({MOVE: 5, INIT: 13, DEF: 11, ARM: 11, WILL: 9});
        expect(actor.system.movement).toEqual({base: 6, bonus: 0, penalty: -1, current: 5});
        expect(actor.getRollData().init).toBe(13);
    });

    test.each(["npc", "steamjack"])("BUG atual: %s não recebe nenhum cálculo", type => {
        const actor = asActor(env.createActor({type}));
        const before = JSON.stringify(actor.system);
        actor.prepareData();
        expect(JSON.stringify(actor.system)).toBe(before);
    });

    test("applyDamage desconta ARM, atualiza o HP e publica no chat", () => {
        const actor = asActor(env.createActor());

        const result = actor.applyDamage(9);

        expect(result).toEqual({originalHP: 10, armUsed: 6, damageInput: 9, damageApplied: 3, hpAfter: 7});
        expect(actor.update).toHaveBeenCalledWith({"system.hp.value": 7});
        expect(env.messages[0].content).toContain("IKRPG.Chat.Damage.Applied");
    });
});

describe("turnos de combate", () => {
    const fighter = () => env.createActor({system: {
        fatigue: {enabled: true, value: 6}, focus: {enabled: true, value: 1}
    }});
    const turn = async (combat, index) => {
        combat.turn = index;
        env.callHook("updateCombat", combat, {turn: index});
        await env.flush();
    };

    test("início do turno recupera ARC de fadiga e enche o foco", async () => {
        const actor = fighter();
        await turn({turns: [{actor}]}, 0);

        expect(actor.system.fatigue.value).toBe(2);
        expect(actor.system.focus.value).toBe(4);
    });

    test("turno seguinte zera o foco de quem terminou", async () => {
        const first = fighter();
        const second = fighter();
        const combat = {turns: [{actor: first}, {actor: second}]};

        await turn(combat, 0);
        await turn(combat, 1);

        expect(first.system.focus.value).toBe(0);
        expect(second.system.focus.value).toBe(4);
    });

    test("mudança sem `turn` é ignorada", () => {
        env.callHook("updateCombat", {turns: []}, {round: 2});
        expect(env.messages).toHaveLength(0);
    });

    test("BUG atual: npc no turno não altera recursos", async () => {
        const actor = env.createActor({type: "npc", system: {focus: {enabled: true, value: 1}}});
        await turn({turns: [{actor}]}, 0);
        expect(actor.update).not.toHaveBeenCalled();
    });
});

describe("preCreateActor", () => {
    const create = (type, system) => {
        const actor = {type, updateSource: jest.fn()};
        env.callHook("preCreateActor", actor, {system}, {}, "u");
        return actor.updateSource.mock.calls[0][0].prototypeToken;
    };

    test("character: token vinculado com barra de HP", () => {
        expect(create("character")).toEqual({bar1: {attribute: "hp"}, actorLink: true, displayName: 30, displayBars: 40});
    });

    test("npc: token não vinculado", () => {
        expect(create("npc")).toEqual({bar1: {attribute: "hp"}, actorLink: false});
    });

    test.each([[undefined, 2], ["light", 2], ["heavy", 3]])("steamjack %s ocupa %i casas", (chassisSize, size) => {
        expect(create("steamjack", {chassisSize})).toMatchObject({width: size, height: size});
    });
});

describe("updateActor", () => {
    test("mudar o chassi do steamjack redimensiona o ator e os tokens", async () => {
        const actor = env.createActor({type: "steamjack"});
        const token = env.createToken("t", actor);

        await Promise.all(env.callHook("updateActor", actor, {system: {chassisSize: "heavy"}}, {}, "u"));

        expect(actor.update).toHaveBeenCalledWith({"prototypeToken.width": 3, "prototypeToken.height": 3});
        expect(token.document.update).toHaveBeenCalledWith({width: 3, height: 3});
    });
});

describe("botões do chat", () => {
    function render() {
        const handlers = {};
        const html = {find: selector => ({click: fn => { handlers[selector] = fn; }})};
        env.callHook("renderChatMessage", {speaker: {}}, html, {});
        return handlers;
    }

    test("liga os três botões", () => {
        expect(Object.keys(render())).toEqual([".attack-roll", ".damage-roll", ".apply-damage"]);
    });

    test.each([
        [".attack-roll", "IKRPG.Chat.Attack.Result"],
        [".damage-roll", "IKRPG.Chat.Damage.Description"]
    ])("o botão %s faz a rolagem correspondente", async (selector, flavor) => {
        const actor = env.createActor();
        env.createItem(actor, {id: "s", type: "spell"});
        env.rollTotals = [9];
        let handler;
        const html = {find: found => ({click: fn => { if (found === selector) handler = fn; }})};
        env.callHook("renderChatMessage", {speaker: {actor: actor.id}}, html, {});

        handler(clickEvent({itemId: "s"}));
        await env.flush();

        expect(env.messages[0].flavor).toContain(flavor);
    });

    test("aplicar dano chama o ator do token alvo", async () => {
        const actor = {applyDamage: jest.fn()};
        env.createToken("t", actor);
        await render()[".apply-damage"](clickEvent({targetId: "t", damage: "12"}));
        expect(actor.applyDamage).toHaveBeenCalledWith(12);
    });

    test("alvo inexistente mostra erro", async () => {
        await render()[".apply-damage"](clickEvent({targetId: "x", damage: "1"}));
        expect(ui.notifications.error).toHaveBeenCalledWith("Target not found!");
    });
});
