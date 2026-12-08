# directus-extension-json-relations

A Directus 11 bundle, published on npm as `directus-extension-json-relations`. It adds the **Builder (JSON)** interface (`list-json-relations`) for `json` fields, which links a field to items of one or more collections and keeps the links as a JSON list on the item itself, and the **Builder (JSON)** display (`json-relations-labels`), which draws their labels in tables. The shown name stands beside the stock Builder (M2A); the package and the ids keep "relations", which is what it is (`docs/design.md`, "The name"). There is no junction collection, no Directus relation and no API entry.

The rules which hold for every extension of this repository (independence, bundle hygiene, code style, releasing, the sandbox) are in the root `AGENTS.md`. This file only holds what is specific to this package; `CLAUDE.md` imports it.

## Layout

| Path | What |
|---|---|
| `src/interface.ts`, `src/display.ts` | The two entries of the bundle. Their ids are stored in users' schemas: never rename them. |
| `src/shared/` | Everything which decides something, without Vue, DOM or Directus, so the tests run it in Node. `value.ts` is the stored value and every change to it, `options.ts` reads the stored options into a tree of places, `filters.ts` fills placeholders and builds the filters of the pickers, `through.ts` says which fields of a collection list items and reads their keys, also page by page, `labels.ts` is templates and the prefix, `loader.ts` asks for items together, once for what is already on its way, and again when a request fails, `paging.ts` is pages and where a dragged row lands, `system.ts` is paths and which answers of the API are a refusal, `option-fields.ts` is the options forms as data and the operations on the stored tree, `object.ts` is the one check every reader of stored JSON begins with. |
| `src/app/` | What needs the app: `items.ts` (the one loader, and what the stores know of a collection), `use-labels.ts` (the items behind what is drawn), `use-picking.ts` (the pickers, one for each step of a place under another), `use-reorder.ts` and `drag-handle.vue` (moving a row by its handle, and keeping the focus on a handle the keys moved, for the field and for the Collections tree alike), `i18n.ts` (the app's own texts). |
| `src/interface.vue` | The field: the list, the pickers, the drawers, reordering. It draws and opens; it decides nothing. |
| `src/options.vue` | The options: the tree of Collections, which is built there row by row, a drawer with a stock `v-form` for each place, and a stock `v-form` for the other options. |
| `src/display.vue` | The chips of the display. |
| `tests/` | Vitest unit tests of `src/shared`, and `bundle.test.ts`, the guards of the styles and of the built bundle. |
| `sandbox/` | Browser tests against the sandbox Directus. `json-relations-support.ts` makes their collections. `json-relations-limit.spec.ts` needs a server which is started with `QUERY_LIMIT_MAX=25`, says how in its head, and is skipped without one. |
| `demo/demo.mjs` | The demo: teams, people, duties, and a field for each set-up. |
| `docs/format.md` | The stored value, for those who read it from outside. `docs/design.md`: why it is built this way, and the known gaps. |

## How it works

- **Collections is a tree of places.** A place is a collection, or under another place a field of it which lists items (a One to Many, a Many to Many, and a Many to Any or a field of this interface once for each collection it lists; `through.ts`). `options.ts` reads the stored rows into `Place`s with the relations and the fields of the project, which say what each field lists. A field of this interface is found by its interface id, and what it lists by `collectionsIn`, which reads its stored rows as they are and never as places: two such fields can nest through each other. An entry belongs to the place it was picked at: `placeOf` finds it by the entry's collection and its `via`, the items it was picked through with the field of each which lists the next. `via` is how the code reads an entry: stored, the steps and the item are one list, `item` (`readEntry` and `written` in `value.ts`).
- **The value is edited as it is stored.** `listOf` hands out the stored entries untouched, and every change in `value.ts` copies the list and touches only the entry it is about. That is what keeps unknown keys, unreadable entries and entries without a place. `readEntry` interprets an entry for drawing; it is never written back.
- **It is written from behaviour.** The component does what the stock relational interfaces do for a user and is not derived from their code (root rule 2). It draws with the components the app registers globally: `drawer-collection`, `drawer-item`, `render-template`, `v-form`, `v-list`, `v-menu`.
- **Labels are loaded by the field.** `app/items.ts` holds one loader for the interface and the display. What is asked for within 20 ms becomes one request for each collection, `filter[<key>][_in]`, at most 100 keys in one, and fewer where the server returns fewer rows for one request (`QUERY_LIMIT_MAX`): it cuts the answer short without a word. What is asked for again while it is on its way waits for the same answer. An answer is good for 30 seconds; what the field itself changes is forgotten at once. An item is drawn with the template of its place, so `use-labels.ts` takes the template with each item.
- **`drawer-item` saves nothing.** It hands back the edits. The field sends them to the API when the drawer is confirmed, and reopens the drawer with the same edits when the API refuses them.
- **Picking at a place under another is a picker for each step** (`step` in `app/use-picking.ts`). The first takes one item of the collection. Each later one asks the item before it for the keys its field lists, page by page where the server sets a limit, and offers those; the last takes the entries. The pickers are mounted side by side for a moment, so one slides out while the next slides in.
- **The options are a component,** because the tree has to know at each place what the place above it is, a row of Edit Fields is stored in the shape of a Directus field, and Prefix needs the extra fields as they are right now. `shared/option-fields.ts` has the reasons with their lines.

## Invariants: do not break

1. **The ids, the option keys and the stored format are public API.** The ids `list-json-relations` and `json-relations-labels`; the keys in `OPTION_KEYS` of `shared/option-fields.ts`; the keys of a place (`collection`, `field`, `selectable`, `template`, `filter`, `fields`, `children`; under another place, `collection` is the collection which `field` lists) and of the display (`format`, `limit`); and the value as `docs/format.md` describes it: an entry's `item` is the whole way to the linked item as one list, the item itself last. Add keys; never rename one or change what one means.
2. **`relational` stays false.** The Repeater offers its rows only interfaces which are not relational, and working inside a Repeater is a requirement. A browser test checks it.
3. **Empty is `null`.** The field never emits `[]`: a required field is one which is not `null`, in the app and in the API alike (`docs/design.md`).
4. **Nothing is dropped silently.** An entry which cannot be read, whose item is gone or which the options no longer have a place for stays until a user removes it, and a key this version does not know stays through every edit.
5. **An entry's key is text** when the field writes it, whatever the type of the primary key.
6. **A place is there once:** a collection once at the top, a field once under its place. The options form offers nothing a second time, and `readOptions` takes the first of two.
7. **One request for each collection,** for a page of a field and for a page of a table. Never one for each entry or each row. Three browser tests count the requests.
8. **It is an app-only bundle,** so the Marketplace can install it under the default `MARKETPLACE_TRUST`. `check` and `normalize` in `shared/value.ts` are there for a hook which guards writes, and are not one: adding an API entry is a decision for the maintainer.
9. **A drawer is mounted closed, opened a tick later, and left mounted when it closes.** Mounted open it appears without the slide of the app's drawers, and unmounted to close it, it goes without one. A browser test counts the slides.
10. **Only the key of an item reaches the stock item drawer.** The drawer puts the key of an item of a system collection into the path of its request as it is. A value is written by one person and opened by another, so an entry opens only when the API returned an item with exactly its key, and never with a key which `openable` in `shared/system.ts` refuses. For the same reason nothing is asked of a collection which the project does not have (`use-labels.ts`): the name of a collection in a value becomes the path of a request.
11. **The options form is a plain list,** like the options of a stock interface: no sections to open. A note is one short line, and the two fields of a row both have one or neither, or the row is uneven. A unit test checks both.
12. **No comment in a style block.** The build keeps it in the bundle, which every Data Studio page loads. `tests/bundle.test.ts` checks it, and that the styles name no colour but the tokens of the theme.

## Demo

`demo/demo.mjs` is the definition and `sandbox/demo.spec.ts` its smoke test. A new or changed option gets a field there, or is added to one. The four collections are made anew each time, so an entry names an item by the number of its place in `TEAM_LIST`, `PEOPLE_LIST` or `DUTY_LIST`.

## Known gaps

`docs/design.md` and the README list what a field without a relation gives up: no referential integrity, nothing enforced on the server, linked items saved at once, no querying through the field, permissions of the linked collections, and no nesting of a Repeater. Beside those:

- Only Directus 11.17.4 has been tested, and the suite runs in Chromium. The browser tests of this package were also run in Firefox and in WebKit (`npx playwright test json-relations/ --browser=firefox` in `sandbox/`, with those browsers installed), and pass there but for two things which are the tests' own. WebKit logs the app's own request for the revisions as an error when a reload cancels it, which fails a test that loads an item twice. And in both, the check that rows glide while a row of the Collections tree is dragged counts none now and then; the same drags repeated by a script, three dozen in each browser, glide every time, and what in the test differs was not found. Touch devices have not been tried; reordering uses pointer events and should be checked there.
- A display inside a template of another collection, and in layouts other than the table, has not been tried.
- A Many to Many which is a Files field, and a field of translations, list items by the rules of `through.ts` and have not been tried as places.
- Two browser tests run as users who are no administrators (`sandbox/json-relations-permissions.spec.ts`): one reads a linked collection and not another, the other picks through a One to Many, a Many to Any and a field of this interface, and is not offered what lies behind a junction which is not theirs. Permissions on single fields, and on items by a rule, have not been tried.
- `app/use-labels.ts`, `app/use-picking.ts` and `app/use-reorder.ts` have no unit tests: what they decide is in `src/shared`, and the browser tests run them.
- A template which shows a field through its display gets the fields that display asks for (`fieldsFor` in `app/items.ts`). Templates with files and translations have not been tried, and of the system collections only the users are in a browser test.
- Very many keys in one picker: `docs/design.md` has the numbers which were measured.
