// Compatibility facade: the code lives in the modules below, and this file only re-exports it under the names
// it had when everything was here. New code imports from the modules.

export {
    GRID_CORE_SYSTEMS,
    GRID_SPECIAL_SYSTEMS,
    GRID_SYSTEMS,
    normalizeDamageGrid,
    applyDamageToGridData,
    isAllDestroyed,
    updateIsGridDestroyed,
    areAllCellsOfTypeDestroyed,
    toggleCellDestroyed,
    repairAllCells,
    setCellTypeAt,
    setColumnHeight,
    countDestroyedCells,
    getCrippledSystems,
    dealDamageToGrid,
    getGridPalette,
    countGridBoxes,
    getGridView
} from "./damage-grid.js";
export {
    getAttributeValue,
    chassisTokenSize,
    calculateDamage,
    calculateDerivedAttributes,
    isOverrideSet,
    applyDerivedOverrides,
    MOVEMENT_COLORS,
    getMovementColor,
    getSnappedRotation
} from "./rules.js";
export {
    escapeText,
    sendApplyDamageCard,
    sendAttackToChat,
    buildHitResult,
    sendAttackResults,
    sendRollCard
} from "./chat-cards.js";
export {
    useFocus,
    checkFocus,
    increaseFatigue,
    shouldRollFatigue,
    performFatigueRoll,
    sendFatigueRollToChat,
    isExhausted,
    handleFatigueFailure,
    handleFatigueSuccess,
    fatigueRoll,
    regenerateFatigue,
    applyExhaustedStatus,
    clearFocus,
    addFocus
} from "./fatigue-focus.js";
export {
    promptBonus
} from "./dialogs.js";
export {
    handleDamageRoll,
    skillLabel,
    findMilitarySkill,
    getAttackValues,
    handleAttackRoll,
    handleItemRoll,
    handleSpellRoll
} from "./roll-handlers.js";
