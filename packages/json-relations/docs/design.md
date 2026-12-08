# Why it is built this way

Relations (JSON) links a field to items of one or more collections and keeps the links in the field itself, as a JSON list. This page records the decisions which cannot be read off the code, and what is deliberately not solved. Paths are those of the Directus 11.17.4 source.

## What it is for

A stock relation needs a foreign key, a junction collection or a junction with a collection column. Three things do not fit that:

1. **Fields on a link.** A junction can carry them, but then every such field is a column of a collection which exists only for it.
2. **Picking through another item.** "People, picked from a team" is one field here: an entry remembers the team it was picked through.
3. **A link inside a Repeater.** The rows of a Repeater are JSON, and the Repeater offers its rows only interfaces which are not relational (`app/src/interfaces/_system/system-interface/system-interface.vue:35-36`).

The case which started it: one `owner` field which holds a team, people of a team, or people picked directly.

## What was there already

Looked at before writing, from their public READMEs only:

- The stock **Collection Item Dropdown** and its multiple variant store `{ key, collection }` in a JSON field, for one fixed collection. They are the nearest thing, and stock.
- `directus-extension-m2a-field-selector` picks from several collections into a JSON field and stores a copy of one field of each item.
- `directus-extension-polymorphic-reference` keeps one link in two columns, a type and an id.

None keeps fields on a link, picks through another item, or opens and creates the linked items.

## Decisions

- **`item`, not `key`.** The stock dropdowns say `key`; the junction of a Many to Any says `collection` and `item`. This field stands in for relations, so it speaks like one.
- **Keys are text.** A value with integer keys in one collection and UUIDs in another would be a list of mixed types for every reader.
- **Empty is `null`.** A required field is one which is not `null`: the app turns an empty list into `null` only for a field with a relation (`app/src/utils/validate-item.ts:36-40`), and the API tests `_nnull` on columns which the database does not let be null, and never reads `meta.required` (`api/src/permissions/modules/process-payload/process-payload.ts:65-83`). `[]` would pass both. So the interface never writes it.
- **The list is edited as it is stored.** `shared/value.ts` never rebuilds an entry: it copies the list and touches the one it is about. That is what keeps unknown keys, unreadable entries and entries of collections which are no longer allowed, without a rule for each.
- **Replacing keeps the fields.** In a field with a maximum of 1, a new item takes the place of the old one and the values of the extra fields stay: they say something of the place, such as a role, not of who fills it.
- **The options are a component.** A row of Edit Fields is stored like a field of the stock Repeater, `{ field, name, type, meta }`, which a plain list of option fields cannot produce, and Prefix needs the rows as they are right now, which a function of options does not get inside a Repeater (`app/src/interfaces/_system/system-interface-options/system-interface-options.vue:47-75`). `shared/option-fields.ts` has both reasons with their lines.
- **`{{ $THROUGH }}` has braces.** On a field which is a number or a UUID the stock filter input takes a value of that type, one of its own variables, or a `{{ ... }}` (`app/src/interfaces/_system/system-filter/input-component.vue:85-99`). A bare `$THROUGH` could only be typed into the raw editor. It is read too.
- **Picking through reads keys, then filters by them.** For a Through Field the item which was picked is asked for the keys its field lists, and the picker gets `_in` over them. One way for One to Many, Many to Many and Many to Any, and it needs no reverse field on the target.
- **One loader for interface and display.** Both are entries of one bundle and share `app/items.ts`. Whatever is asked for within 20 milliseconds becomes one request for each collection, at most 100 keys in one, and an answer is good for 30 seconds.
- **Reordering is our own.** The app's list interfaces use a drag library which is not registered for extensions. Pointer events on a handle, and the arrow keys on it, are little code and bundle nothing.
- **A picker is mounted only while open.** A `drawer-collection` which stays mounted keeps the focus after it closes, and the app takes its save shortcut only while the focus is in the form or nowhere (`packages/composables/src/use-shortcut.ts:46-52`).

## Known gaps

Recorded, not solved. They are what a field without a relation costs, and will be looked at after the first version.

- **No referential integrity.** Deleting a linked item leaves its entry behind. The field shows it as unavailable.
- **Nothing on the server enforces the options.** Maximum Items, the allowed collections, required extra fields and that the items exist are checked in the form only; a write through the API skips all of it. `shared/value.ts` has `check` and `normalize` without Vue, for a hook which guards writes one day. The bundle stays app-only until then.
- **Linked items are saved at once.** An item which is made or changed from the field goes to the API when its drawer is confirmed, not with the item the field is on, and cancelling that does not undo it. Creating Items is off by default because of it.
- **No querying through the field.** No `field.name` in `fields=`, no relational filter, no reverse relation. `json(field, path)` takes fixed paths only (`api/src/database/helpers/fn/json/parse-function.ts:62-64`), so "any entry is this item" is at best a text `_contains`.
- **Permissions are those of the linked collections.** A user who may not read one sees the keys of its entries, marked unavailable.
- **One way through for each collection.** A collection has one row of settings, so people can be picked through teams but not also through projects. The rows are a list, so more than one can be allowed later without changing what is stored.
- **A required extra field is asked for in its drawer only.** Under a single link the fields are edited in place, where nothing can refuse a save.
- **Very many keys in one picker.** What a field holds is kept out of the picker with `_nin`, and what belongs to an item picked through is kept in with `_in`, both in the address of a request, as in the stock relational interfaces. Thousands of keys can exceed what a server accepts for an address.
