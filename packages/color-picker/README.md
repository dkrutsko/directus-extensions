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

The field shows the color and its hex text. A click on the color opens the picker beside the field, or in the middle of the window: see the option "Placement". The text can also be typed, as a hex color or as `rgb(…)`, `hsl(…)`, `hwb(…)`, a name such as `tomato` or a `color-mix(in srgb, …)` of those, which is stored as the hex color it comes to. A color in another color space, such as `oklch(…)`, `lab(…)` or `color(display-p3 …)`, is not taken, and neither is one which depends on where it is used: a variable, `currentcolor`, a color of the system. A hex color with three or six digits (four or eight where the field takes an opacity), with or without the `#`, is taken as soon as it is whole. The cross empties the field.

### The picker

- **The plane and the slider.** The letter in front of a number puts that component on the slider: H, S and B for hue, saturation and brightness, R, G and B for red, green and blue. The plane then shows the other two of the same three. Click or drag in either; with the keyboard, the arrow keys move the mark by one step and with Shift by ten. On the slider, Page Up and Page Down move it by ten and Home and End go to its ends; on the plane, Page Up and Page Down move the mark up and down by ten, and Home and End go to its left and right ends.
- **The numbers.** Drag a number sideways to change it, or click it and type. With Shift a drag is ten times finer, except with the input method "Position", where the number is where the pointer is. While a number is typed, the arrow keys step it (with Shift by ten, as Page Up and Page Down do), Enter keeps it and Escape puts back what was there. The wheel steps the number under the pointer. The line under a number shows where it is in its range. How a drag changes a number is the option **Input Method**, below.
- **The hex color.** Type a hex color, or paste a color in any of the forms the field takes, such as a hex color with or without the `#`, `rgb(…)`, `hsl(…)` or a name. The button in front of it copies the color, with its `#`. A browser copies only on a page served over https, or on `localhost`; elsewhere the button does nothing. Held down, the button opens a menu to copy the color in another form: as a hex color, as `rgb(…)` or as `hsl(…)`, each with the opacity of a color which is not solid (`rgba(…)`, `hsla(…)`). Keep the button held, move to a form and let go there to copy it, or let go on the button and click a form. A right click on the button and the Down key open the menu too. `hsl(…)` is written in whole numbers, which cannot say every color, so a color copied in that form may come back a step off.
- **New and old.** The upper color is the one being picked, the lower one the color the field has. A click on the old color goes back to it. A click on the new color makes it the one to compare with, for a second round. Where the field takes an opacity, each is shown twice: solid, and beside that as clear as it is, over a pattern of checks.
- **The contrast.** Where the field names colors to compare with (the option **Contrast Colors**), a line under the numbers shows how well the new color reads on each: two letters in the two colors, the contrast ratio of WCAG 2, and a sign for what the ratio is enough for. Two ticks: any text (7:1, level AAA). One tick: text (4.5:1, level AA). A large letter: large text only (3:1). A cross: no text. The tooltip says the same in words, with the name of the color. A contrast which is not enough for text (under 4.5:1) is a button: a click picks the nearest color of the same hue which is enough, darker or lighter, whichever is the smaller change. A color which is so clear that none of its opacity would be enough has no such button. Making one contrast enough can cost another, which the line then shows. The line has five places of one width, so nothing in it moves while a color is picked. The ratio is cut and not rounded, so one of 4.499 reads 4.49:1 and not 4.50:1. A color which is not solid is measured as it shows on the other color. A color to compare with can be the color of another field of the same item, such as the background a text color is for: the picker takes what that field shows in the form, saved or not.
- **The presets and the recent colors** are at the foot of the picker: the default colors, the presets of the field and, where the field asks for them, a thin line and the colors which were picked last. One click picks one, and a double click picks it and closes the picker, as Select does. With the keyboard they are one stop of the Tab key, and the arrow keys, Home and End move among them.
- **The eyedropper** picks a color from anywhere on the screen. It is the browser's own, and the button is only there in a browser which has one (Chrome and Edge on a computer, at the time of writing).
- **Select** puts the color into the field, and so does Enter with Ctrl or Cmd; **Cancel**, the cross in the corner and Escape leave the field as it was. Nothing changes in the form before Select, and the item is saved as always, with the form.

![The picker opened below its field](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/color-picker/docs/images/placed-light.png)

![Red on the slider: the plane is blue across and green upwards](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/color-picker/docs/images/red-light.png)

![A second color picked from the presets, with its opacity being typed](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/color-picker/docs/images/compare-light.png)

![The contrast of the new color with white, with black and with a third color, and the menu of the copy button](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/color-picker/docs/images/contrast-light.png)

### Options

| Option | Key | Default | What it does |
|---|---|---|---|
| Opacity | `opacity` | off | Adds a fourth number, A, from 0 to 100 percent. The letter A makes the color solid again. |
| Slider | `slider` | `hue` | The component the slider holds when the picker opens: `hue`, `saturation`, `brightness`, `red`, `green` or `blue`. The letters change it at any time, and the picker of a field opens again on the last one used until the page is left. |
| Input Method | `input` | `drag` | How the pointer changes a number: `drag`, `relative` or `position`. See below. |
| Placement | `placement` | `auto` | Where the picker opens: `auto`, `top`, `bottom`, `start`, `end` or `center`. See below. |
| Recent Colors | `recent` | `0` | How many of the colors picked last are offered after the presets, from 0 to 28. With 0 there are none. See below. |
| Default Colors | `defaults` | on | Offers the nine colors of the stock Color interface at the foot of the picker, before the presets of the field. |
| Contrast Colors | `contrast` | none | Up to five colors, each with a name, which the picker shows the contrast of the new color with. They are added as presets are, and stored in the same form: `[{ "name": "White", "color": "#FFFFFF" }]`. An entry can name a **Field** of the same collection, `{ "name": "Background", "field": "background" }`: it then stands for the color that field holds in the item, without its opacity, and its own color, if it has one, is used while that field holds none. Every entry which has a color to show is shown, also two with one color or one field. An entry needs a color or a field: one with neither is left out, and one with a field and no color of its own has nothing to show while that field is empty. With none there is no such line. |
| Preset Colors | `presets` | none | Colors of the field, each with a name, offered at the foot of the picker after the default ones. Fourteen swatches fit in a line beside the buttons, and more wrap into further lines. The first 60 are shown, and a name is cut after 80 characters. |

`opacity` and `presets` are the keys of the stock Color interface, in the same form, so a field keeps them when its interface changes from one to the other. The default colors are the nine which that interface offers a field without presets, under the same names. Here they are an option of their own: a field has them until **Default Colors** is turned off, together with its own presets. A default color which is also a preset of the field is offered once, under the name the field gives it. The stock interface offers its nine only to a field without presets, so a field which comes from there with presets of its own offers more here than it did, until the option is turned off.

The input methods:

- **"Drag":** the number moves by as much as the pointer moves, from wherever it is pressed.
- **"Relative":** the same, with the pointer held in its place for the drag where the browser allows it, so the drag has no edge of the screen to run into. The browser may say for a moment how to get the pointer back; Escape ends the drag and puts back the number from before it. Where the browser does not lock the pointer, and for a finger, this is "Drag".
- **"Position":** the number is where the pointer is along its field, as on a slider: the start of the field is 0 and its end the largest value.

With every method a press which goes nowhere is a click, which lets the number be typed.

The placements:

- **"Automatic":** beside the field, where there is room: below it, else above it, else on the side of it which has more room.
- **"Top", "Bottom", "Start", "End":** on that side of the field. Start and End follow the direction of the text. Where that side has no room, the picker takes the opposite side, and then one of the other two.
- **"Center":** in the middle of the window, wherever the field is.

Beside its field the picker keeps a small gap, starts where the field starts and stays inside the window. The rest of the page is dimmed as under any dialog, but the field stays clear, so it shows which field the picker belongs to. It is as wide as a field which takes the whole width of a form. It never lies over its field: where no side has room for it, as in a small window, it opens in the middle. It follows the field when the window changes its size.

The recent colors:

- A color is remembered when Select puts it into a field which offers recent colors. The newest is first.
- They are kept in the storage of the browser, under the key `directus-extension-color-picker:recent`, so they are the same for every field which offers them, in every collection, for everybody who uses that browser with that Directus, and they are on no other browser or device. Nothing is sent to the server.
- A field shows as many as its option says, as it would store them: without their opacity where the field takes none, and without the ones it has as presets anyway. Fourteen swatches fit in a line, so 28 are two lines of them. Forty are remembered.
- A field whose option is 0, which is every field until the option is set, shows none, and what is picked in it is not remembered.

### A contrast color

An entry of **Contrast Colors** is added in the options form like a preset. It needs a color or a field, and may have both.

| Setting | Key | What it does |
| --- | --- | --- |
| Name | `name` | What the color is called in the tooltip of its contrast. Required in the form. |
| Color | `color` | A solid color to compare with. Where the entry also has a field, it is the color used while that field holds none. |
| Field | `field` | Another field of the same collection, of the type String. The contrast is then with the color that field holds in the item, as the form shows it: what was saved, what was changed since, or the default value of a field which was never set. The select is not there while the collection is still being created. |

### The options as stored

To set a field up through the API or in a schema file, write this into the `meta` of the field. It is what the settings above store, and every key may be left out:

```json
{
  "interface": "color-picker",
  "display": "color",
  "options": {
    "opacity": true,
    "slider": "hue",
    "input": "drag",
    "placement": "auto",
    "recent": 6,
    "defaults": false,
    "contrast": [
      { "name": "White", "color": "#FFFFFF" },
      { "name": "Background", "color": "#FFFFFF", "field": "background" }
    ],
    "presets": [
      { "name": "Harbor", "color": "#1F6FEB" },
      { "name": "Shade", "color": "#00000066" }
    ]
  }
}
```

A name which is one of the app's translations, written `$t:colors.red`, is shown in the language of the user. The stock Color interface reads `opacity` and `presets` of these and ignores the rest, should the field go back to it.

### Translations

The texts of the field, the picker and the options form are English. The ones Directus has a text of its own for, such as "Cancel", "Opacity", "Preset Colors" and the names of red, green and blue, follow the language of the user without anybody translating them.

To translate the others, or to word any of them differently, add translation strings in **Settings > Translations**: the key from the table below, the language, and the text. A translation of the project comes before the app's own text, and that before the English one. A user reads a translation once it exists for the language of that user; other languages keep what they had.

- `{name}`, `{color}` and `{ratio}` are places for a value: the name of a component or of a color, a hex color, or a contrast ratio such as `4.54:1`. Keep them in the translation, wherever they belong in its sentence.
- The letters in front of the numbers (R, G, B, A, H, S, B) are the same in every language.
- The name and the description of the interface in the list of interfaces are not translated.

| Key | Text in English | The app's own text |
|---|---|---|
| `color-picker.open` | Open the color picker |  |
| `color-picker.placeholder` | Choose a color... | `interfaces.select-color.placeholder` |
| `color-picker.clear` | Clear Value | `clear_value` |
| `color-picker.title` | Pick a color |  |
| `color-picker.cancel` | Cancel | `cancel` |
| `color-picker.select` | Select |  |
| `color-picker.new` | New |  |
| `color-picker.old` | Old |  |
| `color-picker.new_tip` | Compare with this color |  |
| `color-picker.new_label` | New color: compare with this color |  |
| `color-picker.old_tip` | Back to this color |  |
| `color-picker.old_label` | Old color: back to this color |  |
| `color-picker.old_none` | Old color: none |  |
| `color-picker.sample` | Pick a color from the screen |  |
| `color-picker.red` | Red | `colors.red` |
| `color-picker.green` | Green | `colors.green` |
| `color-picker.blue` | Blue | `colors.blue` |
| `color-picker.opacity` | Opacity | `interfaces.select-color.opacity` |
| `color-picker.hue` | Hue |  |
| `color-picker.saturation` | Saturation |  |
| `color-picker.brightness` | Brightness |  |
| `color-picker.plane_hue` | Saturation and brightness |  |
| `color-picker.plane_saturation` | Hue and brightness |  |
| `color-picker.plane_brightness` | Hue and saturation |  |
| `color-picker.plane_red` | Blue and green |  |
| `color-picker.plane_green` | Blue and red |  |
| `color-picker.plane_blue` | Red and green |  |
| `color-picker.on_slider` | {name} on the slider |  |
| `color-picker.solid` | Make the color solid |  |
| `color-picker.copy_label` | Copy the hex color |  |
| `color-picker.copy_tip` | Copy the hex color. Hold for other formats. |  |
| `color-picker.copy_as` | Copy as |  |
| `color-picker.copied` | Copied | `copy_raw_value_success` |
| `color-picker.hex` | Hex color |  |
| `color-picker.contrast` | Contrast |  |
| `color-picker.contrast_with` | {ratio} with {name} |  |
| `color-picker.contrast_aaa` | Enough for any text (AAA) |  |
| `color-picker.contrast_aa` | Enough for text (AA) |  |
| `color-picker.contrast_large` | Enough for large text only |  |
| `color-picker.contrast_low` | Not enough for text |  |
| `color-picker.contrast_large_fix` | Enough for large text only. Click to fix. |  |
| `color-picker.contrast_low_fix` | Not enough for text. Click to fix. |  |
| `color-picker.presets` | Preset Colors | `interfaces.select-color.preset_colors` |
| `color-picker.presets_recent` | Preset and recent colors |  |
| `color-picker.recent_tip` | Recent: {color} |  |
| `color-picker.recent_label` | Recent color {color} |  |
| `color-picker.opacity_note` | Adds an opacity to the picker. A color which is not solid is stored as `#RRGGBBAA`. |  |
| `color-picker.slider` | Slider |  |
| `color-picker.slider_note` | What the slider holds when the picker opens. The plane shows the other two. |  |
| `color-picker.input` | Input Method |  |
| `color-picker.input_note` | How a number is dragged. Relative: the pointer is held in place. Position: its field is a slider. |  |
| `color-picker.input_drag` | Drag |  |
| `color-picker.input_relative` | Relative |  |
| `color-picker.input_position` | Position |  |
| `color-picker.placement` | Placement |  |
| `color-picker.placement_note` | Where the picker opens. Automatic: beside the field, where there is room. Start and End follow the text direction. Without room on any side it opens in the middle. |  |
| `color-picker.recent_colors` | Recent Colors |  |
| `color-picker.recent_colors_note` | How many of the colors picked last are offered after the presets. 0: none. They are kept in the browser. |  |
| `color-picker.default_colors` | Default Colors |  |
| `color-picker.default_colors_note` | Offers the nine colors of the stock Color interface, before the presets of the field. |  |
| `color-picker.contrast_colors` | Contrast Colors |  |
| `color-picker.contrast_colors_note` | Up to five colors, each a fixed one or the color of another field. The picker shows how well the color reads on each, as the contrast ratio of WCAG. |  |
| `color-picker.contrast_field_note` | Compares with the color this field of the item holds. While it holds none, the color of this entry is used. |  |
| `color-picker.presets_note` | Colors of the field, offered under the picker after the default ones. |  |

## What is stored

A string: `#RRGGBB` in capitals, or `#RRGGBBAA` when the field takes an opacity and the color is not solid. An empty field stores `null`. This is the form the stock Color interface stores, so the stock Color display and anything else which reads the field keep working.

A value which was written elsewhere and is no hex color, such as `var(--theme--primary)`, `rebeccapurple` or `rgb(31 111 235)`, is shown as the color the browser makes of it, and the picker opens on that color. Picking a color replaces it by a hex color. A value which names no color of its own, such as `inherit`, `currentcolor` or a variable which is not defined, shows none.

## Accessibility and themes

![The picker in the dark theme](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/color-picker/docs/images/picker-dark.png)

- **Roles.** The color in the box of the field is a button which says that it opens a dialog. In the picker, the plane and the slider are each a `slider` with one stop of the Tab key, whose value names its components and their numbers; the numbers are `spinbutton`s; the swatches are a `toolbar` with one stop; the menu of the copy button is a `menu`. A contrast is an image whose name is its ratio, the color it is with and what it is enough for, or a button with that name where a click can make it enough.
- **Keyboard.** Everything the pointer does has keys: see "The picker" above. Escape cancels, and Enter with Ctrl or Cmd selects.
- **Right-to-left.** Start and End change sides with the direction of the text, so a picker which is placed at the start or the end of its field opens on the other side of it; above or below its field it starts at the right end of the field. The swatches run the other way, as the arrow keys among them do. The plane, the numbers and the hex color read from left to right in every language.
- **Themes.** Colors come from the theme's tokens, so light, dark and custom themes work. The only colors the interface writes itself are the ones which are picked, and the black or white of the marks on the plane and the slider, whichever shows on the color under the mark.
- **Reduced motion.** The only animations are the short ones of a button under the pointer and of a swatch which grows there. Neither plays for a user who asked for less motion.
- **Forced colors.** Under a contrast theme of the system the plane, the slider and every swatch keep their colors, which are what the picker is for; the letter which is on, and the ring of the focus, are in the system's highlight color.
- **Print.** A printed form keeps the color in the box of the field.

Not tested with a screen reader.

## Compatibility

Built and tested against Directus 11.17.4. The `host` range `^11.15.0` is the one every package of the [repository](https://github.com/dkrutsko/directus-extensions) declares, and no other version was tried: not an earlier one of that range, and not Directus 12. It is one app extension of about 67 kB (20 kB gzipped) which imports only `vue` and `@directus/extensions-sdk`: there is nothing to install on the server.

Tested in Chromium only, not yet in Firefox or Safari, not on a touch screen, and not with a screen reader. The eyedropper is in Chrome and Edge on a computer; other browsers show no button for it. A contrast theme was tried as Chrome emulates it, not with a contrast theme of Windows. A language which is written from right to left was tried with Arabic: a picker which is placed at the end of its field opens on the left of it and the swatches run the other way, while the numbers and the hex color read from left to right.

## Limitations

- Colors are red, green and blue with an opacity (sRGB). A color in another color space, such as `oklch(…)` or `color(display-p3 …)`, is neither taken when typed nor shown when it is what a field holds.
- The contrast is the ratio of WCAG 2 with its thresholds for text. It knows nothing of the size or the weight of the text, and it is not APCA, the measure drafted for WCAG 3.
- The contrast with another field is that of a field in the same form. In a repeater or in the drawer of a related item, the form is the one of that row, and this was not tried there.
- A field shows its first 60 presets and five contrast colors.
- Where the field takes no opacity, the opacity of a color is dropped: `transparent` typed into it is stored as `#000000`, and a stored `#RRGGBBAA` shows clear in the box of the field, but the picker opens on it solid and Select stores six digits.
- A value the browser cannot read as red, green and blue shows no color, and the picker opens on black. So does one which is only the color of the text around it: `inherit`, `currentcolor`, also inside a mix, and a variable which is not defined.
- In a language which is written from right to left, the menu of the copy button reaches a little past the picker, and a hex color with letters shows its `#` at the end in the box of the field. The stored value is right.
- The recent colors belong to the browser, not to the user: see the option **Recent Colors**.
- Copying needs https or `localhost`, as the browser will have it.
- The package ships no translations. The name and the description of the interface in the list of interfaces are English in every language; its other texts are the app's where the app has the same text, and English until the project translates them: see "Translations".
- The interface is a form field only. In layouts the value is shown by the display of the field: pick Color.

## Development

This package lives in the [directus-extensions](https://github.com/dkrutsko/directus-extensions) repository, whose README covers the setup, the test Directus and releasing. The test Directus has a demo of the picker with every option, [described in its README](https://github.com/dkrutsko/directus-extensions/blob/main/sandbox/README.md#demos). After `npm install` in the repository root, run these in `packages/color-picker`:

```bash
npm run dev       # watch build, unminified
npm run check     # vue-tsc, then tsc over the tests
npm test          # vitest
npm run build
npm run validate
```

The [changelog](https://github.com/dkrutsko/directus-extensions/blob/main/packages/color-picker/CHANGELOG.md) lists what each release changed.

## License

[MIT](https://github.com/dkrutsko/directus-extensions/blob/main/packages/color-picker/LICENSE)
