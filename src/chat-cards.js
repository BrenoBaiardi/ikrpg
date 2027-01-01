// Everything that builds the HTML of chat messages about rolls.

/** Escapes names and free text before they go into chat HTML. */
export const escapeText = value => foundry.utils.escapeHTML(String(value ?? ""));

/** One "apply damage" button for each targeted token. */
export function sendApplyDamageCard({actor, item, targets, total}) {
    const buttons = targets.map(t => `
        <button type="button" class="apply-damage" data-target-id="${t.id}" data-damage="${total}">
            ${game.i18n.format("IKRPG.Chat.Damage.Total", {total: total, name: escapeText(t.name)})}
        </button>`).join("<br>");

    ChatMessage.create({
        speaker: ChatMessage.getSpeaker({actor}),
        content: '<h3 class="ikrpg-chat-title">'+game.i18n.format("IKRPG.Chat.Damage.Apply", {itemName: escapeText(item.name)}) + "</h3>" + buttons,
    });
}

/** Title shown on both messages of an attack: the dice and the result against each target. */
const attackTitle = item =>
    `<h3 class="ikrpg-chat-title">${game.i18n.format("IKRPG.Chat.Attack.Result", {itemName: escapeText(item.name)})}</h3>`;

export async function sendAttackToChat(roll, actor, item) {
    await roll.toMessage({
        speaker: ChatMessage.getSpeaker({actor}),
        flavor: attackTitle(item)
    });
    return roll;
}

export function buildHitResult(targets, roll) {
    return targets.map(t => {
        const targetActor = t.actor;
        const targetDef = targetActor?.system?.derivedAttributes?.DEF ?? 0;
        const success = roll.total >= targetDef;
        const verdict = success
            ? `<strong class="ikrpg ikrpg-hit">${game.i18n.localize("IKRPG.Chat.Attack.Hit")}</strong>`
            : `<strong class="ikrpg ikrpg-miss">${game.i18n.localize("IKRPG.Chat.Attack.Miss")}</strong>`;
        return `${verdict} ${game.i18n.format("IKRPG.Chat.Attack.Versus", {name: escapeText(t.name), def: targetDef})}`;
    }).join("<br>");
}

/**
 * Posts the card of a weapon or spell: title, targeted tokens and the Attack and Damage buttons.
 *
 * @param {object} card
 * @param {Actor} card.actor - In whose name the message is sent.
 * @param {Item} card.item
 * @param {string} card.cssClass - "chat-weapon-roll" or "chat-spell-roll".
 * @param {string} card.title - Already escaped HTML.
 */
export function sendRollCard({actor, item, cssClass, title}) {
    const targets = Array.from(game.user.targets);

    const formattedTargets = targets.map(t => `<strong>${escapeText(t.name)}</strong>`).join(", ");
    const targetInfo = targets.length > 0
        ? `<p>${game.i18n.format("IKRPG.Chat.Target.List", {formattedTargets: formattedTargets})}</p>`
        : `<p>${game.i18n.format("IKRPG.Chat.Target.Empty")}</p>`;

    const content = `
        <div class="${cssClass}">
            <h3 class="ikrpg-chat-title">${title}</h3>
            ${targetInfo}
            <div class="ikrpg ikrpg-chat-buttons">
                <button type="button" class="attack-roll" data-item-id="${item.id}">🎯 ${game.i18n.localize("IKRPG.Chat.Button.Attack")}</button>
                <button type="button" class="damage-roll" data-item-id="${item.id}">💥 ${game.i18n.localize("IKRPG.Chat.Button.Damage")}</button>
            </div>
        </div>
    `;

    ChatMessage.create({
        speaker: ChatMessage.getSpeaker({actor: actor}),
        content: content
    });
}

/** Hit or miss against each targeted token. */
export function sendAttackResults({actor, item, targets, roll}) {
    const results = buildHitResult(targets, roll);

    ChatMessage.create({
        speaker: ChatMessage.getSpeaker({actor}),
        content: `
                ${attackTitle(item)}
                ${results}
            `
    });
}

/** Posts the name, description and filled in fields of an item. */
export function sendItemInfoCard(item, actor) {
    // Name and description
    let content = `<strong>${escapeText(item.name)}</strong>`;
    if (item.system.description) {
        content += `<br>${escapeText(item.system.description)}`;
    }

    // List of fields in order they will appear
    const fieldLabels = {
        skill: game.i18n.format("IKRPG.Table.Header.MilSkill"),
        cost: game.i18n.format("IKRPG.Table.Header.Cost"),
        pow: game.i18n.format("IKRPG.Table.Header.POW"),
        attackMod: game.i18n.format("IKRPG.Table.Header.AttackMod"),
        tags: game.i18n.format("IKRPG.Table.Header.Tags"),
        effectiveRange: game.i18n.format("IKRPG.Table.Header.EffectiveRange"),
        extremeRange: game.i18n.format("IKRPG.Table.Header.ExtremeRange"),
        AOE: game.i18n.format("IKRPG.Table.Header.AoE"),
        ammo: game.i18n.format("IKRPG.Table.Header.Ammo"),
        upkeep: game.i18n.format("IKRPG.Table.Header.Upkeep"),
        offensive: game.i18n.format("IKRPG.Table.Header.Offensive"),
        armorBonus: game.i18n.format("IKRPG.Sheet.Labels.ARM"),
        defPenalty: game.i18n.format("IKRPG.Sheet.Labels.DEF"),
        spdPenalty: game.i18n.format("IKRPG.Sheet.Labels.SPD")
    };

    // Attribute table
    let attrTable = `<table class="ikrpg ikrpg-chat-table">`;
    for (const [key, label] of Object.entries(fieldLabels)) {
        if (item.system[key] !== undefined && item.system[key] !== null && item.system[key] !== "") {
            attrTable += `<tr><td><strong>${label}:</strong></td><td>${escapeText(item.system[key])}</td></tr>`;
        }
    }
    attrTable += `</table>`;

    content += attrTable;

    ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content
    });
}
