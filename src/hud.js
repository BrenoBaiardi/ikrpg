import {escapeText} from "./chat-cards.js";
import {handleItemRoll, handleSpellRoll} from "./roll-handlers.js";

/** `controlToken` hook: shows the items and spells of the selected token at the top of the screen. */
export function onControlToken(token, controlled) {
    $("#ikrpg-token-hud").remove();

    if (!controlled || !token.actor) return;

    const actor = token.actor;
    const hud = $(`
    <div id="ikrpg-token-hud" class="ikrpg ikrpg-hud"></div>
  `).appendTo(document.body);

    // Group items by type
    const grouped = {};
    for (const item of actor.items) {
        const type = item.type;
        if (!grouped[type]) grouped[type] = [];
        grouped[type].push(item);
    }

    // Ordered list of the categories to show
    const categories = [
        {key: "meleeWeapon", label: game.i18n.localize("IKRPG.Hud.Melee")},
        {key: "rangedWeapon", label: game.i18n.localize("IKRPG.Hud.Ranged")},
        {key: "spell", label: game.i18n.localize("IKRPG.Hud.Spell")},
        {key: "equipment", label: game.i18n.localize("IKRPG.Hud.Equipment")},
    ];

    // Create a section for each category
    for (const cat of categories) {
        const items = grouped[cat.key];
        if (!items || items.length === 0) continue;

        const section = $(`
      <div class="hud-section">
        <div class="hud-header">
          ▶ ${cat.label}
        </div>
        <div class="hud-items" style="display: none;"></div>
      </div>
    `);

        const itemContainer = section.find(".hud-items");

        for (const item of items) {
            const btn = $(`
        <button class="hud-item">
          ${escapeText(item.name)}
        </button>
      `);

            btn.click(() => {
                const handler = item.type === "spell" ? handleSpellRoll : handleItemRoll;
                handler(item, actor);
            });
            itemContainer.append(btn);
        }

        // Expand/collapse logic
        const header = section.find(".hud-header");
        header.click(() => {
            const visible = itemContainer.is(":visible");
            itemContainer.toggle(!visible);
            header.html(`${visible ? "▶" : "▼"} ${cat.label}`);
        });

        hud.append(section);
    }
}
