# directus-extension-command-palette

[![npm](https://img.shields.io/npm/v/directus-extension-command-palette)](https://www.npmjs.com/package/directus-extension-command-palette)
[![license](https://img.shields.io/npm/l/directus-extension-command-palette)](https://opensource.org/licenses/MIT)

A command palette for the [Directus](https://directus.io) Data Studio. Press **⌘K** on a Mac or **Ctrl+K** on Windows and Linux, on any page, and a small panel opens over it: type a few letters to go to a collection, a bookmark, a dashboard or a page of the settings, to find an item, or to run an action such as creating an item, copying the API URL of the item in view, running a flow or signing out, and press Enter. It is for everyone who works in the Data Studio every day and would rather not reach for the mouse. It works for every user as soon as it is installed, shows each user only what they may open, and needs no set-up, no settings and no change to the data model.

![The palette over the page of an item: what can be done with the item in view, then the collections](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/command-palette/docs/images/palette-light.png)

## Features

- **On every page, for every user.** The key works in Content, Users, Files, Insights, Settings and the pages of other modules, wherever the focus is. An administrator does not have to enable anything.
- **Ranked as you type.** The letters you type have to appear in a name in their order: a run of letters counts most, the start of a word nearly as much, and two letters the wrong way round still find the row. The first letters of each word are enough: "con ord it" finds Configure Order Items. A word of one or two letters has to start a word, so two initials list a handful of rows and not half the project. Signs do not count: "articles: drafts", "articles drafts" and "editors picks" find "Articles: Drafts" and "Editor's picks". The group with the best match comes first. Some rows are also found by other words, alone or with words of the name: "log out" finds Sign Out, "dark mode" the theme, "new article" the row which creates one.
- **The items of the collection in view.** On the list of a collection or on one of its items, two or more letters also search that collection, and what is found is listed under the commands.
- **A search of any one collection.** "Search Articles…" turns the palette into a search of that collection, of Users or of Files: up to twenty items as you type, and the items you opened from it before while nothing is typed.
- **The page in view.** On a page of a collection in Content the list starts with what can be done with it: copy its API URL, copy a link to the item or its ID, and run the manual flows which Directus offers for it, with the confirmation and the fields a flow asks for.
- **Your own permissions.** Rows are listed by what the signed-in user may do, and items are found through the API with their rights. Nothing is stored on the server.
- **The keyboard throughout.** Arrows, Alt with an arrow to jump from group to group, Enter, ⌘ or Ctrl with Enter for a new tab, Backspace and Escape to go back. The panel is a combobox with a list for a screen reader, which hears the highlighted row and the number of results.
- **Quick on a large project.** Opening it asks the API for nothing, and the list draws only the rows near its visible part, so a project with hundreds of collections opens as fast as a small one.
- **Looks like Directus** in light, dark and custom themes, follows right-to-left languages, lies above the drawers of narrow screens, and does not animate.
- **Self-contained.** One app extension of about 42 KB without any dependency, which imports only `vue` and `@directus/extensions-sdk`.

![The search of one collection in the dark theme: four articles found for a word](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/command-palette/docs/images/search-dark.png)

## Installation

Choose one:

- **Marketplace.** In Directus go to Settings, Marketplace, search for `command-palette` and install. App-only extensions such as this one are listed under the default `MARKETPLACE_TRUST` setting.
- **npm.** In the project that runs Directus run `npm install directus-extension-command-palette`. Directus discovers extensions listed in the root `package.json` on startup.
- **Local folder.** Run `npm pack directus-extension-command-palette`, unpack the archive into `<EXTENSIONS_PATH>/directus-extension-command-palette` (`EXTENSIONS_PATH` defaults to `./extensions`) with `tar -xzf directus-extension-command-palette-*.tgz --strip-components 1 -C <that folder>`, then restart Directus. The archive holds `package.json` and `dist/`, which is all Directus needs at run time.

## Usage

1. Restart Directus if you installed via npm or a local folder, and reload the Data Studio, which fetches extensions once when it starts.
2. Settings, Extensions: confirm **directus-extension-command-palette** is enabled.
3. Press **⌘K** (Mac) or **Ctrl+K** (Windows, Linux) on any page.

That is all. To turn the palette off for everyone, disable the extension in Settings, Extensions.

The extension is a module, and its page explains the palette and has a button which opens it, for people without a keyboard. The page is at `/admin/command-palette`. To put its icon into the module bar, tick **Command Palette** under Settings, Settings, Module Bar. The key works whether or not the icon is shown.

### What is listed

While nothing is typed the list is a short menu: what can be done with the page in view, the commands chosen last, and every place to go to. The rows which search, create and configure are found by typing.

| Group | Rows | For whom |
|---|---|---|
| Context | Copy API URL (of the collection or the item in view), Copy link to this item, Copy ID, Run *flow* | On a page of a collection in Content. The link, the ID and the flows for items need an item which exists; on a list the flows which need no selection are offered. No flow while a version of the item is open |
| Recent | The five commands chosen last | Only while nothing is typed |
| Collections | *Name* (opens the collection, or the one item of a singleton), Search *Name*…, Create *Name of one item* (or "Create item in *Name*" where the collection has no singular name), Configure *Name* | Every collection of the navigation which the user may read. Create for who may create, Configure for administrators |
| Bookmarks | *Collection*: *bookmark* | The user's own bookmarks, those of their role and the global ones |
| Users | User Directory, Search Users…, Create User | Who may read users. Create User for administrators |
| Files | File Library, Search Files…, Upload File | Who may read files. Upload File for who may create them |
| Insights | Insights, and a row for each dashboard | Who may read dashboards |
| Settings | A row for each page of the navigation of Settings, named as Directus names it: Data Model, Flows, User Roles, Access Policies, Settings, Appearance, Bookmarks, Translations, AI, Marketplace, Extensions, System Logs | Administrators. AI and System Logs only where the project has them |
| Account | My Profile, Switch to dark theme or Switch to light theme, Sign Out | Everyone. The theme row for who may change their own appearance |

A row which would open the page you are on is left out. Users, Files and Insights are listed while their module is enabled in the module bar.

### Keys

| Key | What it does |
|---|---|
| ⌘K or Ctrl+K | Opens the palette, or closes it |
| ↑ ↓ | Moves the highlight over all rows, around the ends |
| Alt+↑ Alt+↓ | First row of the previous or the next group |
| Enter | Runs the highlighted row |
| ⌘Enter or Ctrl+Enter | Opens a row which goes somewhere in a new browser tab. So does a click with ⌘ or Ctrl |
| Backspace in the empty input | Back from the search of a collection |
| Escape | Back from the search of a collection, and closes the palette from the list of commands |
| Tab | Stays inside the panel |

Control+K on a Mac is left to the text field, where it deletes to the end of the line. While the focus is in the Markdown or the WYSIWYG editor the key is the editor's own, which inserts a link.

### Finding items

![Three letters typed on the page of an article: the commands which fit, group by group, and under them the article which was found](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/command-palette/docs/images/typing-light.png)

- **From the list of commands,** on a page of a collection in Content: two or more letters also ask the API for five items of that collection, once you pause for a fifth of a second. They are listed in a group of their own under the commands, so they never move the row you are about to choose.
- **In the search of one collection:** every pause asks for up to twenty items, in the order of the collection's manual sorting where it has one. The item in view is left out.
- Both use the full-text search of the Directus API (`search`), the same as the search box at the top of a collection, so an item is found by the text of its fields and not only by its name.
- An item is drawn through the display template of its collection (Settings, Data Model, the collection, Display Template). A collection without one shows the primary key, so set a template for every collection you want to search.
- Only fields which the user may read are asked for. A part of the template which they may not read is drawn as a missing value, and so is a field which points to another collection of which they may read nothing. When they may read none of the template the item is its primary key.
- A search which fails shows "The search failed" in the list. The reason is in the console of the browser.

### Flows

A manual flow shows in Context where Directus itself shows its button: on the page of an item when its location is "Item" or "Both", on the list when its location is "Collection" or "Both" and it does not require a selection. While a content version of the item is open there are no flows, as in Directus itself: a flow acts on the item, not on the version in view. A flow which asks for confirmation shows the same dialog as in Directus, with its text and its fields, and runs once the required fields are filled. Cancel or Escape goes back to the palette. A flow which fails shows the error dialog of Directus, and the palette stays open.

![The question of a flow, with a required field, over the palette](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/command-palette/docs/images/flow-light.png)

The palette triggers the flow and does not reload the page. When a flow changes the item in view, reload the page to see it.

## What is stored

Nothing on the server: no collection, no field, no setting, no preset. Triggering a flow and switching the theme, which saves `appearance` on your own user, are the two things the palette writes.

In the local storage of the browser the palette remembers, for each project address and user:

| Key | Value |
|---|---|
| `directus-extension-command-palette:recent-commands:<project address>:<user id>` | A JSON list of the ids of the five commands chosen last, the newest first, such as `["files","collection:articles","account:theme"]` |
| `directus-extension-command-palette:recent-items:<project address>:<user id>` | A JSON list of the items opened from the palette, the newest first, fifty at most: `[{ "collection": "articles", "key": "12" }]` |

Content which is not what it should be is skipped entry by entry, and a browser which blocks the storage means that nothing is remembered. Clearing the site data of the browser clears both.

## Compatibility

Built against Directus 11.17.4, and the `host` range starts at 11.15.0. What was run:

- **11.17.4:** all the automated tests, in a real Data Studio.
- **11.15.1:** by hand, once, since the two oldest releases of the range (11.15.0 and 11.15.1) keep their stores in another place than the later ones, and the palette has to look in both. Tried there: the key, a row which opens a collection, the search of a collection, copying the API URL, a flow with and without confirmation, Escape, the page of the module and signing out.
- No other release, and not Directus 12.

Tested in Chromium only, not yet in Firefox or Safari, and not with a screen reader.

**The palette relies on two things which Directus does not promise to extensions.** A module is the one kind of app extension with code which runs on every page: Directus asks each module, when a user signs in, whether it may be shown, and the palette starts from that question. And to draw itself with the components of the Data Studio it reads the application, and on 11.15.0 and 11.15.1 also its root component, from the page. If a release of Directus changes either, the palette does not start: the Data Studio works as before, the console of the browser has one warning, and the page of the module says that the palette could not start.

## Limitations

- **No settings.** Which collections are searched cannot be configured: it is the collection in view, and any one collection through its Search row. There is no search across several collections at once, and no choice of the fields which are searched or shown.
- **No button in the navigation.** The palette opens by its key, or from the page of the module.
- **Not offered:** switching between versions of an item, opening the live preview or the visual editor, deployments, and asking the AI assistant.
- **Flows on a singleton** are not offered: the address of its page does not hold the key of its item.
- **An unsaved form.** A flow run from the palette works on the item as it was saved, without the question Directus asks about unsaved changes, and the page is not reloaded afterwards.
- **The theme row** is offered to who may update the `appearance` field of users. Whether a rule on items lets them update their own is only known to the API, which then answers with an error.
- **English.** The names which Directus has itself, such as the pages of Settings or "Sign Out", are in the language of the user. The other texts of the palette are English, and so are its hidden keywords.
- **Recent commands and items** are kept per browser, not per user account: another browser starts empty.

## Development

This package lives in the [directus-extensions](https://github.com/dkrutsko/directus-extensions) repository, whose README covers the setup, the test Directus and releasing. The test Directus has a collection of invented mountain huts to try the palette on, [described in its README](https://github.com/dkrutsko/directus-extensions/blob/main/sandbox/README.md#demos). After `npm install` in the repository root, run these in `packages/command-palette`:

```bash
npm run dev       # watch build, unminified
npm run check     # vue-tsc, then tsc over the tests
npm test          # vitest
npm run build
npm run validate
```

The code is laid out as follows:

- `src/index.ts` declares the module, `src/start.ts` puts the palette on the page, `src/palette.vue` is the panel with its template and styles, `src/page.vue` the page of the module, and `src/host.ts` everything which is read from Directus.
- `src/core` is everything which needs no browser: the ranking, the rows by rights and page, the list with its groups and its highlight, what is remembered, the key, and the addresses. It uses no Vue, DOM or Directus APIs, so the tests run it in Node.
- `tests` holds the unit tests of `src/core`, and `sandbox` the browser tests which run in a real Directus.

## License

[MIT](https://github.com/dkrutsko/directus-extensions/blob/main/packages/command-palette/LICENSE)
