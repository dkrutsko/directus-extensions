# directus-extension-inline-repeater

[![npm](https://img.shields.io/npm/v/directus-extension-inline-repeater)](https://www.npmjs.com/package/directus-extension-inline-repeater)
[![license](https://img.shields.io/npm/l/directus-extension-inline-repeater)](https://opensource.org/licenses/MIT)

A repeater interface for JSON fields in [Directus](https://directus.io) whose rows are edited in place, and a display which shows the rows in layouts. The field holds a list of small records of the same shape, such as links, questions and answers or opening hours. Each record is a row which opens where it is, like an accordion, and shows a normal Directus form of its sub-fields, so several rows can be open and compared at once and nothing has to be opened in a drawer. It stores exactly what the stock Repeater stores and reads the same options, so a field can change between the two interfaces in either direction and loses nothing.

![An item form with three repeater fields: a list of links with one row open, questions with a long answer, and opening hours sorted by time](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/inline-repeater/docs/images/form-light.png)

## Features

- **Rows open in place.** A click on a row, or Enter on it, opens the form of its sub-fields under its summary. Any number of rows can be open, and Expand All and Collapse All do it for the whole list. A field can also do without the two buttons, keep one row open at a time, and start with its first row or all rows open. A closed row has no form in the page, so long lists stay quick.
- **A normal form in every row.** The stock form with the stock interfaces: labels, notes, half and full widths, required marks, hidden sub-fields and conditions on the values of the row.
- **Nothing jumps.** What is open belongs to the row, not to its place in the list: rows around it can be added, removed, moved or sorted, and the row being worked on stays open, in place and focused.
- **Reordering three ways.** Drag a row by its handle with a mouse, a pen or a finger; press Alt with the Up or Down key on a row; or use Move up and Move down in the menu of the row.
- **Sorting which waits.** Rows can be kept in ascending order of one sub-field, numbers by their amount and text in the order of the user's language. A row whose sort value is being edited stays where it is on screen and takes its place when it is closed.
- **Required sub-fields which are enforced.** While the field is shown in the form, a row which lacks a required value keeps the item from being saved, the notice says which row and which sub-field ("Links → Row 3 → Service"), and a closed row shows a mark in its header. Where the check does not reach is listed under Limitations.
- **Duplicate, limit, confirmation.** A row can be copied from its menu, the number of rows can be limited, with a count beside the add button, and removing a row asks first unless it is told not to.
- **Read-only done properly.** In a read-only field and in the comparison of revisions the rows still open, so their content can be read, and nothing can be changed.
- **Keyboard, and names for screen readers.** Every control of a row is a real button whose name includes the row, the open state is announced, the app's focus ring shows everywhere, and a move by keyboard says the new position. The handle is for the pointer only: the keyboard and the menu move a row without it.
- **The same data and options as the stock Repeater.** A JSON array of objects, or `null`; `fields`, `template`, `addLabel`, `sort`, `limit` and `placeholder` with the stock meaning. A field goes there and back without a change to any item: see "Coming from the stock Repeater, and going back".
- **Looks like Directus** in light, dark and custom themes, follows right-to-left languages, keeps its states apart under a contrast theme of the system, and does not animate for people who ask for less motion.
- **A display for layouts.** In tables and other layouts a field shows the summaries of its first rows on one line and how many more there are, or the number of rows alone, from the same template as the form and with the displays of the sub-fields.
- **Translatable.** Every text is the app's own where the app has one, and can be translated or reworded in Settings, Translations.
- **Self-contained.** One app bundle of about 58 KB (19 KB gzipped), with the interface and the display, which imports only `vue` and `@directus/extensions-sdk`.

![The same form in the dark theme](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/inline-repeater/docs/images/form-dark.png)

## Installation

Choose one:

- **Marketplace.** In Directus go to Settings, Marketplace, search for `inline-repeater` and install. App-only extensions such as this one are listed under the default `MARKETPLACE_TRUST` setting.
- **npm.** In the project that runs Directus run `npm install directus-extension-inline-repeater`. Directus discovers extensions listed in the root `package.json` on startup.
- **Local folder.** Run `npm pack directus-extension-inline-repeater`, unpack the archive into `<EXTENSIONS_PATH>/directus-extension-inline-repeater` (`EXTENSIONS_PATH` defaults to `./extensions`) with `tar -xzf directus-extension-inline-repeater-*.tgz --strip-components 1 -C <that folder>`, then restart Directus. The archive holds `package.json` and `dist/`, which is all Directus needs at run time, beside this README and the license.

## Usage

1. Restart Directus if you installed via npm or a local folder, and reload the Data Studio, which fetches extensions once when it starts.
2. Settings, Extensions: confirm **directus-extension-inline-repeater** is enabled. It is a bundle of two entries, the interface and the display.
3. Settings, Data Model, open a collection and create a field. Choose **Inline Repeater**, in the "Selection" group. The field is stored as JSON. To use it for a field which already has the stock Repeater, open the field and set **Interface** to **Inline Repeater**: its sub-fields, template, sort, add label, limit and the text for an empty list carry over. Choosing the interface for a new field also suggests the display of the same name (see "The display").
4. Define the sub-fields under **Edit Fields**, and set the options below.

### Options

| Option | Key | Default | Description |
|---|---|---|---|
| Template | `template` | the first sub-field | The summary of a row. A sub-field key in double braces stands for its value, as in `{{service}} · {{url}}`, and a path with dots for a value inside an object, as in `{{address.city}}`. The text between is kept as written. A value is drawn with the display of its sub-field when it has one. |
| "Create New" Label | `addLabel` | "Create New", in the user's language | The text of the button which adds a row. |
| Sort | `sort` | none | Keeps the rows in ascending order of one sub-field. Rows cannot be moved by hand then. Should the sub-field be renamed or removed later, the rows are neither sorted nor movable, and the settings say so until another one, or none, is chosen. |
| Confirm Removal | `confirmRemove` | on | Ask before a row is removed. Off, a click on the remove button removes the row at once. |
| Opening Rows | `expand` | `multiple` | How many rows can be open. "Multiple" (`multiple`): any number. "Single" (`single`): opening a row closes the one which was open, and the page is scrolled so that the row you opened stays where it is. |
| Expand All and Collapse All | `toggleAll` | on | Show the two buttons, which stand under a list of two or more rows. Off, the rows are opened and closed one by one. Not offered with "Single", which never has the two buttons. |
| Starting Rows | `start` | `closed` | Which rows are open when an item is opened. "All Closed" (`closed`): none. "First Opened" (`first`): the first row. "All Opened" (`opened`): every row; not offered with "Single", where it counts as the first row. The values are those of the stock Accordion. What is opened or closed afterwards stays so through a save. |
| Limit | `limit` | none | The number of rows at which no more can be added, 1 or more. Rows above it, written elsewhere, are shown and can be removed. With a limit, the field says how many rows it has of how many ("2 of 3"), in red once it is full, and Duplicate in the menu of a row is switched off at the limit. |
| Edit Fields | `fields` | none | The sub-fields: the keys of a row and the form of a row. |

One more option is read but not offered in the settings, as with the stock Repeater: `placeholder`, the text shown while the list is empty ("No items" by default). Set it in the raw value of the field's options.

![The settings of a field: the template, the label of the add button, the sort, the confirmation, how rows open, the switch for Expand All and Collapse All, how rows start, the limit, and the list of its two sub-fields](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/inline-repeater/docs/images/settings-light.png)

![Two fields with a limit: one with three rows of three, whose count is red and which has no add button, and one with two rows of five](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/inline-repeater/docs/images/limit-light.png)

### Sub-fields

A sub-field is edited as in the settings of the stock Repeater, in a drawer: its key, type, width, a default value, whether it is required, read-only or hidden, a note, and an interface and a display with their options. Every interface which stores its value in the field itself can be used, those of other extensions included, and this interface as well: a row can hold a repeater of its own.

- The label of a sub-field is its key in title case: `first_name` reads "First Name" and `url` reads "URL". A `name` which differs from the key, written into the raw options of a sub-field, is used in its place, in title case as well.
- The value of a sub-field is whatever its interface writes: text, a number, a boolean, a list or an object.
- **Default Value** is what a new row starts with. It is typed as text and read by the type of the sub-field: a number for Integer and Float, the digits as text for Big Integer and Decimal, which Directus hands over as text so that no digit is lost, `true` or `false` for a boolean, JSON for the types which hold a list or an object, and the text itself for the others. Change the type, and the same text is read by the new one. It is stored as `schema.default_value` of the sub-field. A row which was stored before a sub-field had its default takes the default with its first edit.
- **Readonly** shows the value in the form of a row without letting it be edited, and **Hidden** keeps the sub-field out of that form while its value stays in the row. They are stored as `meta.readonly` and `meta.hidden`.
- Conditions can only be written by hand, in the raw value of the options: `meta.conditions` of a sub-field, which are checked against the values of the row. The settings form keeps them when it is used afterwards.
- Every sub-field needs a key of its own. One without a key, or with a key which an earlier sub-field has, is left out of the rows, and the settings say so above the list.

![The drawer of a sub-field: its key and type, width and default value, the three switches, a note, the interface with its options, and the group of the display, which is closed](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/inline-repeater/docs/images/subfield-light.png)

### The options as stored

To set a field up through the API or in a schema file, write this into the `meta` of the field. It is what the settings above store, and the shape the stock Repeater stores its sub-fields in:

```json
{
  "interface": "inline-repeater",
  "display": "inline-repeater",
  "special": ["cast-json"],
  "options": {
    "template": "{{service}} · {{url}}",
    "sort": "service",
    "limit": 5,
    "confirmRemove": false,
    "expand": "multiple",
    "toggleAll": false,
    "start": "opened",
    "fields": [
      {
        "field": "service",
        "name": "service",
        "type": "string",
        "meta": {
          "field": "service",
          "type": "string",
          "interface": "select-dropdown",
          "width": "half",
          "required": true,
          "options": {
            "choices": [
              { "text": "Video", "value": "video" },
              { "text": "Photos", "value": "photos" }
            ]
          }
        },
        "schema": { "default_value": "video" }
      },
      {
        "field": "url",
        "name": "url",
        "type": "string",
        "meta": { "field": "url", "type": "string", "interface": "input", "width": "half" }
      }
    ]
  },
  "display_options": { "format": "{{service}}", "limit": 2 }
}
```

- Every option can be left out, and the settings store none which was not set. One with a value it does not know counts as its default.
- `expand` is `multiple` or `single`, and `start` is `closed`, `first` or `opened`. `confirmRemove` and `toggleAll` are on unless they are `false`.
- `limit` is a whole number from 1. Without one, or with a number below 1, there is no limit.
- A sub-field repeats its key and its type in `meta`, as the stock Repeater writes them. Its `meta` also takes `readonly`, `hidden`, `note`, `conditions`, and `display` with `display_options`; `schema` is only there for a default value.
- `placeholder`, the text of an empty list, has no input in the settings and is only set here: `"placeholder": "No links yet"`.
- `display_options` belongs to the display (see "The display"), which needs none of them: `show` is `rows` or `count`, `format` a template and `limit` a whole number from 1.

### Recipes

**A list of links.** Two sub-fields side by side, `service` with the Dropdown interface and `url` with Input, both half width, and the template `{{service}} · {{url}}`.

**Questions and answers.** `question` with Input and `answer` with Textarea, and the template `{{question}}`: the closed rows read like a table of contents, and the answer shows when a row is opened.

**Opening hours in order.** `days`, `opens` and `closes`, the template `{{days}}: {{opens}} to {{closes}}`, and **Sort** set to `opens`.

**A list in a list.** A sub-field `items` of type JSON whose interface is Inline Repeater again, with sub-fields of its own.

## The display

To show the rows in the table, the cards and the other layouts, open the field in Settings, Data Model and choose **Inline Repeater** under **Display**. It works without any of its options being set: it reads the sub-fields and the template of the field's interface, so it also serves a field of the stock Repeater.

| Option | Key | Default | Description |
|---|---|---|---|
| Show | `show` | `rows` | "Row Summaries" (`rows`): the summaries of the first rows on one line, one after the other, then how many more rows there are. A summary is the template with each value drawn by the display of its sub-field. Where the column ends they are cut off with an ellipsis, and the number of the rest stays. "Number of Rows" (`count`): how many rows there are, in the app's words ("3 Items"). |
| Display Template | `format` | the template of the interface | The summary of a row in layouts, where it should differ from the one in the form. It is the key the stock Formatted JSON value display stores its template under, so a field which changes from that display to this one keeps its template, and the other way round. |
| Rows Shown | `limit` | 3 | How many summaries are shown. The rows after them are summed up as "+2 more". |

- A field without rows shows the app's sign for no value.
- A row whose summary is empty is named by its place ("Row 2"). Where there is no template at all, because the field has no sub-fields, the rows are counted.
- A summary is drawn as the header of a row in the form is: each value through the display of its sub-field, so a choice shows its label and a boolean its icon.
- Elements of the list which are not objects have no summary. They are left out of the summaries and of "+2 more", and counted by "Number of Rows".
- A value which is not a list is shown as the text it is.
- **In a template** (the display template of a collection, of a related item, or the title of a card) Directus hands a display the rows of a list one at a time. Each row is then shown by its summary, one after the other; "Number of Rows" and "+2 more" do not apply there, since no row knows of the others, and neither does **Rows Shown**.
- **In the header of a row** of this interface, a repeater inside the row which has this display stops after as many of its rows as **Rows Shown** says, without saying how many it left out.

![The table layout with a column of summaries which ends in "+2 more", a column of labels and ticks drawn by the displays of the sub-fields, and the number of rows](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/inline-repeater/docs/images/display-light.png)

## Working with rows

- **Open and close:** click the row, or press Enter or Space on it. Up and Down move between the rows of the field, Home and End go to the first and the last.
- **Add:** the button under the list appends a row, opens it and puts the cursor into its first input.
- **Remove:** the button at the end of the row. It shows a bin when it asks first and a cross when it does not.
- **Duplicate, Move up, Move down:** in the menu of the row (the three dots).
- **Reorder:** drag the handle at the start of the row; Escape during a drag puts the row back. Or press Alt+Up or Alt+Down on the row.
- **Sorted fields** have no handle and no moves. The list is stored in order with every change; the open row moves to its place on screen when it is closed, or when another field takes the focus.

![A row dragged by its handle past the row below it, which has moved up, with a dashed gap where the row will land](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/inline-repeater/docs/images/reorder-light.png)

### Required sub-fields

A required sub-field shows the asterisk in the form of the row. A value counts as missing when it is `null`, or when the row has no such key and the sub-field has no default value, which is what Directus asks of a required field of the item itself; an empty list and an empty text are values. While the field is drawn in the form and any of its rows lacks a required value, the item cannot be saved, and the notice at the top of the form names the field, the row and the sub-field. Rows are counted from 1 as they are shown, and those of a repeater inside a row as they are stored. A closed row which lacks a value has a red mark in its header. For a repeater inside a repeater the notice gives the whole way, as in "Sections → Row 1 → Items → Row 3 → Label".

The check has limits, which the Limitations below spell out: a field which is not drawn is not checked, nor is a sub-field whose conditions decide whether it is required.

![A field with two closed rows, the second of which has a red mark in its header beside its menu](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/inline-repeater/docs/images/required-row-light.png)

![The notice of an item which was not saved: one line for a row without its email address, one for an item of a section without its label](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/inline-repeater/docs/images/required-light.png)

## The value

The field holds a JSON array with one object per row, keyed by the sub-field keys, in the order of the rows. When the last row is removed the field holds `null`, not an empty array. An empty array which was written elsewhere is shown as a field without rows and left as it is.

```json
[
  { "service": "video", "url": "https://example.com/watch/harbour-walk" },
  { "service": "photos", "url": "https://example.com/albums/spring" }
]
```

- A new row holds the default values of its sub-fields and nothing else; without defaults it is `{}` until something is entered. A row which is edited is given the defaults it lacks.
- Keys of a row which the settings do not define are kept through every edit, move and sort.
- With **Sort**, the stored array is sorted on every change: numbers by their amount, text in the order of the user's language with "10" after "9", rows without a value last, and rows with equal values in the order they had. Where the sub-field has a number type (Integer, Big Integer, Float or Decimal) its values are compared as numbers also when they are stored as text, as Big Integer and Decimal are, so "-10" comes before "-2" and "0.25" before "0.5", and text there which is no number comes after all the numbers. A value which arrives unsorted is shown as it is and stored sorted with the first change.
- A value which is not a list (text, a number, an object) is shown with a warning and left alone. The add button asks before it replaces it.
- Elements of the list which are not objects are shown as rows without a summary. They cannot be opened, can be moved and removed, and are otherwise stored as they are.

This is the format of the stock Repeater, so nothing changes for the API or for anything which reads the field.

## Translations

The texts of the field, of its settings and of the display are English. The ones Directus has a text of its own for, such as "Create New", "Expand All", "Duplicate", "Cancel" and most labels of the settings, follow the language of the user without anybody translating them.

To translate the others, or to word any of them differently, add translation strings in **Settings > Translations**: the key from the table below, the language, and the text. A translation of the project comes before the app's own text, and that before the English one. A user reads a translation once it exists for the language of that user; other languages keep what they had.

- `{row}`, `{number}`, `{count}`, `{limit}`, `{fields}`, `{keys}` and `{key}` are places for a value: the summary of a row or its name ("Row 3"), a number, the labels of sub-fields, or keys. Keep them in the translation, wherever they belong in its sentence.
- `inline-repeater.display_items` holds three forms divided by bars: for no rows, for one, and for more. A translation with two forms is read as one and more, and one without a bar serves all.
- A key says where its text stands: one which starts with `display_` belongs to the display, one which starts with `subfield_` to the form of a sub-field in the settings, and the others to the field and its settings.
- The names of the field types in the form of a sub-field are the app's own.
- The names and the descriptions of the interface and of the display in the lists of Data Model are not translated.

| Key | Text in English | The app's own text |
|---|---|---|
| `inline-repeater.add` | Create New | `create_new` |
| `inline-repeater.empty` | No items | `no_items` |
| `inline-repeater.expand_all` | Expand All | `expand_all` |
| `inline-repeater.collapse_all` | Collapse All | `collapse_all` |
| `inline-repeater.limit_count` | {count} of {limit} |  |
| `inline-repeater.no_fields` | This form has no visible fields. | `no_visible_fields_copy` |
| `inline-repeater.incompatible` | The current data is not compatible with the repeater interface and will be overridden when adding items to the repeater | `interfaces.list.incompatible_data` |
| `inline-repeater.row` | Row {number} |  |
| `inline-repeater.actions` | Actions for {row} |  |
| `inline-repeater.duplicate` | Duplicate | `duplicate` |
| `inline-repeater.move_up` | Move up |  |
| `inline-repeater.move_down` | Move down |  |
| `inline-repeater.remove` | Remove Item | `remove_item` |
| `inline-repeater.remove_row` | Remove {row} |  |
| `inline-repeater.moved` | {row} of {count} |  |
| `inline-repeater.missing` | Required value missing: {fields} |  |
| `inline-repeater.value_required` | Value is required | `validationError.required` |
| `inline-repeater.cancel` | Cancel | `cancel` |
| `inline-repeater.remove_question` | Remove "{row}"? |  |
| `inline-repeater.replace_question` | Replace the current value? |  |
| `inline-repeater.replace_copy` | The field holds data which is not a list of rows. Adding a row replaces it. |  |
| `inline-repeater.replace` | Replace |  |
| `inline-repeater.template` | Template | `template` |
| `inline-repeater.template_note` | The summary of a row. A sub-field key in double braces stands for its value. |  |
| `inline-repeater.add_label` | "Create New" Label | `interfaces.list.add_label` |
| `inline-repeater.add_label_note` | The text of the button which adds a row. |  |
| `inline-repeater.sort` | Sort | `interfaces.list.sort` |
| `inline-repeater.sort_manual` | Manual | `interfaces.list.sort_placeholder` |
| `inline-repeater.sort_note` | Keeps the rows in ascending order of one sub-field. Rows cannot be moved by hand then. |  |
| `inline-repeater.sort_missing` | The rows are sorted by {key}, which is not one of the sub-fields. Choose a sub-field, or Manual to move rows by hand. |  |
| `inline-repeater.confirm_remove` | Confirm Removal |  |
| `inline-repeater.confirm_remove_label` | Ask before a row is removed |  |
| `inline-repeater.confirm_remove_note` | Without it, a click on the remove button removes the row at once. |  |
| `inline-repeater.expand` | Opening Rows |  |
| `inline-repeater.expand_multiple` | Multiple |  |
| `inline-repeater.expand_single` | Single |  |
| `inline-repeater.expand_note` | How many rows can be open. Single closes the open row when another is opened. |  |
| `inline-repeater.toggle_all` | Expand All and Collapse All |  |
| `inline-repeater.toggle_all_label` | Show the two buttons |  |
| `inline-repeater.toggle_all_note` | They stand under a list of two or more rows. |  |
| `inline-repeater.start` | Starting Rows |  |
| `inline-repeater.start_closed` | All Closed | `interfaces.group-accordion.all_closed` |
| `inline-repeater.start_first` | First Opened | `interfaces.group-accordion.first_opened` |
| `inline-repeater.start_opened` | All Opened | `interfaces.group-accordion.all_opened` |
| `inline-repeater.start_note` | Which rows are open when an item is opened. What is opened or closed afterwards stays so through a save. |  |
| `inline-repeater.limit` | Limit | `limit` |
| `inline-repeater.limit_none` | No limit |  |
| `inline-repeater.limit_note` | The number of rows at which no more can be added. |  |
| `inline-repeater.fields` | Edit Fields | `interfaces.list.edit_fields` |
| `inline-repeater.fields_note` | The sub-fields of a row. Interfaces which need a relation are not offered. |  |
| `inline-repeater.dropped_no_key` | Sub-fields without a key are left out of the rows: {count}. |  |
| `inline-repeater.dropped_repeated` | A key can be used once. Only the first sub-field is kept for: {keys}. |  |
| `inline-repeater.display_items` | No Items \| One Item \| {count} Items | `item_count` |
| `inline-repeater.display_more` | +{count} more |  |
| `inline-repeater.display_show` | Show |  |
| `inline-repeater.display_show_rows` | Row Summaries |  |
| `inline-repeater.display_show_count` | Number of Rows |  |
| `inline-repeater.display_show_note` | What a layout shows of the rows: the summary of each, or how many there are. |  |
| `inline-repeater.display_format` | Display Template | `display_template` |
| `inline-repeater.display_format_note` | The summary of a row in layouts. Empty: the template of the interface. |  |
| `inline-repeater.display_limit` | Rows Shown |  |
| `inline-repeater.display_limit_note` | What does not fit is summed up as "+2 more". |  |
| `inline-repeater.subfield_key` | Key | `key` |
| `inline-repeater.subfield_key_placeholder` | Enter field name... | `field_name_placeholder` |
| `inline-repeater.subfield_key_note` | What a row stores the value under. |  |
| `inline-repeater.subfield_type` | Type | `type` |
| `inline-repeater.subfield_width` | Field Width | `field_width` |
| `inline-repeater.subfield_width_half` | Half Width | `half_width` |
| `inline-repeater.subfield_width_full` | Full Width | `full_width` |
| `inline-repeater.subfield_default` | Default Value | `default_value` |
| `inline-repeater.subfield_default_note` | What a new row starts with. A number as it is, true or false, and JSON for a list or an object. |  |
| `inline-repeater.subfield_required` | Required | `required` |
| `inline-repeater.subfield_required_label` | Requires value | `requires_value` |
| `inline-repeater.subfield_readonly` | Readonly | `readonly` |
| `inline-repeater.subfield_readonly_label` | Show the value without editing it |  |
| `inline-repeater.subfield_hidden` | Hidden | `hidden` |
| `inline-repeater.subfield_hidden_label` | Keep it out of the form of a row |  |
| `inline-repeater.subfield_note` | Note | `note` |
| `inline-repeater.subfield_note_placeholder` | Enter field note... | `interfaces.list.field_note_placeholder` |
| `inline-repeater.subfield_interface` | Interface | `interface_label` |
| `inline-repeater.subfield_interface_options` | Interface Options | `interface_options` |
| `inline-repeater.subfield_display` | Display | `display_label` |
| `inline-repeater.subfield_display_options` | Display Options | `display_options` |

## Compatibility

Built and tested against Directus 11.17.4. The `host` range `^11.15.0` is the one every extension of this repository declares, and no other version was tried: not an earlier 11.x, and not Directus 12.

Tested in Chromium only, the browser Playwright ships, with a mouse and with emulated touch, not yet in Firefox or Safari, on a real touch device or with a screen reader. Forced colours were tried as Chromium emulates them, not with a contrast theme of Windows.

Refusing to save an item whose rows lack a required value relies on a part of the Data Studio which is not a documented extension API. Should a later release of Directus change it, the rows are still marked, and only the save is not refused.

### Coming from the stock Repeater, and going back

The options `fields`, `template`, `addLabel`, `sort`, `limit` and `placeholder` are those of the stock Repeater, with the sub-fields stored in its shape, and the field holds the same value. To move a field over, open it in Settings, Data Model and change **Interface** from Repeater to Inline Repeater: Directus keeps the options, the rows appear as they are, and no item has to be touched. Changing it back works the same way, at any time.

- Back under the stock Repeater, `confirmRemove`, `expand`, `toggleAll` and `start` stay in the options of the field and are not used. They count again when the field returns.
- The Repeater's `headerPlaceholder`, the title of its drawer for a row without a summary, is kept likewise and not used here, where a row has no drawer.
- A default value, read-only and hidden of a sub-field are stored where the stock form of a row reads them, so the drawer of the stock Repeater follows them as well. Its settings have no inputs for them, though, and write every sub-field anew from what they show: once the sub-fields are edited there, read-only and hidden are kept and the default values are gone.
- The stock Repeater does not check required sub-fields when the item is saved, only in its drawer, and it does not sort numbers which are stored as text by their amount.
- The display works with a field of either interface.

## Limitations

- **No sub-fields which need a relation.** Many-to-one, files, images and lists of related items cannot be stored in a JSON row, and the settings do not offer their interfaces, as in the stock Repeater.
- **Required sub-fields are checked only while the field is drawn in the form.** A field inside a group which is closed, or one which is hidden from the form, reports nothing, so the item is saved with a row which lacks a required value; once the group is opened the save is refused, and closing it lets it through again. The stock Translations and many-to-many interfaces have the same limit. A batch edit of several items has no such check at all.
- **A sub-field whose conditions set "required" is not checked.** When any condition in `meta.conditions` of a sub-field sets `required`, to on or to off, the form of the row still shows or hides the asterisk as the condition says, but that sub-field never refuses the save and never marks its row: whether a condition applies to a row is worked out by Directus, out of reach of an extension. Conditions which only hide a sub-field or make it read-only change nothing.
- **Validation rules of sub-fields are not enforced.** Only "required" is. A rule written into `meta.validation` of a sub-field is ignored.
- **Which rows are open is not remembered,** and a row has no id. Every form starts as **Starting Rows** says, with all rows closed unless the field is set otherwise. Rows stay open through a save of the item, the first save of a new item included. They start again when the form shows another item, or when the list is replaced from outside while the form is open (a revision is restored, another user's change arrives), since nothing says which row of the new list is which. The rows of a repeater inside a row are the exception: after a save they are as the **Starting Rows** of that inner field says, while the row they are in stays open.
- All rows are in the page at once. There is no paging, which is fine for hundreds of closed rows and slow for hundreds of open ones.
- The package ships no translations. The name and the description of the interface in the list of interfaces are English in every language; its other texts are the app's where the app has the same text, and English until the project translates them: see "Translations".
- With **Starting Rows** set to open rows, a sub-field whose interface reports a value of its own as soon as it is drawn marks the item as edited when the item opens, where it otherwise would when its row is opened.
- The display has no list of the rows to open. Where the app asks it for text instead of drawing it, as the calendar layout does for its titles, the values are as they are stored, without the displays of the sub-fields, and "Row 2", "3 Items" and "+2 more" are English.
- In a template Directus hands the display one row at a time (see "The display"), so the rows stand side by side with a space between them, without a limit, and the number of rows cannot be shown. Only the header of a row of this interface stops at **Rows Shown**.
- With one row open at a time, the row which is opened is only held in place while the page can still be scrolled: at the top of the page it moves up as the row above it closes.
- A default value is typed as text. The settings do not check it against the interface of the sub-field, such as the choices of a dropdown.
- Decimals which are stored as text are compared as the numbers JavaScript can hold, so two which differ only after about fifteen digits count as equal. Whole numbers as text are compared in full.

## Development

This package lives in the [directus-extensions](https://github.com/dkrutsko/directus-extensions) repository, whose README covers the setup, the test Directus and releasing. The test Directus has a demo of the interface with every option side by side and one of the display in a table, [described in its README](https://github.com/dkrutsko/directus-extensions/blob/main/sandbox/README.md#demos). After `npm install` in the repository root, run these in `packages/inline-repeater`:

```bash
npm run dev       # watch build, unminified
npm run check     # vue-tsc, then tsc over the tests
npm test          # vitest
npm run build
npm run validate
```

The [changelog](https://github.com/dkrutsko/directus-extensions/blob/main/packages/inline-repeater/CHANGELOG.md) lists what each release changed.

The code is laid out as follows:

- `src/interface.ts` and `src/display.ts` declare the two entries of the bundle, `src/display.vue` is the display, `src/interface.vue` is the list, `src/row.vue` one row with its form, `src/options.vue` the settings form, and `src/preview.ts` the drawing in the interface picker. `src/use-drag.ts` drags a row, `src/use-pin.ts` keeps a row in place while another closes, `src/dom.ts` has the questions to the page and the ids of a row, `src/i18n.ts` reads the app's translations and `src/nested-validation.ts` reports to the item form.
- Everything which needs no browser is in files of its own, which use no Vue, DOM or Directus APIs, so the tests run them in Node: `src/rows.ts` (the value and every change to it), `src/fields.ts` (the sub-fields and the options), `src/sort.ts`, `src/drag.ts` (where a dragged row lands), `src/required.ts` (required sub-fields and what is reported), `src/settings.ts` (the settings forms and what they store), `src/shown.ts` (what the display shows) and `src/texts.ts` (every text and how it is translated).
- `tests` holds the unit tests of those files and the guards of the bundle (`bundle.test.ts`), and `sandbox` the browser tests which run in a real Directus.

## License

[MIT](https://github.com/dkrutsko/directus-extensions/blob/main/packages/inline-repeater/LICENSE)
