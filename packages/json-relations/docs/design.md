# Why it is built this way

Builder (JSON) links a field to items of one or more collections and keeps the links in the field itself, as a JSON list. This page records the decisions which cannot be read off the code, and what is deliberately not solved. Paths are those of the Directus 11.17.4 source.

## What it is for

A stock relation needs a foreign key, a junction collection or a junction with a collection column. Three things do not fit that:

1. **Fields on a link.** A junction can carry them, but then every such field is a column of a collection which exists only for it.
2. **Picking through another item.** "People, picked from a team" is one field here: an entry remembers the team it was picked through, and the member of the team it was picked through after that.
3. **A link inside a Repeater.** The rows of a Repeater are JSON, and the Repeater offers its rows only interfaces which are not relational (`app/src/interfaces/_system/system-interface/system-interface.vue:35-36`).

The case which started it: one `owner` field which holds a team, people of a team, or people picked directly.

## The name

The field is shown as **Builder (JSON)**, beside the stock **Builder (M2A)**, which it resembles most in the form. The package and the ids keep "relations" (`directus-extension-json-relations`, `list-json-relations`, `json-relations-labels`): they say what it is to someone who searches for it, where "JSON builder" would promise a tool which builds JSON. The stock Builder's own id, `list-m2a`, does not say "builder" either.

## What was there already

Looked at before writing, from their public READMEs only:

- The stock **Collection Item Dropdown** and its multiple variant store `{ key, collection }` in a JSON field, for one fixed collection. They are the nearest thing, and stock.
- `directus-extension-m2a-field-selector` picks from several collections into a JSON field and stores a copy of one field of each item.
- `directus-extension-polymorphic-reference` keeps one link in two columns, a type and an id.

None keeps fields on a link, picks through another item, or opens and creates the linked items.

## Decisions

- **Collections is a tree of places.** A collection at the top; under it the fields of it which list items; under those the fields of the items they list, as deep as the fields go. A place has a template, a filter, a switch for whether an item can be picked there, and the extra fields of an entry picked there. A flat list of collections with "pick through" as an option of each could say one level only, and would let a collection be set up twice.
- **A place is there once.** A collection is offered once at the top, and a field once under its place. What makes an entry belong to a place is its collection and the way it was picked, so two places of one name could not be told apart.
- **A field of this interface nests too.** It lists items as a relation does, and each of its entries names a collection and an item, which is all a step needs: the value did not change for it either. No relation says that such a field is there, so it is found by the interface of the field (`through.ts`), among the fields of the collection itself and not in its Repeaters. It is a place once for each collection whose items can be picked in it. Those are read off its stored rows as they are, a row under another by the `collection` it names: reading them as places would make what one field lists hang on what another lists, and two which nest through each other would never be read to the end. What it lists for an item is read from the value of that item, every entry of the collection however it was picked.
- **Every relational field which lists items nests:** a One to Many, a Many to Many and a Many to Any. A place is of one collection, with one template and one filter, and a Many to Any lists several, so it is a place once for each collection it lists. A row under another stores `field` and `collection` for that reason; the two are one choice in the form. The value did not have to change for it: a step of `via` has the field, and what was picked next has its collection.
- **`item` is the whole way, as one list.** Each part is an item which was picked, the linked item last, and each part before it names the field of it which lists the next. The field is stored because two fields of a team can list people, and then they are two places. One list is always a list, also for a direct pick, and one loop over it walks the picks in the order they were made; the linked item on the entry and the steps in a list of their own would be two shapes to read. The code reads an entry as its item and the way to it (`Entry` in `shared/value.ts`); only `readEntry` and `written` know the stored shape.
- **The way is shown in brackets after the item,** in the colour of what is secondary, with an arrow between its steps: "Open the quay (Harbour → Ada Lindqvist)".
- **Extra fields belong to a place.** With a tree, an entry which is a team and an entry which is a member of a team are picked at different places, and want different fields. An entry stores the values in `fields`; which fields it has follows from its place. Prefix stays one option for the whole field and can name the fields of any place.
- **`item`, not `key`.** The stock dropdowns say `key`; the junction of a Many to Any says `collection` and `item`. This field stands in for relations, so it speaks like one.
- **Keys are text.** A value with integer keys in one collection and UUIDs in another would be a list of mixed types for every reader.
- **Empty is `null`.** A required field is one which is not `null`: the app turns an empty list into `null` only for a field with a relation (`app/src/utils/validate-item.ts:36-40`), and the API tests `_nnull` on columns which the database does not let be null, and never reads `meta.required` (`api/src/permissions/modules/process-payload/process-payload.ts:65-83`). `[]` would pass both, which was confirmed by running it. So the interface never writes it.
- **The list is edited as it is stored.** `shared/value.ts` never rebuilds an entry: it copies the list and touches the one it is about. That is what keeps unknown keys, unreadable entries and entries without a place, without a rule for each.
- **Replacing keeps the fields.** In a field with a maximum of 1, a new item takes the place of the old one and the values of the extra fields stay: they say something of the place, such as a role, not of who fills it.
- **The options are a component.** The tree needs to know, at each place, what the place above it is. A row of Edit Fields is stored like a field of the stock Repeater, `{ field, name, type, meta }`, which a plain list of option fields cannot produce. And Prefix needs the extra fields as they are right now, which a function of options does not get inside a Repeater (`app/src/interfaces/_system/system-interface-options/system-interface-options.vue:47-75`). `shared/option-fields.ts` has the reasons with their lines.
- **Picking through reads keys, then filters by them.** The item which was picked is asked for the keys its field lists, and the next picker gets `_in` over them. One way for a One to Many, a Many to Many, a Many to Any and a field of this interface, and it needs no field on the other side. Of a Many to Any only the rows of the place's collection are asked for. A field of this interface is asked for its value, and a link in it to an item which is gone matches nothing.
- **One loader for interface and display.** Both are entries of one bundle and share `app/items.ts`. Whatever is asked for within 20 milliseconds becomes one request for each collection, at most 100 keys in one, and an answer is good for 30 seconds, after which the loader lets go of it.
- **No answer is not the answer "not there".** A refusal of the API is an answer: the item is not this user's to read, and it is shown as unavailable. A request which got no answer, or the answer of a server which failed, is made again after one second and after two more, and is never held as "not there": a moment without a network must not grey out a form until it is opened again.
- **A row under another names its field and its collection, always.** For a One to Many the collection follows from the field, and could be left out. It is asked for all the same: one rule for every kind of field, and what a Builder (JSON) field lists can be read off its stored rows without knowing what any other field lists.
- **A prefix names extra fields only.** A template is stored in the options of the projects which use the field, so whatever it can reach is a promise. `fields` is what the Prefix option offers and all that is promised; the item and the way to it can be added later, and could not be taken away.
- **Picking through asks page by page where the server sets a limit.** With `QUERY_LIMIT_MAX` set, "every row" is cut to that many without a word. The server says its limit, so the rows of a field are then asked for in pages of that size until one is not full.
- **Reordering is our own.** The app's list interfaces use a drag library which is not registered for extensions. Pointer events on a handle, and the arrow keys on it, are little code and bundle nothing. The rows of the Collections tree move the same way, among the rows beside them and with everything under them: a row with rows under it is tall, so it lands where its leading edge, not its middle, has passed the middle of another.
- **A drawer is mounted closed, opened a tick later, and stays mounted when it closes.** The app slides a drawer with a transition which plays for a change (`app/src/components/v-dialog.vue:114-126`). One which is mounted open appears at once, and one which is unmounted to close it is gone at once. The pickers of a pick in several steps are mounted side by side for a moment, so the last one slides out while the next slides in.

## Known gaps

Recorded, not solved. They are what a field without a relation costs.

- **No referential integrity.** Deleting a linked item leaves its entry behind. The field shows it as unavailable. A person who leaves the team they were picked through keeps the entry which says they were picked through it.
- **Nothing on the server enforces the options.** Maximum Items, the places, required extra fields and that the items exist are checked in the form only; a write through the API skips all of it. `shared/value.ts` has `check` and `normalize` without Vue, for a hook which guards writes one day. The bundle stays app-only until then.
- **Linked items are saved at once.** An item which is made or changed from the field goes to the API when its drawer is confirmed, not with the item the field is on, and cancelling that does not undo it. Creating Items is off by default because of it.
- **No querying through the field.** No `field.name` in `fields=`, no relational filter, no reverse relation. `json(field, path)` takes fixed paths only (`api/src/database/helpers/fn/json/parse-function.ts:62-64`), so "any entry is this item" is at best a text `_contains`.
- **Permissions are those of the linked collections.** A user who may not read one sees the keys of its entries, marked unavailable, and is offered neither that collection nor what is picked through it. The app knows only the relations and the fields a user may read, so a place behind a junction which is not theirs is not there for them, and an entry which was picked at it is marked as having no place. A field of a template which is not theirs to read is left out of the request: the API would refuse the whole of it.
- **A Repeater does not nest.** It holds a list too, but a row of it is no item: it has no key to store.
- **A field of this interface nests by the options it was saved with.** In the options of a field which nests through itself, the choices are those of its last save. One inside a Repeater of the other collection is not offered.
- **A new item is created in a collection only,** not under an item which was picked: there is no "new member of this team" from the field.
- **A required extra field is asked for in its drawer only.** Under a single link the fields are edited in place, where nothing can refuse a save.
- **Very many keys in one picker.** What a field holds is kept out of the picker with `_nin`, and what an item lists is kept in with `_in`, both in the address of a request, as in the stock relational interfaces. Thousands of keys can exceed what a server accepts for an address.
