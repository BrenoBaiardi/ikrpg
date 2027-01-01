import {getSnappedRotation} from "./rules.js";

// Front and rear arrows drawn on every token.

/** `updateToken` hook: redraws the arrows after the token refreshes. */
export async function onUpdateToken(document, changes, options, userId) {
    const token = canvas.tokens.get(document.id);
    if (token) {
        token.once("refresh", () => {
            addDirectionIndicator(token);
        });
    }
}

export function addDirectionIndicator(token) {
    if (!token) return;

    // Remove previous drawings
    if (token.directionIndicator) {
        token.removeChild(token.directionIndicator);
        token.directionIndicator.destroy();
    }
    if (token.rearIndicator) {
        token.removeChild(token.rearIndicator);
        token.rearIndicator.destroy();
    }

    let arrowWidth = 30;
    let arrowHeight = 65 * token.h/120;
    let arrowBaseHeight = 50 * token.h/120;
    const mainArrow = new PIXI.Graphics();
    mainArrow.beginFill(0xEEFFEE, 0.8);
    mainArrow.lineStyle(1, 0x000000, 1);
    mainArrow.moveTo(-arrowWidth, arrowBaseHeight);
    mainArrow.lineTo(arrowWidth, arrowBaseHeight);
    mainArrow.lineTo(0, arrowHeight);
    mainArrow.lineTo(-arrowWidth, arrowBaseHeight);
    mainArrow.endFill();

    let backLargeWidth = 84
    let backSmallWidth = 44
    let backHeight = 75
    const backArrow = new PIXI.Graphics();
    backArrow.beginFill(0xff8f17, 0.3);
    backArrow.lineStyle(1, 0x000000, 1);
    backArrow.moveTo(-backLargeWidth, 0);
    backArrow.lineTo(-backSmallWidth, -backHeight);
    backArrow.lineTo(backSmallWidth, -backHeight);
    backArrow.lineTo(backLargeWidth, 0);
    backArrow.lineTo(-backLargeWidth, 0);
    backArrow.endFill();

    // Compute the token rotation
    const snappedRotation = getSnappedRotation(token.document.rotation, canvas.scene.grid.type);
    const radians = snappedRotation * (Math.PI / 180);

    // Apply the rotation to the front and rear arrows
    mainArrow.rotation = radians;
    backArrow.rotation = radians; // 180° opposite

    // Place the arrows at the token center
    const centerX = token.w / 2;
    const centerY = token.h / 2;
    mainArrow.position.set(centerX, centerY);
    backArrow.position.set(centerX, centerY);

    // Add the rear arrow behind the token and the main arrow in front
    token.addChildAt(backArrow, 0);  // Rear arrow goes behind
    token.addChild(mainArrow);        // Main arrow goes on top

    token.directionIndicator = mainArrow;
    token.rearIndicator = backArrow;
}
