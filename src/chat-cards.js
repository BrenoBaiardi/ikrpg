// Everything that builds the HTML of chat messages about rolls.

/** Escapes names and free text before they go into chat HTML. */
export const escapeText = value => foundry.utils.escapeHTML(String(value ?? ""));

// this file is supposed to be testable because it will not have any
// foundry dependency that would fail to compile in jest
