# directus-extension-json-relations

[![npm](https://img.shields.io/npm/v/directus-extension-json-relations)](https://www.npmjs.com/package/directus-extension-json-relations)
[![license](https://img.shields.io/npm/l/directus-extension-json-relations)](https://opensource.org/licenses/MIT)

A relational field for [Directus](https://directus.io) without a relation: **Builder (JSON)** links a field to items of one or more collections and keeps the links as a JSON list on the item itself. There is no junction collection and nothing to set up in the data model beyond the field. In the form it does what Many to One, Many to Many and Builder (M2A) do, and three things they cannot: **fields on each link** which are kept in the value, **picking items through another item** (a team, then one of its members, then a duty of that member), and use as a **field of a Repeater**. A display draws the labels in tables.

![An item form with three fields. "Owner" lists a team and three people, two of them with "(Lantern)" after their name, with a menu button "Add item" under it. "A single link" holds one person with icons to replace and to remove. "A single link with fields" holds one person with the prefix "Lead:" and a small form under it with a role and a share](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/json-relations/docs/images/form-light.png)

It is the right field where a link needs no integrity in the database: an owner, a list of related things, a reference in a block of content. It is the wrong one where the database must guarantee the link, or where the API has to filter by it. [Known gaps](#known-gaps) says what a field without a relation gives up.

## Installation

Choose one:

- **Marketplace.** In Directus go to Settings, Marketplace, search for `json-relations` and install. App-only extensions such as this one are listed under the default `MARKETPLACE_TRUST` setting.
- **npm.** In the project that runs Directus run `npm install directus-extension-json-relations`. Directus discovers extensions listed in the root `package.json` on startup.
- **Local folder.** Run `npm pack directus-extension-json-relations`, unpack the archive into `<EXTENSIONS_PATH>/directus-extension-json-relations` (`EXTENSIONS_PATH` defaults to `./extensions`) with `tar -xzf directus-extension-json-relations-*.tgz --strip-components 1 -C <that folder>`, then restart Directus. The archive holds `package.json` and `dist/`, which is all Directus needs at run time.

Restart Directus after an install by npm or into a folder, and reload the Data Studio, which fetches extensions once when it starts. Under Settings, Extensions the package shows as **directus-extension-json-relations**, with an interface and a display.

## Quick start

1. In Settings, Data Model, create a field and choose **Builder (JSON)**, in the "Relational" group. The field is of the type JSON.
2. Under **Collections** press **Add Collection** and choose a collection whose items the field links to. Add more the same way.
3. Save. In an item, **Add item** opens the picker of the collection, or a menu of them.

The field stores what it links to, in the order shown:

```json
[
    { "item": [{ "collection": "teams", "item": "3" }] },
    { "item": [{ "collection": "people", "item": "42" }] }
]
```

For the table, choose the display **Builder (JSON)** for the field. It is the one the interface recommends.

## Collections

![The options of the interface. Under "Collections" a tree of three rows: "Teams", marked "not selectable"; indented under it "Members", which lists People; and indented under that "Duties". Each row has a handle to drag it by, a plus and a cross, and a button "Add Collection" follows. Below, the other options in two columns](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/json-relations/docs/images/options-light.png)

The option **Collections** (`collections`) is a tree, built in the options of the interface:

- **Add Collection** adds a collection at the top. Its items can be linked.
- The **plus** of a row adds, under it, a field of that collection which lists items: a One to Many, a Many to Many, a Many to Any, or another Builder (JSON) field. Items of such a field are picked in two steps, an item of the collection first and then items which its field lists.
- A Many to Any field lists items of several collections, and is offered once for each: "Roster → People" and "Roster → Duties" are two rows, each with its own settings.
- A Builder (JSON) field of that collection is offered the same way, once for each collection whose items can be picked in it. Only a field of the collection itself counts, not one inside its Repeater, and the choices follow the options that field was last saved with.
- A field has a plus of its own, for the fields of the items it lists, as deep as the fields go: a team, one of its members, a duty of that member.
- A collection is offered once, and a field once under its row, or once for each collection it lists. A row is moved among the rows beside it, with everything under it, by dragging its handle, or with the arrow keys while the handle has the focus; the order is the order of the menu to add entries.

A row opens its settings:

| Option | Key | Default | What it does |
|---|---|---|---|
| Collection | `collection` | none | The collection, for a row at the top. |
| Field | `field`, `collection` | none | For a row under another: the field of the row above which lists the items, and the collection of those items. Both are one choice in the form, "Members → People", and a row needs both: one without `collection` is not read. |
| Selectable | `selectable` | on | Whether an item can be picked here. Off leaves the row as a step to what is under it: teams which cannot be linked themselves, only their members. |
| Display Template | `template` | none | The label of an item. Empty uses the display template of its collection, then the primary key. |
| Filter | `filter` | none | Limits the items which can be picked here. `{{ field }}` is the value of that field in the form the interface is in, as in the filter of the stock Many to One. |
| Edit Fields | `fields` | none | Extra fields of each entry picked here, kept in the value beside the link. Each has a key, a type, an interface and its options, as a field of a stock Repeater has, and is stored in the same shape. An entry which lacks a value for a required one is marked with a warning. |

The rows under a row are stored in its `children`.

## Options

| Option | Key | Default | What it does |
|---|---|---|---|
| Maximum Items | `maxItems` | no limit | The most entries the field takes. With 1 it looks and works like a Many to One. |
| Items Shown When Read-only | `viewLimit` | -1 | A read-only field has no pagination: it shows this many entries and says how many follow. -1 lists all. |
| Per Page | `limit` | 15 | How many entries a page of the field shows. |
| Allow Duplicates | `allowDuplicates` | off | Whether the same entry can be in the field twice. |
| Selecting Items | `enableSelect` | on | Whether existing items can be picked. |
| Sort | `enableSort` | on | Whether entries can be dragged into another order. |
| Creating Items | `enableCreate` | off | Whether a new item can be made from the field. It is saved at once: see [Known gaps](#known-gaps). |
| Item link | `enableLink` | off | Gives each entry a link to the page of its item. |
| Prefix | `prefix` | none | Shown before each item, made of its extra fields: `{{ fields.role }}` is the value of the extra field `role`. The extra fields are all a prefix can name. |
| Add Button Label | `addLabel` | "Add item" | What the button to add entries says. |

An option which means what an option of a stock interface means has its key.

## Recipes

The demo of the package has each of these as a field (see [Development](#development)).

### An owner: a team, people of a team, or people

One field for what would otherwise take a Many to One and two junctions. People can be picked directly, or from the members of a team.

```json
{
    "collections": [
        { "collection": "teams", "children": [{ "field": "members", "collection": "people" }] },
        { "collection": "people" }
    ]
}
```

The menu to add entries then has "Teams", "Teams › Members" and "People". An entry which was picked through a team remembers it, and shows it in brackets: "Ada Lindqvist (Harbour)".

### Only the members of a team

```json
{ "collections": [{ "collection": "teams", "selectable": false, "children": [{ "field": "members", "collection": "people" }] }] }
```

A team is picked first, and then people among its members. The team is only the step to them: it cannot be linked itself.

### Three levels

```json
{
    "collections": [
        {
            "collection": "teams",
            "selectable": false,
            "children": [
                { "field": "members", "collection": "people", "children": [{ "field": "duties", "collection": "duties" }] }
            ]
        }
    ]
}
```

A team, one of its members, then duties of that member. A member can be linked as well as a duty; with `"selectable": false` on `members` only a duty could.

### Through a Many to Any field

```json
{
    "collections": [
        {
            "collection": "teams",
            "selectable": false,
            "children": [
                { "field": "roster", "collection": "people", "template": "{{ name }} ({{ job }})" },
                { "field": "roster", "collection": "duties" }
            ]
        }
    ]
}
```

The roster of a team is a Many to Any field of people and duties. Each of the two is a row of its own, and the menu to add entries has "Teams › Roster (People)" and "Teams › Roster (Duties)". Leave one out and only the other can be picked.

### Through another Builder (JSON) field

```json
{
    "collections": [
        {
            "collection": "teams",
            "selectable": false,
            "children": [
                { "field": "contacts", "collection": "people", "template": "{{ name }} ({{ job }})" },
                { "field": "contacts", "collection": "duties" }
            ]
        }
    ]
}
```

A team keeps its contacts in a Builder (JSON) field of its own, which links to people and duties. That field is picked through like a relation: a team first, then the people it links to, or the duties. A link of the team to an item which is gone is not offered.

### A single link

```json
{ "collections": [{ "collection": "people" }], "maxItems": 1 }
```

One item, with an icon to replace it and one to remove it. The value is still a list, with one entry.

### A role on each link

```json
{
    "collections": [
        {
            "collection": "people",
            "fields": [{ "field": "role", "name": "role", "type": "string", "meta": { "field": "role", "type": "string", "interface": "input" } }]
        }
    ],
    "prefix": "{{ fields.role }}:"
}
```

Each entry gets an icon which opens its fields in a drawer. The value keeps them beside the link, `{ "item": [{ "collection": "people", "item": "17" }], "fields": { "role": "Backup" } }`, and the prefix shows the role before the name. The fields belong to the row they are set on: a team which is linked can have other fields than a member of a team.

### A link in each row of a Repeater

In the Edit Fields of a stock Repeater, add a field of the type JSON and choose **Builder (JSON)** as its interface: it is offered there because it is not a relational interface. With a maximum of 1, the fields of the one link are shown under it, so a row needs no drawer inside its drawer.

## Picking through

A row under another in Collections is picked in steps, a drawer for each: an item of the collection, then an item of its field, and so on down to the row which was chosen in the menu. The last step takes any number of items; the steps before it take one.

The entry stores the whole way as one list, `item`: each item it was picked through, with the field of it which lists the next, and the linked item last. The way is a part of what the entry is: the same person picked through two teams is two entries, and both can be in a field which does not allow duplicates. The field shows the way in brackets after the item, "Open the quay (Harbour → Ada Lindqvist)".

## The display

**Builder (JSON)** as a display draws the labels of the first entries as chips, and "+2 more" for the rest. It uses the templates and the prefix of the field's interface, so they are set once.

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
- **What cannot be loaded.** An entry whose item was deleted, or which this user may not read, shows its key and "unavailable". An entry which the options of the field no longer have a row for is marked with a warning. Both stay until someone removes them.

## Themes

Everything is drawn with the stock components of Directus and the tokens of its theme, so the field follows the light, the dark and any custom theme.

![The same form in the dark theme](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/json-relations/docs/images/form-dark.png)

## What the field stores

A list of entries, or `null` for a field which links to nothing. Each entry has `item`, a list: the items it was picked through, each with its `collection`, its primary key as text under `item` and the `field` which lists the next, and the linked item itself last. An item which was picked directly is a list of one. Optionally an entry has `fields`, the values of its extra fields. The order of the list is the order of the entries. The full reference, with the rules for reading and writing it from outside, is [docs/format.md](https://github.com/dkrutsko/directus-extensions/blob/main/packages/json-relations/docs/format.md).

## Known gaps

There is no relation behind the field, and these follow from it. [docs/design.md](https://github.com/dkrutsko/directus-extensions/blob/main/packages/json-relations/docs/design.md) has the reasons.

- **No referential integrity.** Deleting a linked item leaves its entry behind. The field shows it as unavailable.
- **Nothing on the server enforces the options.** Maximum Items, the collections and fields which can be picked, and that the items exist are checked in the form only, and a write through the API skips all of it. A required extra field is asked for in its drawer and its entry is marked while it is missing, but the item saves without it.
- **Linked items are saved at once.** An item which is made or changed from the field is saved when its drawer is confirmed, not with the item the field is on, and cancelling that does not undo it. The drawer says so, and Creating Items is off by default.
- **No querying through the field.** The API cannot expand the links (`fields=owner.name`), filter by them or follow them back. A text search with `_contains` is the closest.
- **A picker takes only so many keys.** What a field holds is kept out of its picker, and what an item lists is kept in, by their keys in the address of a request. A server refuses an address which is too long: with the defaults of Directus that is 275 keys which are UUIDs. An item which lists more cannot be picked through.
- **Permissions are those of the linked collections.** A user who may not read one sees the keys of its entries, is not offered it in the menu to add entries, and is not offered what is picked through it. A field which a template names and the user may not read is left out of the label.

## Compatibility

Built and tested against Directus 11.17.4. The `host` range starts at 11.15.0, but only 11.17.4 has been tested. The tests run in Chromium; they were also run in Firefox and WebKit, where the field works the same. The dark theme was checked by hand. A server which sets `QUERY_LIMIT_MAX` is supported: the field asks for no more rows in one request than it returns.

## Development

This package lives in the [directus-extensions](https://github.com/dkrutsko/directus-extensions) repository, whose README covers the setup, the test Directus and releasing. After `npm install` in the repository root, run these in this folder:

```bash
npm run dev       # watch build, unminified
npm run check     # vue-tsc, then tsc over the tests
npm test          # vitest
npm run build
npm run validate
```

`npm run sandbox` in the repository root starts a Directus with a demo of this extension under **Demos, Builder (JSON)**: teams, people, duties, and a field for each set-up above.

## License

[MIT](https://github.com/dkrutsko/directus-extensions/blob/main/packages/json-relations/LICENSE)
