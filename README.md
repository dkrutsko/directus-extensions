# directus-extensions

A collection of extensions for [Directus](https://directus.io): interfaces, displays and more. Each one is its own npm package with its own version, changelog and documentation, and none depends on another.

<!-- packages:start -->
| Extension | What it adds | npm |
|---|---|---|
| [directus-extension-color-picker](packages/color-picker) | Color Picker interface for Directus string fields: a color plane and a slider for hue, saturation, brightness, red, green or blue, every value as a number, an opacity, presets, the contrast with other colors and an eyedropper | [![npm](https://img.shields.io/npm/v/directus-extension-color-picker)](https://www.npmjs.com/package/directus-extension-color-picker) |
| [directus-extension-command-palette](packages/command-palette) | Command palette for the Directus Data Studio: press Cmd+K or Ctrl+K on any page to go to a collection, a bookmark or a setting, find an item, or run an action | [![npm](https://img.shields.io/npm/v/directus-extension-command-palette)](https://www.npmjs.com/package/directus-extension-command-palette) |
| [directus-extension-inline-repeater](packages/inline-repeater) | Inline Repeater interface and display for Directus: a list of rows in a JSON field, each edited in place in the item form, stored exactly as the stock Repeater stores it | [![npm](https://img.shields.io/npm/v/directus-extension-inline-repeater)](https://www.npmjs.com/package/directus-extension-inline-repeater) |
| [directus-extension-json-relations](packages/json-relations) | Builder (JSON) interface and display for Directus: links to items of one or more collections kept as a JSON array on the item itself, with fields on each link, picking through the list fields of another item, and use inside a Repeater | [![npm](https://img.shields.io/npm/v/directus-extension-json-relations)](https://www.npmjs.com/package/directus-extension-json-relations) |
| [directus-extension-json-table](packages/json-table) | Read-only table interface for Directus JSON fields: draws the field's value as a table with colours, icons, links, sticky rows and columns, and a legend | [![npm](https://img.shields.io/npm/v/directus-extension-json-table)](https://www.npmjs.com/package/directus-extension-json-table) |
| [directus-extension-list-m2a-viewable](packages/list-m2a-viewable) | Builder (M2A) interface for Directus whose items stay clickable when the field is read-only | [![npm](https://img.shields.io/npm/v/directus-extension-list-m2a-viewable)](https://www.npmjs.com/package/directus-extension-list-m2a-viewable) |
| [directus-extension-meter](packages/meter) | Meter interface and display for Directus: a number in its range as a bar or a row of pills, segments, bars or dots, with thresholds, editable or a reading | [![npm](https://img.shields.io/npm/v/directus-extension-meter)](https://www.npmjs.com/package/directus-extension-meter) |
| [directus-extension-node-graph](packages/node-graph) | Node-graph field for Directus: edit a graph of nodes and connections against a configurable ruleset, with a summary display and server-side validation | [![npm](https://img.shields.io/npm/v/directus-extension-node-graph)](https://www.npmjs.com/package/directus-extension-node-graph) |
| [directus-extension-status-grid](packages/status-grid) | Status Grid interface for Directus JSON fields: a grid of small shapes, each in one of a set of states and at a size of its own, painted with a brush | [![npm](https://img.shields.io/npm/v/directus-extension-status-grid)](https://www.npmjs.com/package/directus-extension-status-grid) |
| [directus-extension-steps](packages/steps) | Steps interface and display for Directus: a field with an ordered list of choices drawn as a clickable progress track, and a compact progress display for layouts | [![npm](https://img.shields.io/npm/v/directus-extension-steps)](https://www.npmjs.com/package/directus-extension-steps) |
| [directus-extension-switch](packages/switch) | Switch interface for Directus boolean fields: an on/off switch with a label and a line of description, sized and styled like the stock inputs | [![npm](https://img.shields.io/npm/v/directus-extension-switch)](https://www.npmjs.com/package/directus-extension-switch) |
| [directus-extension-tour](packages/tour) | Tour interface for Directus: a button in the item form which walks editors through its fields step by step, with the page dimmed around each one | [![npm](https://img.shields.io/npm/v/directus-extension-tour)](https://www.npmjs.com/package/directus-extension-tour) |
<!-- packages:end -->

Install an extension from the Directus Marketplace or with npm; its own README says how to use it. All of them are built and tested against Directus 11.17.4 and declare the host range `^11.15.0`.

## Demo

To try the extensions before choosing, run them in a local Directus. It needs Node 22 and npm 11:

```bash
git clone https://github.com/dkrutsko/directus-extensions.git
cd directus-extensions
npm install
npm run build
npm run sandbox:install
npm run sandbox           # Directus at http://127.0.0.1:8155
```

Open http://127.0.0.1:8155 and sign in as `admin@example.com` with the password `sandbox`. Under Content, the folder **Demos** has one collection for each extension with options to choose from: the extension in several fields with different options, grouped by topic, and for a display a table with a few items. The first start builds them. Every field can be changed and saved. The note under a field lists the options it uses, so a set-up you like can be copied into your own project; Settings, Data Model shows all of a field's settings.

`npm run demo` puts every demo back as its definition in `packages/<name>/demo/` describes it, and [the sandbox's README](sandbox/README.md#demos) says how they work.

## Development

The extensions need Node 22 or later and npm 11. One install in the repository root serves all of them:

```bash
npm install
npm run check      # type checks, every package
npm test           # unit tests, every package which has them
npm run build
npm run validate   # directus-extension validate
```

Add `-w packages/<name>` to run a script for one extension, or run it inside the package's folder, where `npm run dev` is the watch build.

- `packages/<name>` is one extension. Each relies on its own code only: nothing is shared between them, and none depends on another.
- `sandbox` is a local Directus 11.17.4 which loads every extension, with browser tests. It needs Node 22 and has [its own README](sandbox/README.md).
- `template` is the starting point of a new extension.
- `scripts` holds the two helpers behind `npm run new` and `npm run sync`.

### Trying an extension in Directus

```bash
npm run sandbox:install   # once, with Node 22
npm run build
npm run sandbox           # Directus at http://127.0.0.1:8155, admin@example.com / sandbox
npm run sandbox:test      # the browser tests of every extension
```

### Adding an extension

```bash
npm run new -- <name> "One line which says what it adds"
npm install
```

`<name>` is the part after `directus-extension-`, such as `json-table`. The command copies `template` to `packages/<name>` and adds the package to the table above and to the dropdowns of both workflows. `npm run sync` rewrites those lists at any time, and checks the rules every package follows.

### Releasing

Nothing runs automatically. Every extension has its own version and its own `CHANGELOG.md`, which is the record of its releases; this repository has no GitHub Releases. Two workflows under the Actions tab are triggered by hand, and both ask which extension they are for:

- **Build** runs check, test, build and validate on Node 24 for one extension or for all, then attaches the exact `.tgz` that would be uploaded to npm as a downloadable artifact. With the browser tests ticked it also starts the sandbox Directus and runs them.
- **Publish** takes an extension and a version number. Bump `version` in the package's `package.json` (`npm version X.Y.Z --no-git-tag-version -w packages/<name>`), rename `## Unreleased` in its `CHANGELOG.md` to `## X.Y.Z`, commit and push to `main`, then run the workflow. It verifies that the version matches `package.json`, has a changelog section and was not published before, publishes to npm with provenance via trusted publishing, and only after npm accepts the upload tags the commit as `directus-extension-<name>@X.Y.Z`. The job runs under the `publishing` environment, so it pauses for approval when that environment has required reviewers.

The first release of a new extension is different: a trusted publisher is set up in the settings of a package on npm, so the package has to exist first. Version 1.0.0 is therefore published by hand, with `npm login` and then `npm publish -w packages/<name> --provenance=false` (a provenance statement can only be made in a workflow). After that, add a trusted publisher in the package's settings on npmjs.com: GitHub Actions, user `dkrutsko`, repository `directus-extensions`, workflow `publish.yml`, environment `publishing`, with `npm publish` among the allowed actions. npm drops a new trusted publisher which has not published within 2 days, so add it when the next release is ready.

## License

[MIT](LICENSE)
