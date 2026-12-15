// Checks that system.json is ready to be released as the given tag.
// Usage: node scripts/check-release.js <tag> <github-repository>
const fs = require("fs");
const path = require("path");

const [tag, repository] = process.argv.slice(2);
if (!tag || !repository) {
    console.error("Usage: node scripts/check-release.js <tag> <owner/repo>");
    process.exit(2);
}

const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "system.json"), "utf8"));
const expectedDownload = `https://github.com/${repository}/releases/download/${tag}/system.zip`;
const problems = [];

if (!/^\d+\.\d+\.\d+$/.test(tag)) problems.push(`The tag "${tag}" is not a semantic version such as 0.2.0.`);
if (manifest.version !== tag) problems.push(`system.json version is "${manifest.version}" but the tag is "${tag}".`);
if (manifest.download !== expectedDownload) problems.push(`system.json download is "${manifest.download}", expected "${expectedDownload}".`);
if (!manifest.manifest) problems.push("system.json has no manifest URL.");
if (!manifest.compatibility?.minimum || !manifest.compatibility?.verified) problems.push("system.json needs compatibility.minimum and compatibility.verified.");

if (problems.length) {
    problems.forEach(problem => console.error(`✖ ${problem}`));
    process.exit(1);
}
console.log(`✔ system.json is ready for ${tag}`);
