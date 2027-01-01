// Dialogs shown to the player.

/**
 * Prompt the user for a bonus and return the full roll formula.
 * @param {string} defaultModifiers – e.g. "2+3"
 * @returns {Promise<string>} A formula like "2d6+2+3" or "3d6kh2+2+3"
 */
export async function promptBonus(defaultModifiers) {
    const t = key => game.i18n.localize(key);
    const bonusOf = button => button.form.elements.bonus.value.trim() || 0;

    const formula = await foundry.applications.api.DialogV2.wait({
        window: {title: t("IKRPG.Dialog.Bonus.Title")},
        content: `
        <div class="ikrpg ikrpg-bonus">
          <label>${t("IKRPG.Dialog.Bonus.Label")}
            <input type="text" name="bonus" value="" placeholder="0" autofocus />
          </label>
        </div>
      `,
        buttons: [
            {
                action: "roll",
                label: t("IKRPG.Dialog.Bonus.Roll"),
                icon: "fa-solid fa-dice",
                default: true,
                callback: (event, button) => `2d6+${defaultModifiers}+${bonusOf(button)}`
            },
            {
                action: "boost",
                label: t("IKRPG.Dialog.Bonus.Boost"),
                icon: "fa-solid fa-bolt",
                callback: (event, button) => `3d6kh2+${defaultModifiers}+${bonusOf(button)}`
            }
        ],
        rejectClose: false
    });

    // If the dialog is closed, use a normal roll with the default modifiers
    return formula ?? `2d6+${defaultModifiers}`;
}
