# directus-extension-tour

A Directus 11 interface extension, published on npm as `directus-extension-tour`. It adds the **Tour** interface (`tour`), a presentation field: a field without data which draws one button in the item form. A click walks the user through the steps listed in the options of the field. Each step points at a field of the form, or at anything else on the page, with a title and a text; the page is dimmed, the part in question is cut out of the dimming and stays usable, and a box beside it carries the text, the progress and Back and Next. It exists for forms which need explaining to the people who fill them in.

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
| `src/index.ts` | `defineInterface` and the options, as a function of the collection so that a step can choose its field from a list. The id `tour` is stored in users' schemas: never rename it. |
| `src/tour.ts` | Framework-free: the options and the steps (`readOptions`, `readSteps`, `readStep`), the texts which are put together (`progressText`, `announcement`), what a key means (`arrowMove`, `usesArrows`), where Back leads (`stepBefore`), and what is remembered (`hashOf`, `storageKey`, `storagePrefix`, `wasSeen`, `markSeen`). |
| `src/placement.ts` | Framework-free: the geometry. The cut-out of a target (`cutOut`, `visiblePart`, `intersect`), the outline of the dimming (`holePath`), the way from one cut-out to the next (`mix`) and where the box goes (`place`). |
| `src/dom.ts` | What the tour reads from the page: the target of a step (`findField`, `findSelector`), what clips it (`clippersOf`), what can take the focus (`focusablesIn`), the app's open dialogs and where the layer lives among them (`openDialogs`, `isEntering`, `dialogsInMotion`, `hostOf`), and whether a menu is open (`menuIsOpen`). It needs a browser. |
| `src/interface.vue` | The component: the button, the state of a running tour, the layer with the dimming and the box, the keys, the focus, and all styles. |
| `src/i18n.ts` | `useAppText`, which reads the app's `$t` for Back, Next and Done without importing `vue-i18n`. |
| `src/preview.ts` | The SVG shown in the interface picker of Data Model. Our own drawing, in `--theme--primary`. |
| `tests/` | Vitest unit tests of `src/tour.ts` and `src/placement.ts`. |
| `sandbox/` | Browser tests which run against the sandbox Directus of the repository. |
| `demo/` | The definition of the demo in the sandbox. |
| `docs/images/` | The screenshots of the README, taken in the sandbox from the demo. |

## How it works

- **A presentation field, not a group.** It is declared like the stock Notice and Divider (`types: ['alias']`, `localTypes: ['presentation']`, `hideLabel`, `hideLoader`, `autoKey`; `app/src/interfaces/presentation-notice/index.ts:11-16`). It holds no fields and passes no values on, so batch edits, comparisons and collaborative editing of other fields are none of its business. It never emits.
- **Options are worked out once, in `readOptions`.** The component passes its props as they are. A step is dropped when it is no object or has no text and no target; a field wins over a selector; a side or an alignment which is not known is the default; `forceClick` is dropped from a step without a target, since there is nothing to click. For the icon, `undefined` (never set) is the default and `null` (cleared in the icon picker) is no icon.
- **A running tour works on a copy of the steps,** taken at the start (`tour`). The form hands every interface new option objects whenever it works out its fields again, for example when a condition applies, and a tour must not start over for that.
- **A field is found by what the form writes on its wrapper:** `data-field` and `data-collection` (`app/src/components/v-form/components/form-field.vue:200-204`). `findField` starts at the innermost form (`.v-form`, `app/src/components/v-form/v-form.vue:451`) around the Tour field and goes outwards to the outermost: a group draws its fields with a form of its own, nested in the form it is in. It never leaves that form, and a drawer is drawn in another part of the document, so the fields of the page and of a drawer are never mixed up. A selector is looked up in the whole document, inside a `try`.
- **A target which is not there is waited for, then skipped** (`go`, `waitFor`). One deadline of 500ms holds for the whole move: the first candidate gets the wait, which is long enough for a drawer to open, and the steps after it are only looked at once. Forwards the tour ends when nothing is left; backwards it stays where it is.
- **The dimming is one element with a clip path.** `holePath` gives the outline of the window with the cut-out as a second outline, and `clip-path: path(evenodd, ...)` makes that a hole in what is drawn and in what takes the pointer. So the target is used as if the layer were not there, and everything else is covered. Nothing is written onto the target or its ancestors.
- **The cut-out is clipped like the target.** `clippersOf` lists the ancestors which scroll or hide their overflow; the cut-out is the target, grown by `PADDING`, cut by each of them and by the window. A field which is half scrolled under the header of the page has a hole only where it shows. When nothing shows, there is no hole and the box waits in the middle.
- **One measurement per frame** (`follow`, `measure`) for as long as a tour runs. It follows scrolling of any ancestor, resizing, a drawer sliding in and layout changes with one mechanism, and writes to the page only when a number changed. Between two targets the cut-out glides for 200ms (`mix`), unless the user asks for less motion.
- **A target which is not in full view is scrolled into view once, when its step is shown** (`bringIntoView`, the browser's `scrollIntoView`, at once). After that the user scrolls, and the tour only follows. A target which lies partly in a part of the page that does not scroll, such as the closed sidebar beyond the edge of the window, stays where it is, and the hole shows the strip which shows.
- **The layer lives where the focus is allowed.** Every dialog and drawer of the app traps the focus and swallows clicks outside itself (`app/src/components/v-dialog.vue:85-106`), so a box outside the open drawer could not be used. `hostOf` returns the topmost open dialog container of `#dialog-outlet`, or `body`, and the layer is teleported there; `measure` moves it when a dialog opens or closes. Its z-index is 599, one under the app's menus (600), so a dropdown or a date picker which the highlighted field opens is above the dimming and can be used.
- **The layer keeps out of a dialog which is still coming in.** The app's dialog transition is not scoped (`app/src/components/transition/dialog.vue:10-55`): it fades the container in from nothing and moves every child but the dialog's own overlay sideways. So while the topmost dialog is entering, `hostOf` returns `body`, where the layer lies over the drawer (599 against 500) and dims it steadily; when the classes of the transition are gone the layer moves in, and nothing changes to the eye. For the same reason the layer fades in only while it is new (`tour-fresh`, taken off at `animationend`): an element which is moved in the page starts its CSS animations again.
- **A dialog which is not the tour's pauses the tour** (`isOurs`, `pause`, `resume` in `interface.vue`). A dialog or drawer is the tour's when it holds the Tour field or the target of the step which is shown; for a step without a target, also when it held the target of an earlier step of this run (`visited`), so a closing word can follow a step in a drawer. Any other open dialog (a question of the app, a drawer the user opened from the highlighted field) pauses: the layer is not rendered, the listeners return at once, the step is kept. When it is gone, `resume` shows the step again through `go`, so a target which went meanwhile is skipped as ever. The check is not made while a step is being looked for (`moving`), and a click on a step which waits for one sets `moving` at once: the drawer that click opens is where the tour is going. A tour which starts by itself under such a dialog starts paused and shows its first step when the dialog is gone.
- **The focus is given when the app's dialogs have settled** (`settled`, `dialogsInMotion`): a drawer which is coming in keeps the focus from the box until the layer is in it, and a dialog which closes hands the focus back to where it was a moment after it began to close. When a tour ends and its button is behind an open drawer, the first control of that drawer gets the focus (`focusAfter`).
- **Back leads to the nearest earlier step which can be shown now** (`stepBefore`, worked out once when a step is shown, without waiting): a step for the middle of the window always can, one with a target only while the target is in the page. A step with `preventBack` is a point of no return for everything before it, also while it cannot be shown itself. Without such a step there is no Back and the back arrow does nothing.
- **A text which is longer than its box scrolls inside it.** The box is never taller than the window less its margins (the stylesheet), and a docked box never taller than the room beside its target (`maxHeight` from `place`, at least `DOCKED_MIN`). `measure` notes whether the text overflows (`scrolls`); only then is it a tab stop (`tabindex="0"`, a region named "Text of the step"), and while it has the focus the arrow keys are left to it, so every key which scrolls, scrolls.
- **Keys are heard on `window`, in the capture phase,** before the page: the app's shortcuts listen on `body` (`packages/composables/src/use-shortcut.ts:21`), where Escape would also close the drawer the tour is in. Escape, Tab and the two arrows are stopped there; everything else passes. While a menu of the app is open (`menuIsOpen`) all keys pass.
- **Tab is ours.** `cycle` goes through what `focusablesIn` finds in the box (Close, the text while it scrolls, Back, Next) and then in the target, and wraps. The focus trap of a drawer never sees the key.
- **Click to continue is one listener on `window`, in the capture phase,** which looks at the step that is shown. It hears a click before a control inside the target can stop it, does not touch it, and moves the tour in a timeout, after the click has done what it does. There is nothing to remove from the target afterwards, because nothing was put on it.
- **One tour per window** is module state (`endRunning` in the plain `<script>` block of `interface.vue`): starting a tour ends the one which is running, whichever field it belongs to.
- **Seen is one entry in local storage,** `directus-extension-tour:<user>:<collection>:<field>:<hash>`, written when a tour which showed at least one step ends, however it ends, the field going away included. Older entries of the same tour are removed then. Every access is in a `try`; storage which is blocked means "not seen".
- **Starting by itself happens once per mount** (`startByItself`): when the option is on, the form is not loading, it is no batch edit and no comparison, no other tour runs, and the tour was not seen. Under a dialog of the app it starts paused (see above).

## Invariants: do not break

1. **Stored names are public API.** The id `tour`; the option keys `steps`, `buttonLabel`, `buttonIcon`, `autoStart`; the keys of a step `field`, `element`, `title`, `description`, `side`, `align`, `forceClick`, `preventBack`; the values of `side` (`auto`, `top`, `bottom`, `start`, `end`) and `align` (`start`, `center`, `end`). The format of the key in local storage is not stored in anybody's schema, but changing it shows every tour which starts by itself once more.
2. **The interface never emits a value,** and the field has no column. A tour leaves the item as it was.
3. **Nothing of the page is changed.** The tour adds one element, the layer, and removes it when it ends or the field goes away. It sets no class, attribute, style or listener on any element of the app; its two listeners are on `window`. The only things it moves are the scroll position, once per step, and the focus.
4. **The options are untrusted.** Titles and texts reach the page through `v-text` only. A selector goes to `querySelectorAll` inside a `try` and nowhere else. The icon name goes to `v-icon` as it is. Nothing of the options reaches a style or a URL: the clip path is built from numbers alone, which the unit test of `holePath` holds to.
5. **Nothing throws on any stored options.** `readOptions` takes `unknown` for every key; its tests list the shapes.
6. **`tour.ts` and `placement.ts` stay free of Vue, the DOM library and Directus.** `tsconfig.test.json` type-checks them without the DOM library.
7. **Bundle hygiene.**
   - The root `AGENTS.md` has the rules. There are no dependencies to bundle, and none should be added: no tour library, no positioning library, no focus trap. `vue-i18n` is not imported: `src/i18n.ts` reads `$t` from the app.
   - `dist/index.js` is about 27 KB: some 4 KB of styles, 5 KB of option definitions with their notes, the rest the component and its logic. Report size changes.
8. **It is an app-only extension,** so the Marketplace can install it under the default `MARKETPLACE_TRUST`. Remembering "seen" in the database would need an API entry or a field on users; that is why it is in the browser.
9. **Directus look.** Only `--theme--*` tokens for colours, with one exception: the dimming is `--overlay-color`, the variable of the app's own overlays (`app/src/components/v-overlay.vue:66`), which follows the light and the dark theme. Directus 11.17.4 has no `--theme--` token for an overlay. It has a fallback, the light theme's value. The box has the look of the app's menus (`--theme--popover--menu--*`), the buttons are `v-button`, the notice is `v-notice`. Styles are scoped; class names other than the root's start with `tour-`.
10. **The tour never covers a dialog of the app which is not its own,** and never draws inside a dialog which is still coming in. Both were defects once; the tests of the "Unsaved Changes" question, of a drawer opened by the user, of a start under a dialog and of the steady dimming hold them.
11. **`NARROW` and `MARGIN` of `placement.ts` are repeated in the stylesheet** of `interface.vue` (`@media (width < 600px)`, `100% - 32px`), since a media query cannot read a variable. Change them together.

## Code style

The root `AGENTS.md` has the style of the repository. In this package also:

- The unit tests cover `tour.ts` and `placement.ts`. Everything in `dom.ts` and `interface.vue` has to be checked in a browser.
- Back, Next and Done are the app's strings (`back`, `next`, `done`), and so are the names of options and choices where one says exactly the same (`$t:title`, `$t:description`, `$t:field`, `$t:automatic`, `$t:top`, `$t:bottom`, `$t:start`, `$t:end`, `$t:center`). The app has no string for "Close". Everything else is plain English.
- Reliance on the markup of the app is kept in `dom.ts`, each with its citation: `.v-form`, `data-field`, `data-collection`, `#dialog-outlet`, `.dialog-enter-active`, `.dialog-enter-from`, `.dialog-leave-active`, `#menu-outlet .v-menu-popper`.

## Demo

`demo/demo.mjs` describes the demo in the sandbox (see `sandbox/README.md`, "Demos"): the singleton `demo_tour`, a form of a book whose fields are in the first group, with Tour fields in four groups (recipes, sides and alignment, clicks and skipped steps, the button), and under it the singleton `demo_tour_welcome`, whose tour starts by itself. The tours of all groups point at the fields of the first group, which is open. A new or changed option gets a field there. The note under a Tour field lists what each step points at instead of the count of steps (`brief`). `sandbox/demo.spec.ts` builds the demo and checks that every Tour field draws its button, or the notice of a tour without steps; the tour which starts by itself runs during that check and does not get in its way, since it changes nothing in the form.

## Testing in a browser

`sandbox/tour.spec.ts` creates the collections `sandbox_tour`, `sandbox_tour_parts` (a related item, opened in a drawer through a many-to-one field, with a Tour field of its own and a field `title` like the page), `sandbox_tour_auto` (a tour which starts by itself) and `sandbox_tour_books` with `sandbox_tour_books_translations` and `sandbox_tour_languages` (translations, and a relation of the collection to itself), and checks in Chromium that the built bundle loads and:

- the button has the label and the icon of the options, a tour without steps or with options of the wrong type draws the notice, and nothing of a tour is in the page before one starts;
- a click dims the page with a hole around the first field, found the way a pointer finds it, the box shows title, text and progress with the focus on Next, a click on the dimming does nothing, and the field in the hole can be typed into;
- Next, Back, the arrow keys and Enter move one step, Done ends the tour and the focus is back on the button; Escape and the close button end it at once; a whole tour writes nothing to the item;
- steps whose target is hidden by a condition, in a closed group, matched by nothing, no valid selector or no field are skipped in both directions, with the progress counting them, and a tour with no target at all ends by itself;
- a step without a target is in the middle of the window without a hole;
- click to continue moves on at a click on the pencil of the stock many-to-one, which keeps its click to itself, into the drawer that click opens, where the layer then lives; and at a click on a switch which brings a field into the form through a condition;
- no going back hides Back and stops the arrow; a tour whose first step has no target opens on its second without a Back, and the back arrow does nothing there;
- the app's "Unsaved Changes" question during a tour is not covered (both its buttons take the pointer), "Keep Editing" brings the tour back on its step with the focus on Next, "Discard Changes" leaves the page and the tour; a drawer which the user opens from the highlighted field on an ordinary step pauses the tour until it is closed; a tour which starts by itself does not show for a moment under the app's dialog about the owner of the project, and starts when that is answered;
- while a drawer which the tour leads into slides in, the layer is in the page on every frame, never see-through and never shifted, first in `body` and then in the drawer; after the closing step in the drawer the focus is in the drawer;
- a text of sixty lines scrolls in the box, is a named tab stop, and End, Home, Page Down, Page Up and the arrows scroll it without moving the tour, while a text which fits is no tab stop; at 375px the docked box with that text stays clear of the field;
- the comparison of revisions draws nothing for a Tour field and starts nothing, with and without "Show Differences Only";
- a target out of sight is scrolled into view and the hole follows scrolling and a change of the window; a target which lies partly beyond the edge of the window is highlighted where it shows, and the page is not pulled sideways; the hole ends where the page cuts the target off; a target which arrives a quarter of a second late is waited for, and one which arrives much later is skipped;
- a tour in a drawer points at the drawer's field of the same key, its box can be clicked and tabbed, and Escape ends the tour and not the drawer; the same in a drawer of the page's own collection (a relation of a collection to itself); with translations, whose form is inside the form of the item, the tour of the item and the tour of the translation each point at their own field `title`;
- Tab stays within the box and the field, the arrows are left to a text field, and the app's focus ring is on the focused button;
- starting a second tour ends the first;
- a tour which starts by itself starts once, stays away after Done and after Escape, starts again after a step was renamed, keeps one entry in local storage, and with storage blocked still starts and logs nothing;
- a batch edit has no button; leaving the page during a tour takes it away and gives the keys back;
- markup in a title is text; sides and alignments; right to left the box mirrors and the left arrow goes on; at 375px the box is docked clear of the field; a German user gets the app's words; with reduced motion nothing glides;
- a menu opened from the highlighted field is above the dimming and gets Escape first; a selector points at the save button of the header; a title can be a translation string; the button works on a new item and in a read-only field.

Checked by hand in the sandbox for 1.0.0, in the light and the dark theme, with Playwright scripts which are not part of the repository:

- the dimming, the cut-out and the box on the page, in a drawer and at 375px; the focus ring on Next and inside the highlighted field; a step which waits for a click;
- (1.0.0, after the first review) a text of sixty lines with the focus ring on it, the same at 375px, and the page 100ms after the click which opens a drawer: dimmed throughout, the drawer coming in under the dimming;
- the options of the field and the drawer of a step in Data Model, the dropdown of fields (groups left out), the interface picker with the preview, and the key the app makes up for a new Tour field;
- a user with an Arabic language: the box mirrored, "start" on the right, the app's Arabic words on the buttons;
- a dropdown opened inside the highlighted field; the demo, with its tour which starts by itself.

Things which are easy to trip over:

- **The path of a worktree can match a test filter.** `npm run sandbox:test -- tour/` matches every spec when the checkout itself is in a folder named `tour`. `packages/tour/sandbox/` is safe everywhere.
- **A drawer has a `main` of its own.** The page's form is `#main-content .v-form`; `main .field` also finds the fields of an open drawer.
- **Playwright scrolls before it clicks,** and that also moves parts of the page which hide their overflow and which no user can scroll (seen: the page 22px to the side in a window 1160px wide with the sidebar closed). A test of what the tour scrolls starts the tour with the keyboard.
- **Directus 11.17.4 on SQLite fails to drop a collection which has a relation to itself** (status 500). `sandbox_tour_books` has one, so `beforeAll` deletes that field before it drops the collections.
- **Clicking a button far down the form scrolls the form,** so the fields at its top are out of the window: measure only what is in the window.
- **At 375px the app shows its navigation and its sidebar as open drawers** until they were closed once (`nav-bar-collapsed` and `sidebar-collapsed` in local storage). The test sets both.
- **The hole glides,** so a test waits until it is around its target (`expectHoleAround` polls) instead of measuring once.
- **A dialog of the app to test with:** without the cookie `license-banner-dismissed`, which the fixtures set, the sandbox opens with a centred dialog about the owner of the project, and "Remind Later" closes it. Leaving an item with an unsaved change through the browser's Back gives the "Unsaved Changes" question. The comparison of revisions opens from the sidebar: "Revisions", then a `.revision-item`.
- **A closing dialog hands the focus back a moment after it begins to close,** and takes it from whatever got it in between.
- **The label of a field is a button,** and so the first tab stop inside a highlighted field.
- **The language test changes the administrator,** whom all specs share, and puts the old value back in a `finally`. A run which is killed in between leaves a German administrator: set `language` back to `null`.
- **Right-to-left is set on `body` in the test,** not on the root element, where the app writes the direction of the user again with every change of the page title.

## Known gaps

- Only Directus 11.17.4 has been tested, and only in Chromium: not Firefox, Safari or a touch device. `clip-path: path()` and the hit testing through it are the parts most worth a look there.
- Not tested with a screen reader. The role, the name and the description of the box and the live region were checked through the accessibility tree which Playwright reads.
- The comparison of a content version with the main item has no browser test, only that of revisions; both set the same `comparisonMode` (`app/src/components/v-form/components/form-field-interface.vue:70`). It was tried by hand for 1.0.0 through "Promote Version": no button and nothing which starts by itself, with and without "Show Differences Only".
- Collaborative editing was not tried: the sandbox runs without websockets.
- In a batch edit and a comparison the field draws nothing but keeps its row in the grid of the form.
- The row of a step in the settings is the stock repeater's, which takes one template for all rows: it shows the title, and a dash for a step without one. It cannot fall back to the field or the selector.
- The hash of the steps is taken from the texts as the form hands them over, after the app has put in the translation strings. A user who changes language sees a tour which starts by itself once more.
- A menu which the highlighted field opens can lie over the box, since menus are above the layer.
- A step which leads into a centred dialog of the app (not a drawer) is not dimmed steadily while that dialog comes in: a centred dialog lies above the layer in `body` (600 against 599), so it shows undimmed for the 200ms of its transition and is dimmed when the layer moves in. Not tried.
- While a tour is paused it keeps its place as the one tour of the window, so another tour which starts by itself waits for the next visit.
- A target inside an ancestor which hides its overflow and cannot be scrolled stays cut off; the hole shows what shows.
- The fixed texts other than Back, Next and Done are English only.
