# Changelog

## Unreleased

- Initial release. The **Relations (JSON)** interface (`list-json-relations`) for `json` fields: links to items of one or more collections, kept as a JSON list on the item itself, with no junction collection and no relation.
- Entries are picked in the stock drawer, from one collection or from a menu of them, reordered by dragging or with the arrow keys, opened in the stock item drawer, and removed. A maximum of 1 gives the look and the behaviour of a Many to One.
- Picking through another item: a team first, then people among its members, by a relational field of the team or by a filter with `{{ $THROUGH }}`. The entry remembers the item it was picked through.
- Fields on each link, set up like the fields of a stock Repeater and kept in the value, with a prefix made of them.
- Works as a field of a stock Repeater.
- Each collection can have its own display template and a filter, which can read the form with `{{ field }}`.
- The **Relations (JSON)** display (`json-relations-labels`): the labels of the first entries as chips and the number of the rest, or the number of entries alone. A table loads its labels with one request for each collection.
- Entries whose item cannot be loaded, whose collection is no longer allowed or which cannot be read are kept, marked, and can be removed.
