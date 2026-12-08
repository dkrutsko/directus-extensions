# Changelog

## 0.1.1

- First release published by the manual Publish workflow through npm trusted publishing, which validates the trusted publisher configuration. No functional changes.

## 0.1.0

- Initial release. The **Builder (JSON)** interface (`list-json-relations`) for `json` fields: links to items of one or more collections, kept as a JSON list on the item itself, with no junction collection and no relation.
- Collections is a tree which is built in the options: a collection, under it the fields of it which list items, under those the fields of the items they list, as deep as the fields go. A One to Many, a Many to Many, a Many to Any and another Builder (JSON) field nest, the last two once for each collection they list. Each row has a template, a filter, a switch for whether an item can be picked there, and extra fields of its own.
- Entries are picked in the stock drawer, from one row or from a menu of them, reordered by dragging or with the arrow keys, opened in the stock item drawer, and removed. A maximum of 1 gives the look and the behaviour of a Many to One.
- Picking through other items: a team first, then one of its members, then duties of that member. The entry remembers the way it was picked, and shows it in brackets after its name.
- Fields on each link, set up like the fields of a stock Repeater and kept in the value, with a prefix made of them. An entry which lacks a value for a required one is marked.
- Works as a field of a stock Repeater.
- A filter can read the form with `{{ field }}`.
- The **Builder (JSON)** display (`json-relations-labels`): the labels of the first entries as chips and the number of the rest, or the number of entries alone. A table loads its labels with one request for each collection.
- Entries whose item cannot be loaded, which the options no longer have a row for or which cannot be read are kept, marked, and can be removed.
- Works against a server which limits the rows of one request (`QUERY_LIMIT_MAX`): labels and the items a field lists are asked for in requests of no more than it returns.
