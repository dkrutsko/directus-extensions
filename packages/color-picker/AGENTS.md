# directus-extension-color-picker

A Directus 11 interface extension, published on npm as `directus-extension-color-picker`. It adds the **Color Picker** interface (`color-picker`) for `string` fields which hold a color: the field shows the color and its hex text, and a dialog holds a picker in the manner of the ones in image editors, with a color plane, a slider which holds one of hue, saturation, brightness, red, green or blue, every component as a number, an opacity, presets, the browser's eyedropper and the new color above the old one. It stores what the stock Color interface stores and exists for fields where a color is chosen with care.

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

One of the unit tests reads `dist/index.js` and is skipped with a warning when it is not there: build before the tests to have it.

## Layout

| Path | What |
|---|---|
| `src/index.ts` | `defineInterface` and the five options. The id `color-picker` is stored in users' schemas: never rename it. |
| `src/color.ts` | Colours as numbers and as text: `hsvToRgb`, `rgbToHsv`, `parseHex`, `toHex`, `parseRgbFunction` (what a browser answers for a computed colour), `toCss`, `lightness`. |
| `src/picker.ts` | The state of the picker: the picked colour (`Picked`: hue, saturation, brightness, opacity), the six modes, where a colour sits in a mode (`positionOf`), what is at a place (`colorAt`, `sliderColorAt`), a move (`moved`), the numbers of the fields (`numbersOf`, `withNumber`), and what the field stores (`hexOf`, `fromHex`). |
| `src/paint.ts` | The pixels of the plane and the slider, written into a plain array of bytes. |
| `src/scrub.ts` | The arithmetic of a number field: the input methods (`INPUTS`), a drag as it goes on (`nudged`, `dragged`), a place along the field (`placed`), a step, what was typed, the line under the number. |
| `src/place.ts` | Where the dialog opens: the placements (`PLACEMENTS`) and `place`, a pure function of the rectangles of the field, the dialog and the window. |
| `src/options.ts` | `readOptions`: the options as stored, which may be anything, made safe, and the presets of a field which has none of its own (`DEFAULT_PRESETS`). |
| `src/interface.vue` | The field in the form (a stock `v-input` with the colour at its start) and the dialog, which it puts where `place` says. |
| `src/picker.vue` | The picker in the dialog: plane, slider, new and old, eyedropper, numbers, hex colour, and the row of the presets and the dialog's buttons. |
| `src/plane.vue` | The plane and, with `slider`, the slider: a canvas with a mark, the pointer and the keys. |
| `src/scrub.vue` | A number field which is dragged, typed into and stepped. |
| `src/i18n.ts` | `useAppText`, which reads the app's `$t` for the placeholder, "Clear value" and "Cancel" without importing `vue-i18n`. |
| `src/preview.ts` | The SVG shown in the interface picker of Data Model. Our own drawing, in the colours of the theme. |
| `tests/` | Vitest unit tests of the six framework-free files, and `bundle.test.ts`, the guards of the styles and the built bundle. |
| `demo/demo.mjs` | The demo in the sandbox. |
| `sandbox/` | Browser tests which run against the sandbox Directus of the repository. |
| `docs/images/` | The screenshots of the README, taken in the sandbox from the demo. |

`color.ts`, `picker.ts`, `paint.ts`, `scrub.ts` and `options.ts` have no Vue, no DOM library and no Directus imports, so the tests run them in Node.

## How it works

- **Nothing reaches the form before Select.** The dialog works on a copy (`draft` in `interface.vue`); Select emits its hex colour, Cancel and Escape emit nothing. The dialog is the app's `v-dialog` with `persistent`, so a click beside it does not close it and a colour half picked is not lost to a slip. Its own shortcut for the main button (Ctrl or Cmd with Enter) selects.
- **The picked colour is kept as hue, saturation and brightness** (`Picked`), not as red, green and blue. Black has every hue and saturation and a grey every hue; kept this way the marks stay where they were put while the colour passes through black or grey. `pick` takes what red, green and blue leave open from the colour before, and keeps all of it when the bytes do not change, so typing a value which changes nothing moves no mark. Hue runs from 0 to 360 with red at both ends, which are the bottom and the top of the hue slider; `pick` keeps the end the slider is at.
- **A mode is the component on the slider.** `positionOf` and `colorAt` are the two directions of one mapping, and `moved` uses it for a click. In the three modes of hue, saturation and brightness a move sets those directly; in the three of red, green and blue it goes through `pick`. The plane's axes per mode: hue has saturation across and brightness up; saturation has hue across and brightness up; brightness has hue across and saturation up; red has blue across and green up; green has blue across and red up; blue has red across and green up.
- **The plane and the slider are painted pixel by pixel** (`paint.ts`) into a canvas of 256 pixels a side, which the page scales, from the same `colorAt` a click uses: what is picked is what was drawn. Two sliders show more than a click picks, on purpose (`sliderColorAt`): the hue slider is the rainbow at full strength whatever the plane says, and the saturation slider is never darker than a quarter, or a dark colour would leave it black. The plane is painted again only when the slider moves or the mode changes, and the slider only when the plane's mark moves.
- **The mark of the plane is a bead in the colour under it, with a ring which is black or white,** whichever shows on that colour (`lightness`); the mark of the slider is a line across it in that black or white. They are colours of the picture, not of the theme, so they come from the script (`here`, and `INK_DARK` and `INK_LIGHT`, in `plane.vue`) through the custom properties `--cp-here` and `--cp-ink`. The bead reaches over the edge of the plane at the ends of its way; the place a click picks is still measured on the control itself.
- **The presets and the buttons of the dialog share one row.** The buttons are the app's, given by `interface.vue` to the `actions` slot of the picker, which lays the row out; the card has no `v-card-actions`. The presets take the width the buttons leave and wrap in it: fourteen in a line in the full dialog, which is why the gap between them and the buttons is 16px and no more. One line is centred on the buttons; more lines are higher than the buttons, which then stand at the end of the row. Where the buttons leave less room than nine presets take, the presets have a line of their own above them. In a window narrower than 36rem the buttons are stacked over the whole width, the main one first, as the app stacks the buttons of every dialog there (`app/src/components/v-dialog.vue:213-227` in Directus 11.17.4). The line above the row belongs to the presets, and is not drawn without any. The row is outside the part of the picker which is always laid out from left to right, so it follows the language.
- **Where the dialog opens is the option `placement`** (`place` in `place.ts`). The dialog stays the app's `v-dialog`, with its overlay, its focus trap and its keys; only its card is moved. `v-dialog` lays the card out in the middle of a row which is as large as the window and starts at its corner, so a card with `position: absolute` and a `left` and `top` in pixels of the window is beside the field (`cp-placed`), and one without is in the middle as before. `interface.vue` measures the field, the card (`offsetWidth` and `offsetHeight`, since the card slides in and its rectangle slides along) and that row, before the dialog is drawn for the first time, and again on a resize of the window, a scroll of anything and a change of the card's size, while the dialog is open. `place` gives `null` for the middle: for `center`, for a field which is out of sight, and when no side has room, so the dialog never lies over its field. The sides, their names and their order are those of the Tour extension's box (`packages/tour/src/placement.ts`), so the two stay alike; `auto` differs, and `place.ts` says why. The card says where it is in `data-side`, for the tests.
- **A swatch has a border only where it is needed.** The colour in the box of the field, the new and the old colour and the presets have none, as the app's own swatches have none. One without a colour, or with a colour which is hard to tell from what is behind it (`faintOn` in `color.ts`: no part further than 32 from the ground, after a colour which is not solid has let the ground through), gets the class `cp-faint` and the border of an input. The ground is read from the page: the background of an input for the field (`colorOf` with the token), and the computed background of the card once the dialog is open (`ground` in `interface.vue`). Where it cannot be read, every swatch has its border.
- **A number field is an `input` with `role="spinbutton"` in a box.** While it has no focus it takes no pointer events, so a press lands on the box, which decides: a pointer which travels `SLACK` pixels is a drag (pointer capture), one which does not is a click, which focuses the input and selects the number. With the focus, digits are taken as typed (`digitsOf`, `typed`), the arrow keys step, Enter keeps the value and Escape puts back the one from when the typing began; both keep the focus, so the Tab key goes on from there. The wheel listener is added by hand, because Vue's are passive and could not keep the dialog from scrolling; wheel events closer together than 40 ms are dropped, which thins what a trackpad sends.
- **How a drag changes a number is the option `input`** (`Input` in `scrub.ts`). `drag` and `relative` add up what the pointer moved by, each pixel worth the field's `sensitivity` and a tenth of it with Shift (`nudged`); the value stays in its range at every movement, so it comes back from an end at once, and it waits for a whole step (`dragged`). `relative` also asks for the pointer to be locked, once the drag has begun and not on the press: a click should not hide the pointer. A locked pointer reports only what it would have moved by (`movementX`). Where the lock is refused or not to be had, and for a finger, the drag goes on as `drag` does. A lock which ends while the button is held was ended by the browser, which does that on Escape, and counts as Escape: the value from before the press is back (`onLockChange`). One which arrives after the press is over is given back at once. `position` sets the value at the pointer's place along the box (`placed`). The names and the Shift are the Meter's (`packages/meter`), which has `position` and `relative` too.
- **The stock presets are the default of the option, not a fallback.** `DEFAULT_PRESETS` are the nine colours the stock Color interface offers a field without presets (`app/src/interfaces/select-color/select-color.vue:41-81` in Directus 11.17.4), with the app's translations for their names (`colors.*`). They are the `default_value` of `presets`, so the options form lists them for a field whose presets were never set, and `readOptions` offers them for exactly that field: one without the key. Whatever else is stored is taken as it is. An empty list offers nothing, and neither does `null`, which the form stores when the last preset is removed (`app/src/interfaces/list/list.vue:201-207`): the user removed them. The stock interface offers its colours for `null` too, which is the one place where a field looks different under the two. The app puts the names into the language of whoever opens the form, so a list which was edited there is stored with the names as that person read them, as plain text.
- **The button in front of the hex box copies** the colour with its `#`, and shows the app's icon for copying, then a check for a moment.
- **Escape in a number or in the hex box only ends the typing.** The handler stops the event, and the app's shortcut for the dialog listens on `body`, so it never hears it. Anywhere else in the dialog Escape cancels.
- **The hex box is inside a `v-for`,** where a template ref is a list. Its handlers take the element from the event.
- **A value which is no hex colour is put to the browser** (`colorOf` in `interface.vue`): a hidden element inside the field gets it as its `color`, and the computed colour is read back. That covers the names and functions of CSS and a variable of the theme, which is resolved where the field is. The text of the box stays what is stored; only Select or typing writes a hex colour.
- **Typing in the box of the field** stores a colour once it is whole: three or six digits, and four or eight where the field takes an opacity. What is typed stays as typed until the box is left, then the box shows the stored value.
- **The eyedropper is `window.EyeDropper`** where the browser has it; without it there is no button. It knows no opacity, so the one which is set stays.
- **The presets' names** go through the app's `$t` when they start with `$t:`, as the stock interface's translated names do.
- **The card is as wide as a field which takes the whole width of a form,** so above or below such a field the two end on one line. `max-inline-size` of the stock card is lifted, and the width is two columns of the form and the gap between them, `2 * var(--form-column-max-width, 21.375rem) + var(--theme--form--column-gap)`, which is how the app writes that width itself (`app/src/modules/users/routes/item.vue:540` in Directus 11.17.4), or the window's less the dialog's margin. `--form-column-max-width` is a variable of the app and no token of the theme, which is why it has the app's value as a fallback; it is the one such variable in a size here. A form in a narrow window has narrower fields than that, and the card does not follow them: its numbers would not fit.
- **The title is a bar with a cross.** The stock `v-card-title` holds the title and, at its end, a stock clickable `v-icon` (`cp-close`) which is Cancel, with the app's word for it as its name and tooltip. The bar has 1.25rem above the two and 1rem below, a little less above than the title of an app's dialog has, so the title is level with the cross. The room below is in two parts, because `v-dialog` sets the bottom padding of a card's title itself (`app/src/components/v-dialog.vue:209-211`) with a selector which wins over ours: its 0.4375rem, and the rest as the top padding of the text under it. Four rows of numbers are as high as the plane: a row is 44px, the height of the app's buttons, and the gap between the rows is what the plane leaves. Under 26rem of window the plane is 180px instead of 220px and a row 36px; in between the numbers wrap under the plane.
- **The look is the app's.** The colour in the box of the field is the square with round corners which the stock Color interface draws, of its size and in its place, so the two look alike in one form. In the picker neither the plane nor the slider has a frame, and both have the round corners of the theme; the buttons are the app's secondary ones, a ground without a border; the letter which is on is drawn as the app draws the chosen one of a set of choices; and a number is an input of the app with a line of the primary colour along its lower edge.

## Invariants: do not break

1. **Stored values and option keys are public API.** The field holds `#RRGGBB` or `#RRGGBBAA` in capitals, or `null`. The id `color-picker` and the option keys `opacity`, `mode`, `input`, `placement` and `presets` (a list of `{ name, color }`) keep their names and meanings, and so do the values of `mode` (`hue`, `saturation`, `brightness`, `red`, `green`, `blue`), of `input` (`drag`, `relative`, `position`) and of `placement` (`auto`, `top`, `bottom`, `start`, `end`, `center`). `opacity` and `presets` are the stock Color interface's (`app/src/interfaces/select-color/index.ts`); keep them in step, so a field carries over between the two.
2. **Never emit while inert.** `disabled`, `nonEditable` and `loading` each keep the picker shut, the box from being typed into and the cross away.
3. **Nothing falls through.** `inheritAttrs: false`, and the template binds no `$attrs`.
4. **The options and the value are untrusted.** A colour reaches CSS only as numbers which `toCss` wrote, through a style binding; a preset must pass `parseHex`; names and texts reach the page as text. The value is put to the browser only as the `color` of a detached element, which takes nothing but a colour.
5. **The six framework-free files stay free of Vue, the DOM library and Directus.** `tsconfig.test.json` type-checks them without the DOM library.
6. **Bundle hygiene.**
   - The root `AGENTS.md` has the rules. There are no dependencies to bundle, and none should be added: the colour arithmetic is some hundred lines, and a colour library would be most of the bundle.
   - `dist/index.js` is about 44 kB (44,376 bytes, about 14 kB gzipped). Report size changes.
   - The styles have no comments: the build keeps a comment of a style block in the bundle. The notes are at the top of each component's script. `tests/bundle.test.ts` fails on a comment in a style block or in `dist/index.js`, and on an import other than `vue` and the SDK.
7. **It is an app-only extension,** so the Marketplace can install it under the default `MARKETPLACE_TRUST`. Don't add API entries casually.
8. **Directus look.** Only `--theme--*` tokens for colours in the styles, system colours only inside the blocks for forced colours; `tests/bundle.test.ts` checks both. The colours which are picked, and the black or white of the marks, are data and come from the script. Styles are scoped; class names other than the root's start with `cp-`.
9. **The id stays its own.** See "Replacing the stock Color interface" below.

## Replacing the stock Color interface

Tried in the sandbox on Directus 11.17.4, and deliberately not done. An interface registered under the id `select-color` does take the place of the stock one: the app registers its own interfaces first and the extensions' after them under the same component name, and the later one wins, on every field with the stock interface and in the app's own forms, such as Project Color in Settings, Appearance. No error is logged. But the app's list then holds two interfaces with one id: Data Model shows both as selected, and offers the options of the first, the stock one, so `mode` cannot be set there. It rests on the order of registration, which nothing promises, and the root `AGENTS.md` asks for an id of our own (rule 2). A field moves over by changing its interface, which keeps its value and options.

## Demo

`demo/demo.mjs` describes the demo in the sandbox (see `sandbox/README.md`, "Demos"): the singleton `demo_color_picker`, with every option in four groups, the first of the set-ups most fields want. A new or changed option gets a field there. `sandbox/demo.spec.ts` builds it and checks that every field draws the box with its colour.

## Testing in a browser

`sandbox/color-picker.spec.ts` creates the collection `sandbox_color_picker` and checks in Chromium that the built bundle loads and:

- the field shows the colour and the hex text, the picker opens on it with every number right, and the plane painted that colour under its mark;
- a colour picked on the plane and the slider is stored by Select and saved; Cancel, the cross of the title bar, Escape and a click beside the dialog leave the field as it was;
- each of the six letters puts its component on the slider, names the plane and the slider for a screen reader, and leaves the colour alone; the option `mode` sets the start, and the picker opens again on the last one used;
- a number is dragged, typed, stopped at the end of its range, put back by Escape with the dialog still open, stepped by the arrow keys and the wheel, and described as a spin button;
- the input method "Relative" without the lock, which the page of that test refuses, and under a real lock in the full browser, where a lock which ends with the button held puts the number back; the input method "Position";
- the hex colour is typed with three, six and eight digits, put back by Escape and copied by the button with the icon of copying;
- with the opacity: the fourth number, eight digits stored for a colour which is not solid and six for a solid one, and the letter A;
- presets, the old colour to go back to, and the new colour as the one to compare with; the nine stock presets of a field whose presets were never set, and none for an empty list; that the options form lists the nine, and that one and then all of them are removed there for good; that the presets stand in the row of the buttons, centred on them in one line, with the buttons at the end of the row under two lines and stacked in a narrow window;
- the arrow keys, Home, End and the Page keys on the plane and the slider, and that the hue of a colour without saturation is kept;
- the eyedropper, with a stand-in for the browser's, and no button without one;
- typing in the box of the field, what is no colour, and the cross;
- a field without a colour, a read-only field, and a value which is a variable of the theme;
- a swatch has its border where its colour is hard to tell from what is behind it, and only there;
- a field of the stock Color interface which becomes this one keeps its value, its opacity and its presets;
- the dialog opens below its field by default and a gap away from it, above it without room below, on the wanted side for each placement and on another one without room there, in the middle for `center` and without room on any side, and follows the field when the window is resized or the form scrolls;
- the options form in Data Model.

Checked by hand in the sandbox for 1.0.0, with Playwright scripts which are not part of the repository: the demo and the dialog in the light and the dark theme; the dialog at 375, 700 and 1280 pixels of window; under emulated forced colours; the picker of a preset's colour, which opens over the drawer of the options form; the order of the Tab key through the dialog; the tooltips; Ctrl or Cmd with Enter.

Things which are easy to trip over:

- **The app's dialog slides in for a fifth of a second.** A place measured in it before it has settled is some pixels off, which is four degrees of hue on the slider. `settled()` waits for the classes of the transition to go; the picker itself measures when the pointer arrives.
- **The app does not hear Ctrl+S while a dialog is still closing.** `save()` waits for the dialog to be gone.
- **Three hex digits are a colour.** Typing six passes through one, so a test which types "1234" finds the colour of "123".
- **No test depends on another.** `beforeAll` creates the collection afresh, with one item (`still`) which no test saves. A test which saves posts an item of its own (`fresh`). The one test which changes a field's interface puts it back in a `finally`.
- **The clipboard needs a permission** which the test grants to its browser context.

## Known gaps

- Only Directus 11.17.4 has been tested, and only in Chromium: not Firefox, Safari or a touch device. Dragging uses pointer events and `touch-action: none`, which should serve a finger, but no finger has tried it.
- The eyedropper itself is the browser's and was not driven by a test or by hand: the tests use a stand-in. Firefox and Safari have none, and show no button.
- Not tested with a screen reader. The plane is a `slider` whose value text names both of its components, since ARIA has no role for a control with two axes; the roles, names and values were read from the page.
- The texts of the picker are English. Only the placeholder, "Clear value" and "Cancel" are the app's and follow the user's language.
- Collaborative editing and the comparison of revisions were not tried; the field is inert there by the same props as a read-only one.
- Under forced colours the numbers stand on plates in the colour of the page, which cut into the bars behind them. Tried as Chromium emulates it, not with a contrast theme of Windows.
- A colour outside sRGB, such as `color(display-p3 1 0 0)`, is not read: the field shows its text without a colour, and the picker opens on black.
- The picker has no fields for other colour models (Lab, CMYK) and no palette of recent colours.
