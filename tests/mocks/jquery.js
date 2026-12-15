/**
 * A tiny stand-in for the part of jQuery that the token HUD uses. It builds an element model
 * from the HTML strings the HUD passes in, so tests can inspect sections and click them.
 */
function installFakeJQuery() {
    const huds = [];
    global.document = {body: {}};

    const element = (kind, text = "") => ({
        kind, text, children: [], handlers: {}, visible: kind !== "items",
        find(selector) {
            const wanted = selector.replace(".hud-", "");
            return this.children.find(child => child.kind === wanted) ?? this._part?.[wanted];
        },
        append(child) { this.children.push(child); return this; },
        click(fn) { this.handlers.click = fn; return this; },
        toggle(show) { this.visible = show; return this; },
        is() { return this.visible; },
        html(value) { this.text = value; return this; },
        appendTo() { huds.push(this); return this; },
        remove() {}
    });

    global.$ = input => {
        if (input === "#ikrpg-token-hud") {
            return {remove() { huds.length = 0; }};
        }
        if (input.includes('id="ikrpg-token-hud"')) return element("hud");
        if (input.includes('class="hud-section"')) {
            const label = input.match(/(?:▶|▼) ([^\n<]*)/)[1].trim();
            const section = element("section");
            section._part = {header: element("header", label), items: element("items")};
            return section;
        }
        return element("button", input.replace(/^\s*<button[^>]*>/, "").replace(/<\/button>\s*$/, "").trim());
    };
    return huds;
}

module.exports = {installFakeJQuery};
