# Releasing a new version

Foundry installs a version from two files, both attached to the GitHub release:

| File | What it is |
| --- | --- |
| `system.zip` | The system, with `system.json` at the root of the zip. |
| `system.json` | The manifest of that exact version. Its `download` field points to that release's `system.zip`. |

`system.json` also keeps a `manifest` field that points to the file on `main`. Foundry reads it from the
installed copy to look for updates, so it must stay on a stable "latest" address. It compares the `version`
it finds there with the installed one, and downloads whatever the `download` field of that file says.
Because of that, `main` must always have the version and download link of the latest release.

## Steps

`system.json` is the source of truth for the version. `package.json` (and `package-lock.json`) repeat it, and
`scripts/check-release.js` fails when they differ.

1. **Prepare the release commit** on `main`. Run `npm version <version> --no-git-tag-version` to update
   `package.json` and `package-lock.json`, then edit `system.json`:
   - `version`: the new number, for example `0.2.0`;
   - `download`: `https://github.com/BrenoBaiardi/ikrpg/releases/download/<version>/system.zip`;
   - `compatibility`: `minimum` and `verified` for the Foundry versions you tested.

   Run `node scripts/check-release.js <version> BrenoBaiardi/ikrpg` to check them.
2. **Tag it and push the tag** (no `v` prefix, it must match the link in `download`):
   ```
   git tag 0.2.0
   git push origin 0.2.0
   ```
   The `Release` workflow runs the tests, checks `system.json` against the tag, builds `system.zip` and
   creates the GitHub release with `system.zip`, `system.json` and generated notes. It fails, and creates
   nothing, if the version or the download link does not match the tag.
3. **Register the version in the Foundry package page** (Add Version), once the release exists.

## Fields of the Foundry "Add Version" form

| Field | What to enter |
| --- | --- |
| Version Number | The same number as `version` in `system.json`, for example `0.2.0`. If they differ, automatic updates do not detect the change. |
| Package Manifest URL | The `system.json` of this version: `https://github.com/BrenoBaiardi/ikrpg/releases/download/<version>/system.json`. It must not point to `main`. |
| Release Notes URL | The release page: `https://github.com/BrenoBaiardi/ikrpg/releases/tag/<version>`. |
| Minimum Core Version | `compatibility.minimum` of `system.json`, for example `14`. |
| Verified Core Version | `compatibility.verified` of `system.json`, for example `14`. |
| Maximum Core Version | Optional. Installation is blocked from this core version on. Leave it empty unless a newer Foundry version is known to break the system. |

The form can also be filled through the Package Release API, which has a dry run that validates the data
without publishing. See https://foundryvtt.com/article/package-release-api/ and
https://foundryvtt.com/article/package-management/.

## Checks before tagging

- `npm test` passes.
- The system loads on the verified Foundry version without errors in the console.
- A sheet of each type opens, and an attack, damage and fatigue roll work.
