// Minimal fake of the Foundry APIs used by src/ikrpg.js and src/logic.js.
//
// Rules that keep the fake trustworthy:
//  1. It only contains what the code uses, shaped as checked on Foundry 14.365.
//  2. What does not exist in Foundry does not exist here (CONFIG.Grid, CONFIG.token,
//     effect.data, token.toggleEffect), so the real error shows up in the tests.
//  3. Dice are never random: each test provides the total of every roll.
//
// It does NOT prove the system works in Foundry. It only pins what our code asks
// Foundry to do. Rendering, permissions and full validation need the game.

const flush = () => new Promise(resolve => setImmediate(resolve));

class Collection extends Map {
    find(fn) { return [...this.values()].find(fn); }
    filter(fn) { return [...this.values()].filter(fn); }
    [Symbol.iterator]() { return this.values(); }
}

function setPath(target, path, value) {
    const keys = path.split(".");
    const last = keys.pop();
    let node = target;
    for (const key of keys) node = node[key] ??= {};
    node[last] = value;
}

const getPath = (object, path) => path.split(".").reduce((node, key) => node?.[key], object);

function installFoundry() {
    const env = {
        hooks: {},
        messages: [],      // everything sent to the chat
        rolls: [],         // every roll created
        rollTotals: [],    // totals the next rolls will return
        dialogs: [],
        confirmations: [],
        confirmAnswer: false,
        dialogAnswer: {button: "roll", bonus: ""}, // null leaves the dialog open
        sheets: {actor: [], item: []},
        actors: new Map(),
        flush
    };

    const register = (name, fn) => (env.hooks[name] ??= []).push(fn);
    env.callHook = (name, ...args) => (env.hooks[name] ?? []).map(fn => fn(...args));
    global.Hooks = {on: register, once: register, callAll: env.callHook};

    global.CONFIG = {Actor: {}, Combat: {}, Token: {}, statusEffects: []};
    global.CONST = {TOKEN_DISPLAY_MODES: {NONE: 0, OWNER: 40, HOVER: 30}};
    global.Handlebars = {helpers: {}, registerHelper(name, fn) { this.helpers[name] = fn; }};

    global.game = {
        user: {targets: new Set(), isActiveGM: true},
        modules: new Map(),
        settings: {register: jest.fn()},
        i18n: {
            localize: key => key,
            has: () => true,
            format: (key, data) => (data ? `${key} ${JSON.stringify(data)}` : key)
        }
    };
    global.ui = {notifications: {warn: jest.fn(), error: jest.fn()}};
    global.canvas = {
        tokens: {placeables: [], get(id) { return this.placeables.find(t => t.id === id); }},
        scene: {grid: {type: 1}}
    };
    global.foundry = {
        applications: {},
        utils: {
            getProperty: getPath,
            duplicate: value => JSON.parse(JSON.stringify(value)),
            mergeObject: (a, b) => ({...a, ...b}),
            escapeHTML: text => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;")
        },
        canvas: {placeables: {tokens: {TokenRuler: class {
            constructor(token) { this.token = token; }
            _getSegmentStyle() { return {width: 4, color: 0x123456, alpha: 1}; }
            _getGridHighlightStyle(waypoint) {
                return waypoint.unreachable ? {alpha: 0} : {color: 0x123456, alpha: 0.5};
            }
        }}}}
    };

    global.Roll = class {
        constructor(formula, data = {}) {
            this.formula = formula;
            this.data = data;
            env.rolls.push(this);
        }

        evaluateSync() {
            if (!env.rollTotals.length) throw new Error(`The test did not set a total for the roll "${this.formula}"`);
            this.total = env.rollTotals.shift();
            return this;
        }

        async evaluate(options = {}) {
            if ("async" in options) throw new Error("The async option of Roll#evaluate was removed");
            return this.evaluateSync();
        }

        async toMessage(messageData) {
            env.messages.push({...messageData, roll: this});
        }
    };

    global.ChatMessage = {
        create: async data => { env.messages.push(data); },
        getSpeaker: ({actor} = {}) => ({actor: actor?.id}),
        getSpeakerActor: speaker => env.actors.get(speaker.actor) ?? null
    };

    // DialogV2: confirm resolves with env.confirmAnswer; wait presses the button named in env.dialogAnswer
    // (or is dismissed when it is null or names no button).
    global.foundry.applications.api = {DialogV2: {
        async confirm(config) {
            env.confirmations.push(config);
            return env.confirmAnswer;
        },
        async wait(config) {
            env.dialogs.push(config);
            if (!env.dialogAnswer) return null;
            const button = config.buttons.find(candidate => candidate.action === env.dialogAnswer.button);
            if (!button) return null;
            const pressed = {form: {elements: {bonus: {value: env.dialogAnswer.bonus ?? ""}}}};
            return (await button.callback?.({}, pressed, {})) ?? button.action;
        }
    }};

    global.Actor = class {
        prepareData() {}
        getRollData() { return {...this.system}; }
    };
    global.Item = class {};
    const ActorSheet = class {
        activateListeners() {}
        getData() { return {}; }
    };
    const ItemSheet = class {
        activateListeners() {}
        getData() { return {}; }
        async _updateObject(event, formData) { this.saved = formData; }
    };
    // The deprecated globals ActorSheet, ItemSheet, Actors and Items are deliberately not defined:
    // using them would throw here instead of only logging a warning on Foundry.
    global.foundry.appv1 = {sheets: {ActorSheet, ItemSheet}};
    global.foundry.applications.apps = {DocumentSheetConfig: {
        unregisterSheet: jest.fn(),
        registerSheet: (documentClass, scope, sheetClass, options = {}) =>
            (documentClass === global.Actor ? env.sheets.actor : env.sheets.item).push({scope, sheetClass, options})
    }};

    // Only what the hooks need; the HUD and the sheets are not covered here.
    global.$ = jest.fn(() => ({remove: jest.fn()}));

    env.createActor = (overrides = {}) => createActor(env, overrides);
    env.createItem = (actor, item) => {
        const created = {id: item.id ?? `item${actor.items.size + 1}`, name: "Item", type: "equipment", ...item};
        created.system ??= {};
        actor.items.set(created.id, created);
        return created;
    };
    env.createToken = (id, actor, extra = {}) => {
        const token = {id, name: actor?.name ?? id, actor, document: {update: jest.fn()}, ...extra};
        global.canvas.tokens.placeables.push(token);
        return token;
    };
    return env;
}

/** Actor with the same `system` shape as template.json. */
function createActor(env, {id = `actor${env.actors.size + 1}`, type = "character", name = "Actor", system = {}} = {}) {
    const actor = {
        id,
        type,
        name,
        uuid: `Actor.${id}`,
        system: {
            mainAttributes: {PHY: 6, AGL: 4, INT: 3},
            secondaryAttributes: {STR: 5, SPD: 6, PRW: 4, PER: 3, ARC: 4},
            derivedAttributes: {DEF: 13, ARM: 6},
            movement: {base: 0, bonus: 0, penalty: 0, current: 0},
            hp: {value: 10, max: 10},
            fatigue: {enabled: false, value: 0, max: 8},
            focus: {enabled: false, value: 0, max: 4},
            militarySkills: []
        },
        items: new Collection(),
        effects: new Collection(),
        flags: {},
        getFlag: (scope, key) => actor.flags[`${scope}.${key}`],
        setFlag: jest.fn(async (scope, key, value) => { actor.flags[`${scope}.${key}`] = value; }),
        statuses: new Set(),
        toggleStatusEffect: jest.fn(async (statusId, {active} = {}) => {
            if (active === false) actor.statuses.delete(statusId); else actor.statuses.add(statusId);
            return true;
        }),
        update: jest.fn(async changes => {
            // In Foundry the value only changes after the server responds.
            await Promise.resolve();
            for (const [path, value] of Object.entries(changes)) setPath(actor, path, value);
        }),
        createEmbeddedDocuments: jest.fn(async (documentName, list) => {
            // On v14 the ActiveEffect `name` field is required.
            if (documentName === "ActiveEffect" && list.some(data => !data.name)) {
                throw new Error("ActiveEffect validation error: name may not be undefined");
            }
            return list;
        })
    };
    for (const [key, value] of Object.entries(system)) {
        actor.system[key] = {...actor.system[key], ...value};
    }
    env.actors.set(id, actor);
    return actor;
}

/**
 * An encounter with the given actors, in turn order, before the first turn has started.
 * `advance` moves to a turn the way Foundry does: `previous` keeps who had the last turn.
 */
function createCombat(actors) {
    const combatants = actors.map((actor, i) => ({id: `c${i}`, actor}));
    return {
        turn: null,
        turns: combatants,
        combatants: new Map(combatants.map(combatant => [combatant.id, combatant])),
        previous: undefined,
        get combatant() { return this.turn === null ? null : this.turns[this.turn] ?? null; }
    };
}

/** Click event on a chat card button. */
const clickEvent = dataset => ({preventDefault: jest.fn(), currentTarget: {dataset}});

module.exports = {installFoundry, clickEvent, createCombat};
