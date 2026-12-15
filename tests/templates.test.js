const fs = require("fs");
const path = require("path");

const dir = path.join(__dirname, "..", "templates", "sheets");

describe("fichas", () => {
    test.each(fs.readdirSync(dir))("%s: cada campo exibe o mesmo caminho que grava", file => {
        const html = fs.readFileSync(path.join(dir, file), "utf8");
        // Maiúsculas importam: exibir `system.aoe` e gravar `system.AOE` apaga o valor.
        for (const [tag] of html.matchAll(/<input(?:\{\{[^}]*\}\}|[^>])*>/g)) {
            const name = tag.match(/name="(system\.[\w.]+)"/)?.[1];
            const value = tag.match(/value="\{\{(system\.[\w.]+)\}\}"/)?.[1];
            if (name && value) expect(value).toBe(name);
        }
    });
});
