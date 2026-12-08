# directus-extension-json-relations

[![npm](https://img.shields.io/npm/v/directus-extension-json-relations)](https://www.npmjs.com/package/directus-extension-json-relations)
[![license](https://img.shields.io/npm/l/directus-extension-json-relations)](https://opensource.org/licenses/MIT)

A relational field for [Directus](https://directus.io) without a relation: **Relations (JSON)** links a field to items of one or more collections and keeps the links as a JSON list on the item itself. There is no junction collection and nothing to set up in the data model beyond the field. In the form it does what Many to One, Many to Many and Builder (M2A) do, and three things they cannot: **fields on each link** which are kept in the value, **picking items through another item** (people, picked from a team), and use as a **field of a Repeater**. A display draws the labels in tables.

![An item form with three fields. "Owner" lists a team and three people, two of them marked "from Lantern", with a menu button "Add item" under it. "A single link" holds one person with icons to replace and to remove. "A single link with fields" holds one person with the prefix "Lead:" and a small form under it with a role and a share](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/json-relations/docs/images/form-light.png)

It is the right field where a link needs no integrity in the database: an owner, a list of related things, a reference in a block of content. It is the wrong one where the database must guarantee the link, or where the API has to filter by it. [Known gaps](#known-gaps) says what a field without a relation gives up.

## Installation

Choose one:

- **Marketplace.** In Directus go to Settings, Marketplace, search for `json-relations` and install. App-only extensions such as this one are listed under the default `MARKETPLACE_TRUST` setting.
- **npm.** In the project that runs Directus run `npm install directus-extension-json-relations`. Directus discovers extensions listed in the root `package.json` on startup.
- **Local folder.** Run `npm pack directus-extension-json-relations`, unpack the archive into `<EXTENSIONS_PATH>/directus-extension-json-relations` (`EXTENSIONS_PATH` defaults to `./extensions`) with `tar -xzf directus-extension-json-relations-*.tgz --strip-components 1 -C <that folder>`, then restart Directus. The archive holds `package.json` and `dist/`, which is all Directus needs at run time.

Restart Directus after an install by npm or into a folder, and reload the Data Studio, which fetches extensions once when it starts. Under Settings, Extensions the package shows as **directus-extension-json-relations**, with an interface and a display.

## Quick start

1. In Settings, Data Model, create a field and choose **Relations (JSON)**, in the "Relational" group. The field is of the type JSON.
2. Under **Collections** tick the collections the field links to.
3. Save. In an item, **Add item** opens the picker of the collection, or a menu of them.

The field stores what it links to, in the order shown:

```json
[
    { "collection": "teams", "item": "3" },
    { "collection": "people", "item": "42" }
]
```

For the table, choose the display **Relations (JSON)** for the field. It is the one the interface recommends.

## Options

The options are in four sections. An option which means what an option of a stock interface means has its key.

### Collections

| Option | Key | Default | What it does |
|---|---|---|---|
| Collections | `collections` | none | The collections an entry can link to. Their order is the order of the menu to add entries. Required. |
| Collection Settings | `collectionSettings` | none | One row for each collection which needs more than the defaults. See below. |

A row of **Collection Settings**:

| Option | Key | Default | What it does |
|---|---|---|---|
| Collection | `collection` | none | One of the Collections of the field. |
| Direct Selection | `direct` | on | Whether items can be picked directly. Off leaves picking through. |
| Display Template | `template` | none | The label of an item. Empty uses the display template of the collection, then the primary key. |
| Filter | `filter` | none | Limits the items which can be picked. `{{ field }}` is the value of that field in the form the interface is in, as in the filter of the stock Many to One. |
| Pick Through | `through` | none | A collection to pick through: an item of it is picked first, then items which belong to it. |
| Through Field | `throughField` | none | A One to Many, Many to Many or Many to Any field of the through collection which lists the items. |
| Through Filter | `throughFilter` | none | For what no field lists: a filter on the collection in which `{{ $THROUGH }}` is the key of the item picked through. |

### Items

| Option | Key | Default | What it does |
|---|---|---|---|
| Maximum Items | `maxItems` | no limit | The most entries the field takes. With 1 it looks and works like a Many to One. |
| Allow Duplicates | `allowDuplicates` | off | Whether the same entry can be in the field twice. |
| Selecting Items | `enableSelect` | on | Whether existing items can be picked. |
| Creating Items | `enableCreate` | off | Whether a new item can be made from the field. It is saved at once: see [Known gaps](#known-gaps). |
| Sort | `enableSort` | on | Whether entries can be dragged into another order. |
| Item link | `enableLink` | off | Gives each entry a link to the page of its item. |

### Display

| Option | Key | Default | What it does |
|---|---|---|---|
| Per Page | `limit` | 15 | How many entries a page of the field shows. |
| Items Shown When Read-only | `viewLimit` | -1 | A read-only field has no pagination: it shows this many entries and says how many follow. -1 lists all. |
| Prefix | `prefix` | none | Shown before each item, made of the entry itself: `{{ fields.role }}` is the value of the extra field `role`. |
| Add Button Label | `addLabel` | "Add item" | What the button to add entries says. |

### Extra Fields

| Option | Key | Default | What it does |
|---|---|---|---|
| Edit Fields | `fields` | none | Fields of each entry, kept in the value beside the link. Each has a key, a type, an interface and its options, as a field of a stock Repeater has, and is stored in the same shape. |

## Recipes

The demo of the package has each of these as a field (see [Development](#development)).

### An owner: a team, people of a team, or people

One field for what would otherwise take a Many to One and two junctions. People can be picked directly, or from the members of a team.

```json
{
    "collections": ["teams", "people"],
    "collectionSettings": [{ "collection": "people", "through": "teams", "throughField": "members" }]
}
```

The menu to add entries then has "Teams", "People" and "People from Teams". An entry which was picked through a team remembers it, and shows it: "Ada Lindqvist · from Harbour".

### A single link

```json
{ "collections": ["people"], "maxItems": 1 }
```

One item, with an icon to replace it and one to remove it. The value is still a list, with one entry.

### A role on each link

```json
{
    "collections": ["people"],
    "prefix": "{{ fields.role }}:",
    "fields": [{ "field": "role", "name": "role", "type": "string", "meta": { "field": "role", "type": "string", "interface": "input" } }]
}
```

Each entry gets an icon which opens its fields in a drawer. The value keeps them beside the link, `{ "collection": "people", "item": "17", "fields": { "role": "Backup" } }`, and the prefix shows the role before the name.

### A link in each row of a Repeater

In the Edit Fields of a stock Repeater, add a field of the type JSON and choose **Relations (JSON)** as its interface: it is offered there because it is not a relational interface. With a maximum of 1, the fields of the one link are shown under it, so a row needs no drawer inside its drawer.

## Picking through

**Pick Through** names the collection which is picked first. What belongs to the item which was picked is said in one of two ways, or both:

- **Through Field** is a relational field of that collection which lists the items: a One to Many, a Many to Many or a Many to Any. The picker then offers the items the field lists.
- **Through Filter** is a filter on the collection of the entries, in which `{{ $THROUGH }}` stands for the key of the item which was picked. `{ "team": { "_eq": "{{ $THROUGH }}" } }` offers the people whose team it is.

The entry stores the item it was picked through as `via`. It is a part of what the entry is: the same person picked through two teams is two entries, and both can be in a field which does not allow duplicates.

## The display

**Relations (JSON)** as a display draws the labels of the first entries as chips, and "+2 more" for the rest. It uses the templates and the prefix of the field's interface, so they are set once.

| Option | Key | Default | What it does |
|---|---|---|---|
| Format | `format` | Labels | Labels, or the number of entries alone ("3 Items"). |
| Labels Shown | `limit` | 3 | How many labels are drawn before the rest is summed up. |

![A table with the columns "Owner" and "A single link". The first row shows the chips "Harbour", "Dov Halloran (Lamplighter)" and "Esme Tanaka (Signaller)" and then "+1 more", the second one chip, and the third the dash of Directus for a field which holds nothing](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/json-relations/docs/images/display-light.png)

A table asks for the items behind its labels together: one request for each collection, whatever the number of rows.

## Editing

- **Adding.** With one way to add, a button; with several, a menu. The picker leaves out what the field already holds, unless duplicates are allowed. A selection which would go over Maximum Items is cut to what fits, with a notice.
- **Reordering.** Drag the handle of an entry. With the keyboard, focus the handle and press the up or down arrow.
- **Opening.** A click on an entry opens its item in a drawer. In a read-only field the drawer cannot be edited, and the entries still open.
- **Removing.** The cross at the end of an entry takes the link away, never the item.
- **What cannot be loaded.** An entry whose item was deleted, or which this user may not read, shows its key and "unavailable". An entry of a collection which the field no longer allows is marked with a warning. Both stay until someone removes them.

## Themes

Everything is drawn with the stock components of Directus and the tokens of its theme, so the field follows the light, the dark and any custom theme.

![The same form in the dark theme](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/json-relations/docs/images/form-dark.png)

## What the field stores

A list of entries, or `null` for a field which links to nothing. Each entry has `collection` and `item`, the primary key as text; optionally `via`, the item it was picked through; and optionally `fields`, the values of its extra fields. The order of the list is the order of the entries. The full reference, with the rules for reading and writing it from outside, is [docs/format.md](https://github.com/dkrutsko/directus-extensions/blob/main/packages/json-relations/docs/format.md).

## Known gaps

There is no relation behind the field, and these follow from it. [docs/design.md](https://github.com/dkrutsko/directus-extensions/blob/main/packages/json-relations/docs/design.md) has the reasons.

- **No referential integrity.** Deleting a linked item leaves its entry behind. The field shows it as unavailable.
- **Nothing on the server enforces the options.** Maximum Items, the allowed collections, required extra fields and that the items exist are checked in the form only. A write through the API skips all of it.
- **Linked items are saved at once.** An item which is made or changed from the field is saved when its drawer is confirmed, not with the item the field is on, and cancelling that does not undo it. The drawer says so, and Creating Items is off by default.
- **No querying through the field.** The API cannot expand the links (`fields=owner.name`), filter by them or follow them back. A text search with `_contains` is the closest.
- **Permissions are those of the linked collections.** A user who may not read one sees the keys of its entries.
- **One collection to pick through for each collection.** People can be picked through teams, but not also through projects.

## Compatibility

Built and tested against Directus 11.17.4. The `host` range starts at 11.15.0, but only 11.17.4 has been tested. Tested in Chromium; the dark theme was checked by hand.

## Development

This package lives in the [directus-extensions](https://github.com/dkrutsko/directus-extensions) repository, whose README covers the setup, the test Directus and releasing. After `npm install` in the repository root, run these in this folder:

```bash
npm run dev       # watch build, unminified
npm run check     # vue-tsc, then tsc over the tests
npm test          # vitest
npm run build
npm run validate
```

`npm run sandbox` in the repository root starts a Directus with a demo of this extension under **Demos, Relations (JSON)**: teams, people, and a field for each set-up above.

## License

[MIT](https://github.com/dkrutsko/directus-extensions/blob/main/packages/json-relations/LICENSE)
