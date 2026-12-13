# Changelog

## Unreleased

- Initial release: the **Color Picker** interface for string fields. A color plane and a slider which holds one of hue, saturation, brightness, red, green or blue, every component as a number which is dragged or typed, with a choice of how a drag changes it, the hex color, an opacity, the default colors of the stock Color interface, presets, the colors picked last where a field asks for them, the eyedropper of the browser, and the new color above the old one. A double click on a preset selects it. A color can be typed or pasted in any form CSS has for one. The picker opens beside its field or in the middle of the window, by an option. It stores `#RRGGBB` or `#RRGGBBAA`, as the stock Color interface does, and reads that interface's `opacity` and `presets`. Its texts follow the app's where the app has them, and a project can translate all of them in Settings, Translations.
