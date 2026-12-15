import {getMovementColor} from "./logic.js";

/**
 * Native token ruler that colors the path and the grid spaces by how far a character has moved.
 * In a started combat Foundry includes the movement already made this turn in the measured cost.
 * Actors without a computed MOVE keep the default ruler style.
 */
export class IKRPGTokenRuler extends foundry.canvas.placeables.tokens.TokenRuler {
    /** @override */
    _getSegmentStyle(waypoint) {
        return this.#applyMovementColor(super._getSegmentStyle(waypoint), waypoint);
    }

    /** @override */
    _getGridHighlightStyle(waypoint, offset) {
        return this.#applyMovementColor(super._getGridHighlightStyle(waypoint, offset), waypoint);
    }

    #applyMovementColor(style, waypoint) {
        const actor = this.token.actor;
        if (actor?.type !== "character") return style;

        const color = getMovementColor(waypoint.measurement?.cost ?? 0, actor.system.derivedAttributes?.MOVE ?? 0);
        return {...style, color};
    }
}
