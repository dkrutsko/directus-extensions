# directus-extension-inline-repeater

A Directus 11 interface extension, published on npm as `directus-extension-inline-repeater`. It adds the **Inline Repeater** interface (`inline-repeater`) for `json` fields: the stock Repeater with its rows edited in place. A row opens like an accordion and shows the stock form of its sub-fields, any number of rows at once. It stores exactly what the stock Repeater (`list`) stores and reads the same option keys, so a field changes between the two in either direction and loses nothing; everything else serves that, and the rule that nothing the user is working on ever jumps, closes or loses the focus by itself.

The rules which hold for every extension of this repository (independence, bundle hygiene, code style, releasing, the sandbox) are in the root `AGENTS.md`. This file only holds what is specific to this package; `CLAUDE.md` imports it.

## Commands

Run these in this folder, after `npm install` in the repository root:

```bash
npm run dev        # watch build, unminified
npm run check      # vue-tsc, plus tsc over the tests (tsconfig.test.json)
npm test           # vitest
npm run build      # dist/index.js
npm run validate   # directus-extension validate
```

`prepublishOnly` runs check, test, build and validate.

## Layout

| Path | What |
|---|---|
| `src/index.ts` | `defineInterface`. The id `inline-repeater` is stored in users' schemas: never rename it. |
| `src/interface.vue` | The list: it owns the keys of the rows, what is open, the order on screen, every change, the drag, the focus and what is reported to the item form. |
| `src/row.vue` | One row: the header (handle, toggle, mark, menu, remove) and the form. It owns nothing and reports every action to the list. |
| `src/options.vue` | The settings in Data Model: one stock form, described by `settings.ts`. |
| `src/rows.ts` | Framework-free: what a value is (`readValue`, `toStored`), the rows with their keys (`Listed`, `fitKeys`, `insertRow`, `removeRow`, `moveRow`, `replaceRow`), `sameValue`, `copyOf`, and the order on screen while rows are held (`heldOrder`). |
| `src/fields.ts` | Framework-free: the sub-field definitions and their labels (`readFields`), a new row (`newRow`), an edit laid over a row (`mergeEdit`), the template and the summary as text, the limit, the sort key. |
| `src/sort.ts` | Framework-free: the stable sort by one sub-field (`sortRows`, `compareValues`, `textOrder`). |
| `src/drag.ts` | Framework-free: the arithmetic of a drag (`landing`, `shifts`, `slot`, `scrollSpeed`). |
| `src/required.ts` | Framework-free: what is missing in a row (`isMissing`, `missingIn`), the errors for the item form (`rowErrors`, `foldErrors`). |
| `src/settings.ts` | Framework-free: the fields of the settings form and of the sub-field editor, and the way between what the form edits and what is stored (`toSettings`, `fromSettings`). |
| `src/nested-validation.ts` | The one place which touches the app's nested-validation context. |
| `src/texts.ts` | Framework-free: every text of the interface in English under the name a project translates it by, and the three places a text is looked up in (`textsFor`, `fill`). |
| `src/i18n.ts` | `useTexts`, the texts in the language of the user, and `useAppText` for the names of the field types; both read the app's `$t` without importing `vue-i18n`. |
| `src/preview.ts` | The SVG shown in the interface picker of Data Model. Our own drawing, in `--theme--primary`. |
| `tests/` | Vitest unit tests, one file for each framework-free file. |
| `sandbox/` | Browser tests which run against the sandbox Directus of the repository. |
| `demo/` | The definition of the demo in the sandbox. |
| `docs/images/` | The screenshots of the README, taken in the sandbox from the demo. |

## How it works

- **A row has a key, kept beside the value.** Stored rows have no id. The list keeps `keys`, where `keys[i]` belongs to the i-th stored element, and everything hangs on the key: what is open (`open`, a set of keys), the ids of the elements, the Vue key of the row. Every operation in `rows.ts` takes and returns the items and the keys together.
- **One watcher decides what a new value is.** It watches `props.value` and `props.primaryKey` together and runs before the component is drawn, so a list is judged with the primary key it came with (the page changes both in one go, and hands "+" for the key while it loads). If the value is what was written last (`written`), the keys it was written with are taken. If it holds the same data as before, nothing happens (the form clones all values whenever any field changes). Otherwise the value was replaced from outside (`afterOutside` in `rows.ts`): the keys are kept by position (`fitKeys`), and every row is closed.
- **What is open belongs to one item's list, and survives a save.** While the page loads an item again after a save, or loads another item, it hands each field its default value for a moment (`null`, or the rows of the default) before the loaded value; and the page, with its interfaces, stays mounted when the route goes from one item to another. So the state of a list which is replaced from outside is set aside (`aside`), for one value only, and taken back when the very same list (compared by value) returns to the same item (the primary key the list before it arrived with). A new item is the one exception: its first save leads to the page of the item it made, under that item's key, so the list of a new item (`+`) counts as the same item's when the same data arrives. Any other list starts closed, and so does the same list under the key of another saved item: rows of one item never open rows of another, not even when both hold the same data.
- **A change starts from `current()`,** which is what was written last until the form hands it back. Two changes in one tick (two interfaces of a row which report as they are mounted) therefore both count. `written` is dropped a tick later if the form never took it.
- **What the row's form reports is not a row.** The form gets the row as its values and as its initial values, so no sub-field shows the "edited" dot. A form field which reports its initial value makes the form drop the key (`app/src/components/v-form/components/form-field.vue:119-128`), so `mergeEdit` takes only the keys which differ from the row the form was drawn from and lays them over the row as it is now. That is also what keeps keys the definitions do not know. The same holds for the settings form (`fromSettings`).
- **Sorting.** With `sort`, `write` sorts the list before it emits it (`sortRows`: stable, numbers as numbers, text by `Intl.Collator` of the user's language with `numeric`, missing last). The order on screen is `shown`, which is only set while it differs from the stored order: `heldOrder` keeps the open rows in their slots and puts the others around them in stored order. Closing a row (`settle`) or the focus leaving the field (`onFocusOut`, which does not count the app's menu and dialog outlets) lets rows go to their places. A value from outside is shown as it is stored.
- **Dragging** is pointer events on the handle, which captures the pointer. The boxes of the rows are measured once, at the start; during the drag the dragged row follows the pointer by a transform set directly on its element, the others are pushed by transforms from `shifts`, and a placeholder (`.ir-gap`) shows `slot`. Nothing is laid out again, so the landing place cannot flicker. A frame loop scrolls the nearest scrolling ancestor near its edges. The value is written once, on drop. Escape is taken in the capture phase on the window, before the app's own shortcuts see it. `touch-action: none` is on the handle only, so a finger anywhere else on a row scrolls the page.
- **The focus is moved by hand** after add and duplicate (first control of the new form: `focusForm` looks in `.field > .interface` of this panel only), after remove (next toggle, else the previous, else the add button) and after a move. `later()` waits for the app's dialog, whose focus trap hands the focus back in a timer after it closes; the menu is told `no-focus-return` and the row hands the focus back to the menu button itself. After a move by keyboard the focus is put back in `nextTick`, so that a second Alt+Down finds it.
- **A reorder moves elements, and a moved frame is loaded again by the browser.** The editor of a WYSIWYG sub-field would be empty after its row moved. After every change of order the form of each open row which contains an `iframe` is therefore drawn anew (`redrawn`, the `:key` of the row's `v-form`). Forms without a frame are left alone.
- **Required sub-fields.** `isMissing` is the rule of the item form (`app/src/utils/validate-item.ts:56-70`): `null`, or no key and no default. A sub-field any of whose conditions sets `required`, to either value, is never counted (`requiredByCondition`): the form applies a matching condition's `required` over the field's (`app/src/utils/apply-conditions.ts:29-41`), and whether a condition matches cannot be worked out here, so a guess would contradict the asterisk the row's form shows. The labels of the errors count rows as they are shown (`places`), the paths as they are stored. The list computes all errors from the stored value (`rowErrors`), which goes into sub-fields whose interface is `inline-repeater`, so rows which are closed, and have no form in the page, count as well. It reports them through `nested-validation.ts` under the key of the field. A copy which is not editable, or has no errors, never reports, not even an empty list: the panes of a comparison report under the same key and would wipe the report of the field in the page.
- **A row provides a nested-validation context of its own to its form.** Vue provides per component, which is why a row is a component. A repeater inside a row therefore reports to the row and not to the item; the list ignores what an inner repeater reports (it has computed it already) and folds in what any other interface inside a row reports (`foldErrors`).
- **How rows open is the `expand` option** (`readExpand`): `all`, the default, is any number of rows with Expand All and Collapse All, which are drawn for two or more rows (`showAll`); `many` is the same without the two buttons; `one` is one row at a time (`single`). The line under the list (`.ir-bar`) is drawn while it holds the add button or the two buttons, so a field without them which is read-only, or at its limit, has no line at all.
- **One at a time.** Every way to open a row (`toggle`, `add`, `replace`, `duplicate`) calls `closeOthers` first, which empties `open`; in a sorted field the row which closed is then let go to its place (`settle`, or the `heldOrder` of `write`). A row which closes above the opened one takes its height away, so the opened row is pinned (`pin`): its header's place in the window is noted before anything changes, and on every frame while a panel of the field moves the nearest scrolling area is scrolled by as much as the header has moved, once straight after the page is drawn (rows of a sorted field change places at once) and then per frame. A new row has no header yet and is pinned where it first appears; `focusForm` puts the focus into it without scrolling while it is pinned, and the pin scrolls to the focused control when it ends. The wheel or a finger ends a pin. This is the one case where a row closes without being asked to, and it is what the option says.
- **Which rows are open when a list arrives is the `start` option** (`readStart`): `closed`, the default, `first` or `all`; with `expand` set to `one`, `all` counts as `first`. It is asked in one place only: `afterOutside` takes it as a function and calls it for a list of its own, where it returned no open row before, and never for a list which is back, so what the user opened and closed survives a save as it did. `startOpen` gives the keys, of row objects only. The rows are drawn open, without motion: a row which is mounted open does not run its transition. The settings show the start as it counts (`toSettings`), and leave `all` stored under `one`, so it is back when several rows open again.
- **The count** (`.ir-count`) stands in the line under the list of a field which has a limit and can be changed: "2 of 3", in `--theme--danger` at the limit and above it. A read-only field has none.
- **Texts.** Every text has a name in `texts.ts` and is read through `useTexts`: the project's translation under `inline-repeater.<name>`, else the app's own text where `app` names one which says the same, else English. The lookup is one computed value for the whole app. The list hands its `text` function to the rows, and `words.row` calls it, so the framework-free files stay as they are and name a row in the user's language. The settings form takes `text` and, for the names of the field types only, the app's `t`.
- **Sub-fields which are left out** (`droppedFields`: no key, or a key an earlier one has) are named by a `presentation-notice` above the list of sub-fields in the settings (`droppedText`, the field `dropped`). It stores nothing: `fromSettings` skips its key.
- **States.** `disabled` and `nonEditable` both take away the handle, the menu, remove and add, and nothing is emitted (`write` returns first). Rows still open, with a disabled form. Only `disabled` without `nonEditable` dims the rows, as the stock Repeater does (`app/src/interfaces/list/list.vue:241-245, 339-341`). In 11.17.4 `nonEditable` comes from the comparison views only; a read-only field, a form which is loading, a batch edit which is not activated and a user who may not update all arrive with `disabled` alone.
- **The settings** are a `v-form` whose field `fields` uses the stock `list` interface with our own definitions of the sub-field form (`subFieldForm`). The stock Repeater edits flat rows, which are the `meta` of a definition; `fromSettings` wraps them as `{ field, name, type, meta }`. Keys of a definition which the editor has no input for (`schema`, a hand-written `name`) travel through the editor under `$definition`, which the stock form keeps because it starts with `$`, and are taken out before anything is stored.

## Invariants: do not break

1. **Stored values and option keys are public API.** The field holds a JSON array of objects, or `null`, never `[]`. The id `inline-repeater` and the option keys `fields`, `template`, `addLabel`, `sort`, `limit`, `placeholder`, `confirmRemove`, `expand` and `start` keep their names and meanings, and so do the values of `expand` (`all`, `many`, `one`) and of `start` (`closed`, `first`, `all`). All but `confirmRemove`, `expand` and `start` are the keys of the stock Repeater (`app/src/interfaces/list/list.vue:23-41`), and `fields` is stored in its shape; keep them in step, so that a field moves between the two interfaces.
   The names of the texts in `texts.ts` and the places for values in them (`{row}`, `{count}`) are public API as well: they are the keys of the translations of every project which translates the interface. `tests/texts.test.ts` lists them and checks the table of the README against them.
2. **Never emit unless the user changed something.** Not on load, not when a row is opened, not while `disabled` or `nonEditable`. `mergeEdit` returns the same row when an interface reports the value it already has, and `update` then writes nothing.
3. **Keys a row has are kept.** No operation rebuilds a row from the definitions.
4. **What is open belongs to the row, and to the item.** Never index `open`, the focus or a form by position, and never carry what is open from one item's list to another's.
5. **Nothing falls through.** `inheritAttrs: false` on the list and on the settings form, and every prop the form passes is declared.
6. **The options and the value are untrusted.** Every option is read through `fields.ts`, which takes `unknown`. Text reaches the page only through text interpolation and the stock template renderer; nothing from the options or the value is put into a style, a URL or markup. A value which is not a list is never touched without a question.
7. **The app's nested-validation context is used only through `nested-validation.ts`.** It is an internal of the app. When it is not there, reporting does nothing and the rows are still marked.
8. **The framework-free files stay free of Vue, the DOM library and Directus.** `tsconfig.test.json` type-checks them without the DOM library. `fields.ts` imports `@directus/format-title`, which is plain JavaScript.
9. **Bundle hygiene.**
   - The root `AGENTS.md` has the rules. One dependency is bundled: `@directus/format-title` (MIT, about 2 KB minified), pinned to the version the app of 11.17.4 ships, so a label is exactly what the stock Repeater shows for the same key. `vue-i18n` is not imported: `src/i18n.ts` reads `$t` from the app. There is no drag, accordion or utility library, and none should be added.
   - The build ships a style block as it is written, comments included. The notes on the styles of `interface.vue` and `row.vue` therefore stand in a comment above the style block, and a template has no comments: that is 2 KB of the bundle.
   - `dist/index.js` is about 46 KB (15 KB gzipped), 4 KB of which are the texts. Report size changes.
10. **It is an app-only extension,** so the Marketplace can install it under the default `MARKETPLACE_TRUST`. Don't add API entries casually.
11. **Directus look.** Only `--theme--*` tokens for colours, and the form-input tokens for the box of a row. The few app variables which are not theme tokens (`--fast`, `--medium`, `--transition`, `--focus-ring-offset-invert`) are used with a fallback. Styles are scoped; class names other than the root's start with `ir-`. A selector for a part of a row goes through `> .ir-header`, because a row can contain rows.

## Code style

The root `AGENTS.md` has the style of the repository. In this package also:

- The unit tests cover the framework-free files. Everything in the `.vue` files has to be checked in a browser.
- Every text the user reads has a name in `texts.ts`; none is written into a template or a script. A text gets `app` only where the app's text says exactly the same. A new text gets a row in the table of the README, and a name once published is never renamed.

## Demo

`demo/demo.mjs` describes the demo in the sandbox (see `sandbox/README.md`, "Demos"): the singleton `demo_inline_repeater`, with the recipes of the README first, then the options, required sub-fields, a repeater inside a repeater and the states. A new or changed option gets a field there. `sandbox/demo.spec.ts` builds it and checks that every field draws its rows or its notice.

## Testing in a browser

`sandbox/inline-repeater.spec.ts` creates the collection `sandbox_inline_repeater`, and `sandbox_inline_repeater_parents` whose items point to it, and checks in Chromium that the built bundle loads and:

- an item opens with closed rows, summaries with their spaces, no form in the page, no field marked as edited and no attribute on the root element;
- a click, Enter and Space open and close rows, Up, Down, Home and End move between them, Tab passes the toggle, the menu and the remove button, and Expand All and Collapse All do what they say;
- typing in a row marks the item as changed, keeps the focus, and the saved list keeps unknown keys; the rows which were open are open after the save, and after a save of another field;
- a field whose default value is a list keeps its open row through a save as well (its value passes through the default's rows, not through `null`);
- after a change of route inside the app to another item with the very same rows, and by way of an item whose field is empty, no row is open;
- a new item with two rows typed and open is saved and stays: the address changes to the new key, both rows are still open, and nothing is marked as edited;
- Add opens a new row with the focus in its first control, in this field, while a row of another repeater is open;
- removing asks and names the row, Escape and Cancel keep it, and the focus moves to a neighbour; without the confirmation it is removed at once, what is open stays with its row, and the last removal stores `null`;
- a row is dragged with the mouse (gap, Escape, drop, the open row stays open) and with a finger (touch events in a page with a touch screen; the page does not scroll);
- Alt+Down and Alt+Up move the row, keep the focus and announce the position; the menu duplicates and moves;
- the form of an open row which holds a frame is drawn anew after a reorder, and no other;
- a sorted field keeps the open row in place while its sort value is edited, lets it go when it is closed or the focus leaves, and saves the sorted list;
- a missing required value is marked on the closed row and refuses the save with "Links → Row 4 → Service"; a repeater inside a repeater reports "Sections → Row 1 → Items → Row 3 → Label", once;
- a sub-field which a condition can make optional has no mark and does not refuse the save, while the row's form shows its asterisk as the condition says;
- in a sorted field the notice names a row which is held open by its place on screen ("Row 1"), and by its sorted place once it is closed ("Row 3");
- a read-only field and both panes of a comparison of revisions have no controls, open their rows, and the comparison does not wipe what the page reported;
- a value which is not a list shows the warning, on the page and in the drawer of a related item, and Add asks before it replaces it; elements which are not objects are shown, moved, removed and kept;
- no sub-fields, an empty list with its own text, the add label, the limit;
- a field with a limit shows "1 of 2" beside the add button in the colour of a note, and "2 of 2" in the colour of an error once it is full; a field without a limit and a read-only one show none;
- fields which start with the first row open, with all rows open (the element which is no row has none), and with all rows of one at a time (the first); nothing is marked as edited; what the user closes and opens is as it was after a save, and the start is back on another item and on this one opened again;
- a user who reads the app in German reads the project's translations (a name with a value in it, the menu, the count, the question, an option and a choice of the settings), the app's own texts where the project has none, and English otherwise;
- the settings name the sub-fields which are left out, above the list, and the notice follows the list as it is edited;
- with `expand` set to `many` there is no Expand All and no Collapse All, any number of rows still open, and at the limit the line under the list is gone;
- with `expand` set to `one` a click, Enter, Add and Duplicate each close the row which was open, and what was typed into it is kept; the row which is opened stays where it is in the window while a row above it closes, the page is not scrolled when the row which closes is below, and a new row stays in the window with the focus in it;
- the same in a sorted field: the row which closes goes to its sorted place at once, and the opened one keeps its place on screen and in the window;
- fifty rows open within a second, 390 pixels without sideways scrolling, a mirrored page;
- the same field under the stock Repeater before and after this interface wrote to it;
- the settings form shows every option in its order with a note under each, the short ones two to a line and the sub-fields last and full width, offers no "All Open" with "Single", opens a sub-field in the stock Repeater's drawer with the type named in words, and stores the stock shape.

Checked by hand in the sandbox for 1.0.0, in the light and the dark theme, with Playwright scripts which are not part of the repository:

- the whole demo form with rows open, keyboard focus on a toggle and on a menu button, hover, a row held in a drag, the menu, the remove dialog, the comparison of two revisions;
- the settings form, the drawer of a sub-field with its list of types, and the tile in the interface picker;
- in review 1, by the reviewer, with scripts of their own: the comparison of a content version with the main item ("Promote Version": both panes show the rows, which open, without controls, not dimmed, with disabled inputs; the version itself is editable); a user who may read the collection but not update it (the field arrives `disabled` without `nonEditable`, so the rows are dimmed and without controls, still open, and nothing is stored); a batch edit (dimmed and without an add button until the field is activated; a row added then is written to every selected item; no check of required sub-fields there);
- a user with an Arabic language: the page is mirrored, the app's strings are translated, a drag still works;
- an emulated tablet with a touch screen: a tap opens a row and the menu, a finger on the handle drags, a finger elsewhere on a row scrolls the page;
- `prefers-reduced-motion`: the panel opens without a transition;
- sub-fields on the stock WYSIWYG, tags, datetime and toggle interfaces, a hidden sub-field and one which a condition on the row shows; moving a row with a WYSIWYG editor by keyboard and by drag keeps the text of both editors.

Things which are easy to trip over:

- **Run only this package's specs with `npm run sandbox:test -- packages/inline-repeater/`.** In a checkout whose folder is named like the package, `-- inline-repeater/` matches every spec.
- **Every test starts from the same item:** a `beforeEach` patches it back. A second item (`still`) is never changed.
- **A spec cannot use the stock WYSIWYG interface.** In the sandbox its editor asks for a language file which is answered with a page, and throws `SyntaxError: Unexpected token '<'`, which fails any test. The test of the redrawn form puts a frame into a form by hand instead.
- **The key which saves is not heard everywhere.** Ctrl+S does nothing while the focus is in the sidebar, or in a dropdown which is still closing: a test waits for the menu to go, or puts the focus into the form first.
- **A touch which is sent in the instant the form appears is taken for scrolling.** The browser decides that off the main thread, from what was last painted. The test waits two frames first.
- **A row which is measured while it opens is measured too small.** `openRow` waits for the transition before a drag.
- **Opened at 390 pixels, the app lays its navigation and its sidebar over the form.** The test opens the item wide and makes the window narrow afterwards. At that width the app's own content area is one pixel wider than the window, on any page.
- **Right-to-left needs no user, but not the root element either:** the app writes the user's direction there again and again. `turn()` sets `dir` on `body`.

## Known gaps

- Only Directus 11.17.4 has been tested, and only in Chromium: not Firefox, Safari or a real touch device.
- Not tested with a screen reader. Roles, names and states were checked through the accessibility tree which Playwright reads.
- Collaborative editing, where a field is disabled while another user holds it, was not tried: the sandbox runs without websockets.
- **The check of required sub-fields only reaches a field which is drawn.** The report exists while the interface is mounted and is withdrawn when it goes. A field in a group which is closed, or hidden from the form, reports nothing, and the item is saved with a row which lacks a required value; opening the group refuses the save, closing it lets it through again. The stock Translations and many-to-many interfaces have the same limit; the interface cannot tell a group closing from the field leaving the form. The demo's group "Required sub-fields" starts closed and says so. The drawer of a batch edit provides no nested-validation context, so there is no check there at all.
- A sub-field whose conditions set `required` is left out of the check, whether the condition makes it required or optional (see "How it works"): its asterisk is the form's own, and nothing else says that a value is missing. `meta.validation` of a sub-field is not enforced at all: the app's validator and its rules are not available to extensions.
- The rows of a repeater inside a row are named in the notice by their place in the stored list, since the outer field cannot know how an inner sorted field shows them. For the rows of the field itself the label is the place on screen.
- The labels in the error notice are looked up by the step of the path (`app/src/composables/use-validation-error-details.ts:54-58`), so a sub-field whose key is a number, or two sub-fields with the same key and different names at two levels of nesting, can be named wrongly there. So can a row which a sorted field holds out of its stored place, when a row of a repeater inside it has the same stored index: one label is kept for both. A key with a dot in it splits the path.
- An interface other than this one which reports nested errors from inside a row is only heard while its row is open.
- A repeater inside the drawer of the stock Repeater, or inside a group, reports to the item under its own key, without the way to it.
- With one row open at a time, the opened row is only held in place while the area around it can still be scrolled: at the top of the page, or in a form shorter than the window, it moves up as the row above it closes. A new row is pinned where it first appears, so in a sorted field it can shift once, in the instant the closed row changes places.
- A drag which starts while a row is still opening measures that row too small; the gap is then drawn a few pixels short until the drop.
- The package ships no translations: a text which the app has no text for is English until the project translates it (README, "Translations"). The name and the description of the interface in the picker cannot be translated.
- A sub-field definition without a key, or with a key which was already used, is left out of the rows. The settings say so; the field in the item form does not.
- With `start` set to `first` or `all`, forms are drawn when the item opens. A sub-field whose interface reports a value of its own as soon as it is drawn then marks the item as edited on load, where otherwise it does when its row is opened. The stock input does not; other interfaces were not tried.
- A repeater inside a row applies its own `start` every time the outer row's form is drawn, so after a save of the item (see below) its rows are as its start says, not as the user left them.
- When the form goes from one item to another whose list has as many rows, the row components are kept, so rows which start open there may open with their transition. Not looked at.
- A list which a revision or another user's change puts in place of the one being shown starts with all rows closed.
- **A repeater inside a row loses its open rows with every save of the item.** The outer row comes back open, but its form is taken down for a moment while the item reloads, and the inner repeater is built anew with nothing remembered. The data is saved correctly and nothing is marked as edited. To keep them, the inner field would have to keep what is open under the key of the outer row, which outlives the save.
- The rows typed into a new item stay open through its first save because a new item's list counts as the list of whichever item arrives next with the same data. Leaving a new item for an existing one which happens to hold exactly the same rows would therefore open the same rows there. Not tried; the app asks before it leaves a form with changes.
- After a save the forms of the open rows are drawn anew by the reload, so the cursor is not where it was.
