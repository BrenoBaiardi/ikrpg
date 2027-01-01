const fs = require("fs");
const path = require("path");
const {spawnSync} = require("child_process");

const root = path.join(__dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "system.json"), "utf8"));
const workflow = fs.readFileSync(path.join(root, ".github", "workflows", "release.yml"), "utf8");
const zipped = workflow.match(/zip -r system\.zip ([^\n]+)/)[1].split(/\s+/);

describe("release package", () => {
    test("the zip contains everything the manifest and the code load at runtime", () => {
        const needed = [
            "system.json",
            "template.json",
            ...manifest.esmodules,
            ...manifest.styles,
            ...manifest.languages.map(language => language.path),
            "templates",
            "icons"
        ];
        const missing = needed.filter(file => !zipped.some(entry => file === entry || file.startsWith(`${entry}/`)));
        expect(missing).toEqual([]);
        needed.forEach(file => expect(fs.existsSync(path.join(root, file))).toBe(true));
    });

    test("the zip leaves out tests, dependencies and README images", () => {
        expect(zipped).not.toEqual(expect.arrayContaining(["tests", "node_modules", "assets"]));
    });

    test("the workflow only runs for version tags without a v prefix and creates the release assets", () => {
        expect(workflow).toContain("'[0-9]+.[0-9]+.[0-9]+'");
        expect(workflow).toMatch(/gh release create .* system\.zip system\.json/);
        expect(workflow).toContain("scripts/check-release.js");
    });
});

describe("check-release script", () => {
    const run = (...args) => spawnSync("node", [path.join(root, "scripts", "check-release.js"), ...args], {encoding: "utf8"});

    test("fails when the tag does not match the version or the download link", () => {
        const result = run("9.9.9", "BrenoBaiardi/ikrpg");
        expect(result.status).toBe(1);
        expect(result.stderr).toContain("version");
        expect(result.stderr).toContain("download");
    });

    test("package.json and system.json have the same version", () => {
        const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
        expect(packageJson.version).toBe(manifest.version);
    });

    test("requires its two arguments", () => {
        expect(run().status).toBe(2);
    });
});
