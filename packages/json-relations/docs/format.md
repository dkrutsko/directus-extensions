# The stored value

What a Builder (JSON) field stores is public API: other code reads it, and it will not change in a way which breaks a value written today. This page is the reference.

```json
[
    {
        "item": [{ "collection": "teams", "item": "3f0c9a52-6b1e-4c7d-9a0e-2d5f8b1c4e77" }]
    },
    {
        "item": [
            { "collection": "teams", "item": "3f0c9a52-6b1e-4c7d-9a0e-2d5f8b1c4e77", "field": "members" },
            { "collection": "people", "item": "42" }
        ]
    },
    {
        "item": [
            { "collection": "teams", "item": "3f0c9a52-6b1e-4c7d-9a0e-2d5f8b1c4e77", "field": "members" },
            { "collection": "people", "item": "42", "field": "duties" },
            { "collection": "duties", "item": "7" }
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
| `item` | list | The way to the linked item, in the order it was picked in: every item it was picked through, and the linked item itself last. Always a list, and never empty: an item which was picked directly is a list of one. |
| `fields` | object, optional | The values of the extra fields of the entry, by the key of each field. Left out when the entry has none: a field without a value has no key, and an entry without any has no `fields`. |

Each part of `item` is one item of one collection:

| Key | Type | What |
|---|---|---|
| `collection` | string | The collection of the item, by its name. |
| `item` | string | Its primary key. Always text, whatever the type of the key, so a reader with types never meets a mix of numbers and text. |
| `field` | string | The field of that item which lists the next part. On every part but the last, which is the linked item and lists nothing. |

**The linked item is the last part of `item`.** Everything before it is a step of the way: an item which was picked, and the field of it which lists what was picked next. In the example the duty was picked through a team, then through one of its members: `item[0]` is the team, whose field `members` lists the person of `item[1]`, whose field `duties` lists the duty of `item[2]`. One loop over `item` walks the picks in the order they were made.

A field which lists items of several collections, a Many to Any or another field of this interface, needs nothing more: a step names the field, and the next part names the collection. A step does not say which kind of field it is.

**What makes two entries the same one** is the whole of `item`: every collection, key and field of it, in order. The same person picked directly, through one team and through another are three entries. `fields` is no part of it.

## Reading it

- **Handle `null`.** And treat `[]` like it, for a value which something else wrote.
- **The item which was linked is `item.at(-1)`,** not a step before it. To ask "which team does this entry come from", read `item[0]` of an entry whose `item` is longer than one.
- **Keys you do not know may be there.** A later version of the extension may add keys to an entry or to a part of its `item`. The interface keeps every key it does not know through every edit, and a reader should ignore them.
- **Nothing checks an entry against the database.** There is no relation behind the field. An item can be deleted and leave its entry behind, a person can leave the team they were picked through, and a write through the API can hold anything. Read defensively: look the items up, and expect that some are missing.
- **An entry may be one which the options of the field no longer have a place for.** The interface keeps it, marks it and lets a user remove it. It never drops one silently.

## Writing it

A value written by a flow, a script or an import is read by the same rules:

- The key of an item should be text, in every part of `item`. The interface also reads a number as its text, and writes text when it next writes the entry.
- An entry is shown as "Unreadable entry", kept as it is, and can be removed, when it is not an object, when its `item` is not a list or is an empty one, when a part of it has no `collection` or no key, or when a part before the last names no `field`. A `field` on the last part is not read.
- A value which is not a list is kept as one unreadable entry, so the field never writes over it unseen. Text which holds a JSON list is read as that list, for a column which hands its JSON over as text.
- `null` values inside `fields` are read as "none". The interface does not write them.

## Asking the API

In Directus 11.17.4 the API cannot look into the list: `json(field, path)` takes fixed paths only, without wildcards, so there is no filter for "any entry is this item". The closest is a text search with `_contains` for a part of the stored JSON. The README lists this with the other known gaps.
