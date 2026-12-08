# directus-extension-json-relations

A Directus 11 bundle, published on npm as `directus-extension-json-relations`. It adds the **Relations (JSON)** interface (`list-json-relations`) for `json` fields, which links a field to items of one or more collections and keeps the links as a JSON list on the item itself, and the **Relations (JSON)** display (`json-relations-labels`), which draws their labels in tables. There is no junction collection, no Directus relation and no API entry.

The rules which hold for every extension of this repository (independence, bundle hygiene, code style, releasing, the sandbox) are in the root `AGENTS.md`. This file only holds what is specific to this package; `CLAUDE.md` imports it.

## Layout

| Path | What |
|---|---|
| `src/interface.ts`, `src/display.ts` | The two entries of the bundle. Their ids are stored in users' schemas: never rename them. |
| `src/shared/` | Everything which decides something, without Vue, DOM or Directus, so the tests run it in Node. `value.ts` is the stored value and every change to it, `options.ts` reads the stored options, `filters.ts` fills placeholders and builds the filters of the pickers, `through.ts` reads what belongs to an item picked through, `labels.ts` is templates and the prefix, `loader.ts` asks for items together, `paging.ts` is pages and where a dragged row lands, `system.ts` is paths, `option-fields.ts` is the options form as data. |
| `src/app/` | What needs the app: `items.ts` (the one loader, and what the stores know of a collection), `use-labels.ts` (the items behind what is drawn), `i18n.ts` (the app's own texts). |
| `src/interface.vue` | The field: the list, the pickers, the drawers, reordering. It draws and opens; it decides nothing. |
| `src/options.vue` | The options: a stock `v-form` over `shared/option-fields.ts`. |
| `src/display.vue` | The chips of the display. |
| `tests/` | Vitest unit tests of `src/shared`, and `bundle.test.ts`, the guards of the styles and of the built bundle. |
| `sandbox/` | Browser tests against the sandbox Directus. `json-relations-support.ts` makes their collections. |
| `demo/demo.mjs` | The demo: teams, people, and a field for each set-up. |
| `docs/format.md` | The stored value, for those who read it from outside. `docs/design.md`: why it is built this way, and the known gaps. |

## How it works

- **The value is edited as it is stored.** `listOf` hands out the stored entries untouched, and every change in `value.ts` copies the list and touches only the entry it is about. That is what keeps unknown keys, unreadable entries and entries of collections which are no longer allowed. `readEntry` interprets an entry for drawing; it is never written back.
- **It is written from behaviour.** The component does what the stock relational interfaces do for a user and is not derived from their code (root rule 2). It draws with the components the app registers globally: `drawer-collection`, `drawer-item`, `render-template`, `v-form`, `v-list`, `v-menu`.
- **Labels are loaded by the field.** `app/items.ts` holds one loader for the interface and the display. What is asked for within 20 ms becomes one request for each collection, `filter[<key>][_in]`, at most 100 keys in one. An answer is good for 30 seconds; what the field itself changes is forgotten at once.
- **`drawer-item` saves nothing.** It hands back the edits. The field sends them to the API when the drawer is confirmed, and reopens the drawer with the same edits when the API refuses them.
- **Picking through is two pickers.** The first takes one item of the through collection. Then `through.ts` says which fields of that item list the keys, the item is asked for them, and the second picker is filtered to those keys, to the Through Filter, or both. The second opens only after the first has closed itself: see `pickerClosed`.
- **The options are a component,** because a row of Edit Fields is stored in the shape of a Directus field and Prefix needs the current rows. `shared/option-fields.ts` has the reasons with their lines.

## Invariants: do not break

1. **The ids, the option keys and the stored format are public API.** The ids `list-json-relations` and `json-relations-labels`; the keys in `OPTION_KEYS` of `shared/option-fields.ts`, the keys of a row of Collection Settings (`collection`, `template`, `filter`, `direct`, `through`, `throughField`, `throughFilter`) and of the display (`format`, `limit`); and the value as `docs/format.md` describes it. Add keys; never rename one or change what one means.
2. **`relational` stays false.** The Repeater offers its rows only interfaces which are not relational, and working inside a Repeater is a requirement. A browser test checks it.
3. **Empty is `null`.** The field never emits `[]`: a required field is one which is not `null`, in the app and in the API alike (`docs/design.md`).
4. **Nothing is dropped silently.** An entry which cannot be read, whose item is gone or whose collection is no longer allowed stays until a user removes it, and a key this version does not know stays through every edit.
5. **An entry's key is text** when the field writes it, whatever the type of the primary key.
6. **One request for each collection,** for a page of a field and for a page of a table. Never one for each entry or each row. Two browser tests count the requests.
7. **It is an app-only bundle,** so the Marketplace can install it under the default `MARKETPLACE_TRUST`. `check` and `normalize` in `shared/value.ts` are there for a hook which guards writes, and are not one: adding an API entry is a decision for the maintainer.
8. **A picker is mounted only while it is open.** One which stays mounted keeps the focus after it closes, and the app's save shortcut then does nothing.
9. **Only the key of an item reaches the stock item drawer.** The drawer puts the key of an item of a system collection into the path of its request as it is. A value is written by one person and opened by another, so an entry opens only when the API returned an item with exactly its key, and never with a key which `openable` in `shared/system.ts` refuses. For the same reason nothing is asked of a collection which the project does not have (`use-labels.ts`): the name of a collection in a value becomes the path of a request.
10. **No comment in a style block.** The build keeps it in the bundle, which every Data Studio page loads. `tests/bundle.test.ts` checks it, and that the styles name no colour but the tokens of the theme.

## Demo

`demo/demo.mjs` is the definition and `sandbox/demo.spec.ts` its smoke test. A new or changed option gets a field there, or is added to one. The three collections are made anew each time, so an entry names an item by the number of its place in `TEAM_LIST` or `PEOPLE_LIST`.

## Known gaps

`docs/design.md` and the README list what a field without a relation gives up: no referential integrity, nothing enforced on the server, linked items saved at once, no querying through the field, permissions of the linked collections, and one collection to pick through for each collection. Beside those:

- Only Directus 11.17.4 has been tested, in Chromium. Firefox, WebKit and touch devices have not been tried; reordering uses pointer events and should be checked there.
- A display inside a template of another collection, and in layouts other than the table, has not been tried.
- A template which shows a field through its display gets the fields that display asks for (`fieldsFor` in `app/items.ts`). Templates with files and translations have not been tried.
