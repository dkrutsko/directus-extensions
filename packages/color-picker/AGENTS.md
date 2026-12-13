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
| `src/index.ts` | `defineInterface` and the three options. The id `color-picker` is stored in users' schemas: never rename it. |
| `src/color.ts` | Colours as numbers and as text: `hsvToRgb`, `rgbToHsv`, `parseHex`, `toHex`, `parseRgbFunction` (what a browser answers for a computed colour), `toCss`, `lightness`. |
| `src/picker.ts` | The state of the picker: the picked colour (`Picked`: hue, saturation, brightness, opacity), the six modes, where a colour sits in a mode (`positionOf`), what is at a place (`colorAt`, `sliderColorAt`), a move (`moved`), the numbers of the fields (`numbersOf`, `withNumber`), and what the field stores (`hexOf`, `fromHex`). |
| `src/paint.ts` | The pixels of the plane and the slider, written into a plain array of bytes. |
| `src/scrub.ts` | The arithmetic of a number field: a drag, a step, what was typed, the bar. |
| `src/options.ts` | `readOptions`: the options as stored, which may be anything, made safe. |
| `src/interface.vue` | The field in the form (a stock `v-input` with the colour at its start) and the dialog. |
| `src/picker.vue` | The picker in the dialog: plane, slider, new and old, eyedropper, numbers, hex colour, presets. |
| `src/plane.vue` | The plane and, with `slider`, the slider: a canvas with a mark, the pointer and the keys. |
| `src/scrub.vue` | A number field which is dragged, typed into and stepped. |
| `src/i18n.ts` | `useAppText`, which reads the app's `$t` for the placeholder, "Clear value" and "Cancel" without importing `vue-i18n`. |
| `src/preview.ts` | The SVG shown in the interface picker of Data Model. Our own drawing, in the colours of the theme. |
| `tests/` | Vitest unit tests of the five framework-free files, and `bundle.test.ts`, the guards of the styles and the built bundle. |
| `demo/demo.mjs` | The demo in the sandbox. |
| `sandbox/` | Browser tests which run against the sandbox Directus of the repository. |
| `docs/images/` | The screenshots of the README, taken in the sandbox from the demo. |

`color.ts`, `picker.ts`, `paint.ts`, `scrub.ts` and `options.ts` have no Vue, no DOM library and no Directus imports, so the tests run them in Node.

## How it works

- **Nothing reaches the form before Select.** The dialog works on a copy (`draft` in `interface.vue`); Select emits its hex colour, Cancel and Escape emit nothing. The dialog is the app's `v-dialog` with `persistent`, so a click beside it does not close it and a colour half picked is not lost to a slip. Its own shortcut for the main button (Ctrl or Cmd with Enter) selects.
- **The picked colour is kept as hue, saturation and brightness** (`Picked`), not as red, green and blue. Black has every hue and saturation and a grey every hue; kept this way the ring and the line stay where they were put while the colour passes through black or grey. `pick` takes what red, green and blue leave open from the colour before, and keeps all of it when the bytes do not change, so typing a value which changes nothing moves no mark. Hue runs from 0 to 360 with red at both ends, which are the bottom and the top of the hue slider; `pick` keeps the end the slider is at.
- **A mode is the component on the slider.** `positionOf` and `colorAt` are the two directions of one mapping, and `moved` uses it for a click. In the three modes of hue, saturation and brightness a move sets those directly; in the three of red, green and blue it goes through `pick`. The plane's axes per mode: hue has saturation across and brightness up; saturation has hue across and brightness up; brightness has hue across and saturation up; red has blue across and green up; green has blue across and red up; blue has red across and green up.
- **The plane and the slider are painted pixel by pixel** (`paint.ts`) into a canvas of 256 pixels a side, which the page scales, from the same `colorAt` a click uses: what is picked is what was drawn. Two sliders show more than a click picks, on purpose (`sliderColorAt`): the hue slider is the rainbow at full strength whatever the plane says, and the saturation slider is never darker than a quarter, or a dark colour would leave it black. The plane is painted again only when the slider moves or the mode changes, and the slider only when the plane's mark moves.
- **The ring and the line are black or white,** whichever shows on the colour under them (`lightness`). That is a colour of the picture, not of the theme, so it comes from the script (`INK_DARK`, `INK_LIGHT` in `plane.vue`) through the custom property `--cp-ink`.
- **A number field is an `input` with `role="spinbutton"` in a box.** While it has no focus it takes no pointer events, so a press lands on the box, which decides: a pointer which travels `SLACK` pixels is a drag (pointer capture, each pixel worth the field's `sensitivity`), one which does not is a click, which focuses the input and selects the number. With the focus, digits are taken as typed (`digitsOf`, `typed`), the arrow keys step, Enter keeps the value and Escape puts back the one from when the typing began; both keep the focus, so the Tab key goes on from there. The wheel listener is added by hand, because Vue's are passive and could not keep the dialog from scrolling; wheel events closer together than 40 ms are dropped, which thins what a trackpad sends.
- **Escape in a number or in the hex box only ends the typing.** The handler stops the event, and the app's shortcut for the dialog listens on `body`, so it never hears it. Anywhere else in the dialog Escape cancels.
- **The hex box is inside a `v-for`,** where a template ref is a list. Its handlers take the element from the event.
- **A value which is no hex colour is put to the browser** (`colorOf` in `interface.vue`): a hidden element inside the field gets it as its `color`, and the computed colour is read back. That covers the names and functions of CSS and a variable of the theme, which is resolved where the field is. The text of the box stays what is stored; only Select or typing writes a hex colour.
- **Typing in the box of the field** stores a colour once it is whole: three or six digits, and four or eight where the field takes an opacity. What is typed stays as typed until the box is left, then the box shows the stored value.
- **The eyedropper is `window.EyeDropper`** where the browser has it; without it there is no button. It knows no opacity, so the one which is set stays.
- **The presets' names** go through the app's `$t` when they start with `$t:`, as the stock interface's translated names do.
- **The card is wider than the app's dialogs.** `max-inline-size` of the stock card is lifted, and the width is 42rem or the window's less the dialog's margin. Under 26rem of window the plane is 180px instead of 220px; in between the numbers wrap under the plane.

## Invariants: do not break

1. **Stored values and option keys are public API.** The field holds `#RRGGBB` or `#RRGGBBAA` in capitals, or `null`. The id `color-picker` and the option keys `opacity`, `mode` and `presets` (a list of `{ name, color }`) keep their names and meanings, and so do the values of `mode`: `hue`, `saturation`, `brightness`, `red`, `green`, `blue`. `opacity` and `presets` are the stock Color interface's (`app/src/interfaces/select-color/index.ts`); keep them in step, so a field carries over between the two.
2. **Never emit while inert.** `disabled`, `nonEditable` and `loading` each keep the picker shut, the box from being typed into and the cross away.
3. **Nothing falls through.** `inheritAttrs: false`, and the template binds no `$attrs`.
4. **The options and the value are untrusted.** A colour reaches CSS only as numbers which `toCss` wrote, through a style binding; a preset must pass `parseHex`; names and texts reach the page as text. The value is put to the browser only as the `color` of a detached element, which takes nothing but a colour.
5. **The five framework-free files stay free of Vue, the DOM library and Directus.** `tsconfig.test.json` type-checks them without the DOM library.
6. **Bundle hygiene.**
   - The root `AGENTS.md` has the rules. There are no dependencies to bundle, and none should be added: the colour arithmetic is some hundred lines, and a colour library would be most of the bundle.
   - `dist/index.js` is about 36 kB (36,204 bytes, about 11 kB gzipped). Report size changes.
   - The styles have no comments: the build keeps a comment of a style block in the bundle. The notes are at the top of each component's script. `tests/bundle.test.ts` fails on a comment in a style block or in `dist/index.js`, and on an import other than `vue` and the SDK.
7. **It is an app-only extension,** so the Marketplace can install it under the default `MARKETPLACE_TRUST`. Don't add API entries casually.
8. **Directus look.** Only `--theme--*` tokens for colours in the styles, system colours only inside the blocks for forced colours; `tests/bundle.test.ts` checks both. The colours which are picked, and the black or white of the marks, are data and come from the script. Styles are scoped; class names other than the root's start with `cp-`.
9. **The id stays its own.** See "Replacing the stock Color interface" below.

## Replacing the stock Color interface

Tried in the sandbox on Directus 11.17.4, and deliberately not done. An interface registered under the id `select-color` does take the place of the stock one: the app registers its own interfaces first and the extensions' after them under the same component name, and the later one wins, on every field with the stock interface and in the app's own forms, such as Project Color in Settings, Appearance. No error is logged. But the app's list then holds two interfaces with one id: Data Model shows both as selected, and offers the options of the first, the stock one, so `mode` cannot be set there. It rests on the order of registration, which nothing promises, and the root `AGENTS.md` asks for an id of our own (rule 2). A field moves over by changing its interface, which keeps its value and options.

## Demo

`demo/demo.mjs` describes the demo in the sandbox (see `sandbox/README.md`, "Demos"): the singleton `demo_color_picker`, with every option in three groups, the first of the set-ups most fields want. A new or changed option gets a field there. `sandbox/demo.spec.ts` builds it and checks that every field draws the box with its colour.

## Testing in a browser

`sandbox/color-picker.spec.ts` creates the collection `sandbox_color_picker` and checks in Chromium that the built bundle loads and:

- the field shows the colour and the hex text, the picker opens on it with every number right, and the plane painted that colour under its ring;
- a colour picked on the plane and the slider is stored by Select and saved; Cancel, Escape and a click beside the dialog leave the field as it was;
- each of the six letters puts its component on the slider, names the plane and the slider for a screen reader, and leaves the colour alone; the option `mode` sets the start, and the picker opens again on the last one used;
- a number is dragged, typed, stopped at the end of its range, put back by Escape with the dialog still open, stepped by the arrow keys and the wheel, and described as a spin button;
- the hex colour is typed with three, six and eight digits, put back by Escape and copied;
- with the opacity: the fourth number, eight digits stored for a colour which is not solid and six for a solid one, and the letter A;
- presets, the old colour to go back to, and the new colour as the one to compare with;
- the arrow keys, Home, End and the Page keys on the plane and the slider, and that the hue of a colour without saturation is kept;
- the eyedropper, with a stand-in for the browser's, and no button without one;
- typing in the box of the field, what is no colour, and the cross;
- a field without a colour, a read-only field, and a value which is a variable of the theme;
- a field of the stock Color interface which becomes this one keeps its value, its opacity and its presets;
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
