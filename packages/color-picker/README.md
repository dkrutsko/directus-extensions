# directus-extension-color-picker

[![npm](https://img.shields.io/npm/v/directus-extension-color-picker)](https://www.npmjs.com/package/directus-extension-color-picker)
[![license](https://img.shields.io/npm/l/directus-extension-color-picker)](https://opensource.org/licenses/MIT)

A color picker for [Directus](https://directus.io) in the manner of the ones in image editors: a color plane with a slider beside it, where the slider holds one of hue, saturation, brightness, red, green or blue and the plane shows the other two, every component as a number which can be dragged or typed, an opacity, an eyedropper, and the new color above the old one.

![The picker with hue on the slider, an opacity and presets](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/color-picker/docs/images/picker-light.png)

It is an interface for fields which hold a color as text. It stores what the stock Color interface stores and reads the same options, so a field can change from one to the other and keep its value and its presets. Use it where a color is chosen with some care, such as the colors of a brand or a theme, and the stock picker's small square is too coarse.

## Installation

Choose one:

- **Marketplace.** In Directus go to Settings, Marketplace, search for `color-picker` and install. App-only extensions such as this one are listed under the default `MARKETPLACE_TRUST` setting.
- **npm.** In the project that runs Directus run `npm install directus-extension-color-picker`. Directus discovers extensions listed in the root `package.json` on startup.
- **Local folder.** Run `npm pack directus-extension-color-picker`, unpack the archive into `<EXTENSIONS_PATH>/directus-extension-color-picker` (`EXTENSIONS_PATH` defaults to `./extensions`) with `tar -xzf directus-extension-color-picker-*.tgz --strip-components 1 -C <that folder>`, then restart Directus. The archive holds `package.json` and `dist/`, which is all Directus needs at run time.

## Usage

1. Restart Directus if you installed via npm or a local folder.
2. Settings, Extensions: confirm **directus-extension-color-picker** is enabled.
3. Settings, Data Model, open the collection, add or open a field of the type String, and set **Interface** to **Color Picker**.

### The field

![Four fields in a form](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/color-picker/docs/images/fields-light.png)

The field shows the color and its hex text. A click on the color opens the picker. The text can also be typed: a hex color with three or six digits (four or eight where the field takes an opacity), with or without the `#`, is taken as soon as it is whole. The cross empties the field.

### The picker

- **The plane and the slider.** The letter in front of a number puts that component on the slider: H, S and B for hue, saturation and brightness, R, G and B for red, green and blue. The plane then shows the other two of the same three. Click or drag in either; with the keyboard, the arrow keys move the ring or the line by one step and with Shift by ten, Page Up and Page Down by ten, Home and End go to the ends.
- **The numbers.** Drag a number sideways to change it, or click it and type. While a number is typed, the arrow keys step it (with Shift by ten), Enter keeps it and Escape puts back what was there. The wheel steps the number under the pointer. The bar behind a number shows where it is in its range.
- **The hex color.** Type or paste a color; `#` copies it.
- **New and old.** The upper color is the one being picked, the lower one the color the field has. A click on the old color goes back to it. A click on the new color makes it the one to compare with, for a second round.
- **The eyedropper** picks a color from anywhere on the screen. It is the browser's own, and the button is only there in a browser which has one (Chrome and Edge on a computer, at the time of writing).
- **Select** puts the color into the field; **Cancel** and Escape leave the field as it was. Nothing changes in the form before Select, and the item is saved as always, with the form.

![Red on the slider: the plane is blue across and green upwards](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/color-picker/docs/images/red-light.png)

![A second color picked from the presets, with its opacity being typed](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/color-picker/docs/images/compare-light.png)

### Options

| Option | Key | Default | What it does |
|---|---|---|---|
| Opacity | `opacity` | off | Adds a fourth number, A, from 0 to 100 percent. The letter A makes the color solid again. |
| Slider | `mode` | `hue` | The component the slider holds when the picker opens: `hue`, `saturation`, `brightness`, `red`, `green` or `blue`. The letters change it at any time, and the picker of a field opens again on the last one used until the page is left. |
| Preset Colors | `presets` | none | Colors offered under the picker, each with a name. One click picks one. |

`opacity` and `presets` are the keys of the stock Color interface, in the same form. The stock interface offers a palette of its own when a field has no presets; this one offers none.

### What is stored

A string: `#RRGGBB` in capitals, or `#RRGGBBAA` when the field takes an opacity and the color is not solid. An empty field stores `null`. This is the form the stock Color interface stores, so the stock Color display and anything else which reads the field keep working.

A value which was written elsewhere and is no hex color, such as `var(--theme--primary)`, `rebeccapurple` or `rgb(31 111 235)`, is shown as the color the browser makes of it, and the picker opens on that color. Picking a color replaces it by a hex color.

### Dark theme

![The picker in the dark theme](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/color-picker/docs/images/picker-dark.png)

## Compatibility

Built and tested against Directus 11.17.4. The `host` range starts at 11.15.0, but only 11.17.4 has been tested. The browser tests run in Chromium.

## Changes

See the [changelog](https://github.com/dkrutsko/directus-extensions/blob/main/packages/color-picker/CHANGELOG.md).

## Development

This package lives in the [directus-extensions](https://github.com/dkrutsko/directus-extensions) repository, whose README covers the setup, the test Directus and releasing. After `npm install` in the repository root, run these in this folder:

```bash
npm run dev       # watch build, unminified
npm run check     # vue-tsc, then tsc over the tests
npm test          # vitest
npm run build
npm run validate
```

## License

[MIT](https://github.com/dkrutsko/directus-extensions/blob/main/packages/color-picker/LICENSE)
