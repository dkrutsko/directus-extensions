# The stored value

What a Builder (JSON) field stores is public API: other code reads it, and it will not change in a way which breaks a value written today. This page is the reference.

```json
[
    { "collection": "teams", "item": "3f0c9a52-6b1e-4c7d-9a0e-2d5f8b1c4e77" },
    {
        "collection": "people",
        "item": "42",
        "via": [{ "collection": "teams", "item": "3f0c9a52-6b1e-4c7d-9a0e-2d5f8b1c4e77", "field": "members" }]
    },
    {
        "collection": "duties",
        "item": "7",
        "via": [
            { "collection": "teams", "item": "3f0c9a52-6b1e-4c7d-9a0e-2d5f8b1c4e77", "field": "members" },
            { "collection": "people", "item": "42", "field": "duties" }
        ],
        "fields": { "role": "backup", "weight": 2 }
    }
]
```

## The value

- **A list of entries, or `null`.** A field which links to anything holds a list, also when its Maximum Items is 1, so one reader works for every field. A field which links to nothing holds `null`, never `[]`: a new item without a default is `null` already, so there is one empty state.
- **The order of the list is the order of the entries.** There is no `sort` key, which would repeat the position and could disagree with it.

## An entry

| Key | Type | What |
|---|---|---|
| `collection` | string | The collection of the linked item, by its name. |
| `item` | string | The primary key of the linked item. Always text, whatever the type of the key, so a reader with types never meets a mix of numbers and text. |
| `via` | list of steps, optional | The way the entry was picked, for one which was picked through other items. Left out for an item which was picked directly. |
| `fields` | object, optional | The values of the extra fields of the entry, by the key of each field. Left out when the entry has none: a field without a value has no key, and an entry without any has no `fields`. |

A **step** of `via` is an item which was picked on the way, and the field of it which lists what was picked next:

| Key | Type | What |
|---|---|---|
| `collection` | string | The collection of the item. |
| `item` | string | Its primary key, as text. |
| `field` | string | The field of that item which lists the next item of the way, or the entry itself for the last step. |

A field which lists items of several collections, a Many to Any or another field of this interface, needs nothing more: the step names the field, and the next step or the entry names the collection. A step does not say which kind of field it is.

The steps are in the order they were picked in: the first is an item of a collection of the options, and the last is the item which lists the entry. In the example the duty was picked through a team, then through one of its members: `via[0]` is the team, and its field `members` lists the person of `via[1]`, whose field `duties` lists the duty.

**What makes two entries the same one** is `collection`, `item` and `via` together. The same person picked directly, through one team and through another are three entries. `fields` is no part of it.

## Reading it

- **Handle `null`.** And treat `[]` like it, for a value which something else wrote.
- **The item which was linked is the entry,** not a step of its `via`. To ask "which team does this entry come from", read `via[0]`.
- **Keys you do not know may be there.** A later version of the extension may add keys to an entry or a step. The interface keeps every key it does not know through every edit, and a reader should ignore them.
- **Nothing checks an entry against the database.** There is no relation behind the field. An item can be deleted and leave its entry behind, a person can leave the team they were picked through, and a write through the API can hold anything. Read defensively: look the items up, and expect that some are missing.
- **An entry may be one which the options of the field no longer have a place for.** The interface keeps it, marks it and lets a user remove it. It never drops one silently.

## Writing it

A value written by a flow, a script or an import is read by the same rules:

- `item` should be text, in an entry and in a step. The interface also reads a number as its text, and writes text when it next writes the entry.
- An entry which is not an object with a `collection` and an `item`, or whose `via` is there and is not a list of steps, is shown as "Unreadable entry", kept as it is, and can be removed.
- A value which is not a list is kept as one unreadable entry, so the field never writes over it unseen. Text which holds a JSON list is read as that list, for a column which hands its JSON over as text.
- `null` values inside `fields`, a `via` of `null` and an empty `via` are read as "none". The interface does not write them.

## Asking the API

In Directus 11.17.4 the API cannot look into the list: `json(field, path)` takes fixed paths only, without wildcards, so there is no filter for "any entry is this item". The closest is a text search with `_contains` for a part of the stored JSON. The README lists this with the other known gaps.
