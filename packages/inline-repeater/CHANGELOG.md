# Changelog

## 1.0.1

- First release published by the manual Publish workflow through npm trusted publishing, which validates the trusted publisher configuration. No functional changes.

## 1.0.0

- Initial release. The **Inline Repeater** interface (`inline-repeater`) for `json` fields: the stock Repeater with its rows edited in place. A row opens where it is, like an accordion, and shows the stock form of its sub-fields, so several rows can be open at once and nothing opens in a drawer.
- It stores what the stock Repeater stores, a JSON array of objects or `null`, and reads its options `fields`, `template`, `addLabel`, `sort`, `limit` and `placeholder`, so a field can go from one interface to the other and back.
- Rows are reordered by dragging the handle with a mouse, a pen or a finger, with Alt and the arrow keys, or from the menu of a row, which also duplicates it. Removing a row asks first unless the field says not to.
- Opening Rows (`expand`: `multiple` or `single`): any number of rows, or one row at a time, where the row which is opened stays where it is on the page while the other closes. Expand All and Collapse All under a list of several rows can be switched off (`toggleAll`).
- Starting Rows (`start`: `closed`, `first` or `opened`, the values of the stock Accordion): every row closed, the first row open or all rows open when an item is opened. What is opened and closed afterwards stays so through a save.
- Sort keeps the rows in the order of one sub-field, numbers by their amount, also where a Big Integer or a Decimal stores them as text, with text which is no number after them, and text in the order of the user's language. A row whose sort value is being edited stays in place until it is closed or another field takes the focus. The settings say when the sub-field it names is no longer there.
- Limit, a whole number of one or more, stops rows from being added and copied, and the field says how many rows it has of how many.
- Required sub-fields are enforced while the field is drawn in the form: a closed row which lacks a value is marked, and the notice of the item names the row and the sub-field, also for a repeater inside a repeater.
- The settings of a sub-field take its key, type, width, a default value, whether it is required, read-only or hidden, a note, and an interface and a display with their options. Sub-fields without a key, or with a key which is used twice, are named in the settings.
- The **Inline Repeater** display (`inline-repeater`) for layouts: the summaries of the first rows on one line, each value drawn by the display of its sub-field, and how many more rows there are, or the number of rows alone. It reads the sub-fields and the template of the field's interface, also of the stock Repeater, and keeps a template of its own under the key of the stock Formatted JSON value display. In the header of a row it shows a repeater inside the row, up to its limit.
- Its texts follow the app's where the app has them, and a project can translate the others in Settings, Translations.
- Light, dark and custom themes, right-to-left languages, a contrast theme of the system and reduced motion are all followed.
- Targets Directus `^11.15.0`. Built against 11.17.4 and tested in Chromium.
