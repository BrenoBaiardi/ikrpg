// Rules of the game as pure functions: nothing here depends on Foundry.

export function calculateDamage(hp, arm, damageAmount) {
    const damageTaken = Math.max(0, damageAmount - arm);
    const newHP = Math.max(0, hp - damageTaken);
    return {damageTaken, newHP};
}

export function calculateDerivedAttributes(data, armorBonuses) {
    const currentMove = Math.max(0, data.secondaryAttributes.SPD + armorBonuses.speedPenalty);
    data.movement = {
        base: data.secondaryAttributes.SPD,
        bonus: 0,
        penalty: armorBonuses.speedPenalty,
        current: currentMove
    };
    const {AGL, PHY, INT} = data.mainAttributes;
    const {PRW, SPD, PER} = data.secondaryAttributes;
    return {
        MOVE: data.movement.current,
        INIT: [PRW, SPD, PER].reduce((sum, val) => sum + val, 0),
        DEF: [AGL, PER, SPD, armorBonuses.defPenalty].reduce((sum, val) => sum + val, 0),
        ARM: [PHY, armorBonuses.armorBonus].reduce((sum, val) => sum + val, 0),
        WILL: [PHY, INT].reduce((sum, val) => sum + val, 0)
    };
}

/**
 * Value of an attribute by its key, looking in the main, secondary and (optionally) derived attributes.
 * Unknown keys are worth 0.
 *
 * @param {object} actorSystem - The actor `system` data.
 * @param {string} key - For example "PHY" or "DEF".
 * @param {{derived?: boolean}} [options] - Skill and attack rolls do not look at derived attributes.
 */
export function getAttributeValue(actorSystem, key, {derived = true} = {}) {
    return actorSystem.mainAttributes?.[key]
        ?? actorSystem.secondaryAttributes?.[key]
        ?? (derived ? actorSystem.derivedAttributes?.[key] : undefined)
        ?? 0;
}

/** Width and height, in grid squares, of the token of a steamjack with this chassis. */
export function chassisTokenSize(chassisSize) {
    return chassisSize === "heavy" ? 3 : 2;
}

/** True when an override field was filled in. Zero counts as filled in; blank, null and NaN do not. */
export function isOverrideSet(value) {
    if (value === null || value === undefined || value === "") return false;
    return Number.isFinite(Number(value));
}

/**
 * Replaces computed derived attributes with the values that were typed in.
 *
 * @param {object} derived - The computed derived attributes.
 * @param {object} [overrides] - Typed values by attribute; blank ones are ignored.
 * @returns {object} A new object. The given ones are not changed.
 */
export function applyDerivedOverrides(derived, overrides) {
    const result = {...derived};
    for (const [key, value] of Object.entries(overrides ?? {})) {
        if (isOverrideSet(value)) result[key] = Number(value);
    }
    return result;
}

export const MOVEMENT_COLORS = {
    normal: 0x00FF00,
    caution: 0xFFB733,
    danger: 0xFF2222
};

/**
 * Color for a distance moved: up to MOVE, up to twice MOVE, or beyond that.
 *
 * @param {number} cost - Distance moved so far.
 * @param {number} move - The actor MOVE.
 * @returns {number} A color from MOVEMENT_COLORS.
 */
export function getMovementColor(cost, move) {
    if (cost <= move) return MOVEMENT_COLORS.normal;
    if (cost <= move * 2) return MOVEMENT_COLORS.caution;
    return MOVEMENT_COLORS.danger;
}

/**
 * Returns the rotation snapped to the grid.
 *
 * @param {number} rotation - The original rotation (in degrees).
 * @param {number} gridType - The grid type of the scene.
 * @returns {number} - The snapped rotation, rounded to the grid step.
 */
export function getSnappedRotation(rotation, gridType) {
    let step = 45;
    let offset = 0;

    if (gridType === 4 || gridType === 5) {
        step = 60;
        offset = 0;
    } else if (gridType === 2 || gridType === 3) {
        step = 60;
        offset = 30;
    }


    const adjusted = (rotation - offset + 360) % 360;
    const snapped = Math.round(adjusted / step) * step;
    return (snapped + offset) % 360;
}
