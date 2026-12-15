# Changelog

## 1.0.1

- First release published by the manual Publish workflow through npm trusted publishing, which validates the trusted publisher configuration. No functional changes.

## 1.0.0

- Initial release. The **Color Picker** interface (`color-picker`) for `string` fields which hold a color: a color plane and a slider which holds one of hue, saturation, brightness, red, green or blue, with the new color above the old one.
- Every component is a number which is dragged or typed, with a choice of how a drag changes it. The hex color is beside them, and an opacity where the field takes one.
- The box of the field takes a color which is typed as a hex color, as `rgb(…)`, `hsl(…)` or a name. The hex box of the picker takes hex digits which are typed, and a color in any of those forms which is pasted.
- The button which copies the hex color opens a menu, when held, to copy the color as `rgb(…)` or `hsl(…)`.
- Swatches at the foot of the picker: the default colors of the stock Color interface, the presets of the field, and the colors picked last where a field asks for them. A double click on one selects it.
- The contrast: a field can name colors, such as white and black, or other fields of the item, and the picker shows the contrast ratio of WCAG 2 of the new color with each. A click on a contrast which is not enough for text picks the nearest color which is.
- The eyedropper of the browser, where it has one.
- The picker opens beside its field or in the middle of the window, by an option. Escape cancels, and Enter with Ctrl or Cmd selects.
- It stores `#RRGGBB` or `#RRGGBBAA`, as the stock Color interface does, and reads that interface's `opacity` and `presets`, so a field can go from one to the other.
- Its texts follow the app's where the app has them, and a project can translate the others in Settings, Translations.
- Targets Directus `^11.15.0`. Built against 11.17.4 and tested in Chromium.
