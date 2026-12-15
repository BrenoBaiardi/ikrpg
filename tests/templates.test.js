const fs = require("fs");
const path = require("path");

const dir = path.join(__dirname, "..", "templates", "sheets");

describe("sheets", () => {
    test.each(fs.readdirSync(dir))("%s: every field shows the same path it saves", file => {
        const html = fs.readFileSync(path.join(dir, file), "utf8");
        // Case matters: showing `system.aoe` while saving `system.AOE` erases the value.
        for (const [tag] of html.matchAll(/<input(?:\{\{[^}]*\}\}|[^>])*>/g)) {
            const name = tag.match(/name="(system\.[\w.]+)"/)?.[1];
            const value = tag.match(/value="\{\{(system\.[\w.]+)\}\}"/)?.[1];
            if (name && value) expect(value).toBe(name);
        }
    });
});

describe("buttons inside sheet forms", () => {
    const fs = require("fs");
    const path = require("path");
    const dir = path.join(__dirname, "..", "templates", "sheets");

    test.each(fs.readdirSync(dir))("%s: every button has a type, so Enter in a field does not click one", file => {
        const html = fs.readFileSync(path.join(dir, file), "utf8");
        const untyped = [...html.matchAll(/<button\b[^>]*>/g)].map(m => m[0]).filter(tag => !/\btype=/.test(tag));
        expect(untyped).toEqual([]);
    });
});
