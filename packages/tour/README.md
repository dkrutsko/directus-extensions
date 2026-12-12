# directus-extension-tour

[![npm](https://img.shields.io/npm/v/directus-extension-tour)](https://www.npmjs.com/package/directus-extension-tour)
[![license](https://img.shields.io/npm/l/directus-extension-tour)](https://opensource.org/licenses/MIT)

A guided tour for the item forms of [Directus](https://directus.io). You add a Tour field to a collection and list its steps in the settings of the field; each step points at one or more fields of the form with a title and a short text. In the form the field is a button. An editor who clicks it is walked through the steps: the page is dimmed, the field in question is cut out of the dimming, and a small box beside it says what the field is for. It is for forms which need explaining to the people who fill them in, without a manual somewhere else.

![An item form of a book, dimmed. The field "Title" is cut out of the dimming, and under it a box reads "The title. As printed on the cover, with capitals as they are there.", with "2 / 4" and the buttons Back and Next](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/tour/docs/images/step-light.png)

## Features

- **A button where you put it.** The Tour is a presentation field, like the stock Notice and Divider: it holds no data, has no column, and sits wherever you drag it in the form, also in a group or in the form of a related item which opens in a drawer. A collection can have several. The button has a label, an icon and a type of its own, like the stock Button Links.
- **Steps point at fields by their key,** chosen from a list in the settings. Nothing has to be added to the fields. For what is not a field, such as the save button of the header, a step takes a CSS selector instead.
- **One step, several fields.** Fields which are next to each other in the form can be explained in one step: they are cut out together, in one shape.
- **A tour shows, and nothing else.** While it runs, only its box can be used. The page under it takes no click and no key, the highlighted field included, so nobody changes a field by accident on the way through.
- **Steps for a welcome and a closing word.** A step without a target is shown in the middle of the window.
- **Steps which cannot be shown are skipped:** a field hidden by a condition, a field in a closed group, a selector which matches nothing. The tour never points at thin air and never stops over a mistake in a selector.
- **It glides from step to step.** The page scrolls to a field which is out of sight, the cut-out changes into its next shape and the box moves to its next place, all at one pace.
- **It follows the page.** The cut-out and the box stay with the field while the form scrolls, the window changes size or a drawer slides in, and the box moves to another side when the one it wants has no room. In a narrow window it is docked across the top or the bottom.
- **Keyboard and screen reader.** Enter starts the tour and goes on, the arrow keys move a step, Escape leaves, and Tab stays within the box. A text which is too long for the box can be scrolled with the keys. The box is a modal dialog named by its title, and each step is announced. Under a contrast theme of the system (forced colours) the box has a line around it, and the highlighted part stands out from the dimmed page.
- **Once for every user, if you like.** A tour can start by itself the first time a user opens the form, and stay away after that.
- **A text with formatting.** The text of a step is Markdown, written in the stock Markdown editor: bold and italics, lists, quotes, code, links, which open in a new tab, and images, which the editor uploads into a folder you choose. The app itself draws it and takes out whatever could run. A title is plain text.
- **Looks like Directus** in light, dark and custom themes, follows right-to-left languages down to the arrow keys, uses the app's own words for Back, Next and Done in the language of the user, and does not animate for people who ask for less motion.
- **Self-contained.** One app extension of about 38 KB which imports only `vue` and `@directus/extensions-sdk`, with no library inside: the editor and the drawing of Markdown are the app's own.

![The same form in the dark theme, on the same step of the tour](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/tour/docs/images/step-dark.png)

## Installation

Choose one:

- **Marketplace.** In Directus go to Settings, Marketplace, search for `tour` and install. App-only extensions such as this one are listed under the default `MARKETPLACE_TRUST` setting.
- **npm.** In the project that runs Directus run `npm install directus-extension-tour`. Directus discovers extensions listed in the root `package.json` on startup.
- **Local folder.** Run `npm pack directus-extension-tour`, unpack the archive into `<EXTENSIONS_PATH>/directus-extension-tour` (`EXTENSIONS_PATH` defaults to `./extensions`) with `tar -xzf directus-extension-tour-*.tgz --strip-components 1 -C <that folder>`, then restart Directus. The archive holds `package.json` and `dist/`, which is all Directus needs at run time.

## Usage

1. Restart Directus if you installed via npm or a local folder, and reload the Data Studio, which fetches extensions once when it starts.
2. Settings, Extensions: confirm **directus-extension-tour** is enabled.
3. Settings, Data Model, open a collection and create a field. Choose **Tour**, in the "Presentation" group. The app makes up a key for the field; it has no column in the database.
4. Add the steps, save, and drag the field to where the button should be. The top of the form is the usual place.

![Two Tour fields side by side in a form: a button "Start tour" with a flag, and a button "How to save" with a disk](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/tour/docs/images/buttons-light.png)

### The options of the field

| Option | Default | Description |
|---|---|---|
| Steps | none | The tour, in the order in which the steps are shown. Without a step the form shows a quiet notice instead of the button, so that whoever sets the field up finds it. |
| Button label | "Start tour" | The text of the button. It can be typed in, or picked from the translation strings of the project. |
| Button icon | `tour` | The icon of the button. Clear it for a button of text alone. |
| Button type | Normal | The colour of the button: Normal, Primary, Info, Success, Warning or Danger, as the stock Button Links has them. Normal is the quiet grey one, Primary the colour of the project. |
| Image folder | File Library Root | The folder of the file library into which the editor of a step uploads an image. See [The text of a step](#the-text-of-a-step). |
| Start by itself | off | Starts the tour when the form opens, once for every user. See [Starting by itself](#starting-by-itself). |

![The options of a Tour field in Data Model: four steps in a list, the label, the icon and the type of the button, the folder for images and the switch "Start by itself"](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/tour/docs/images/options-light.png)

### The options of a step

| Option | Default | Description |
|---|---|---|
| Title | none | The heading of the box. It also names the step in the list of steps. |
| Description | none | The text of the box, as Markdown, with a toolbar for its formatting and a preview. See [The text of a step](#the-text-of-a-step). |
| Fields | none | What this step points at: one field, or several which are next to each other, chosen from the fields of the collection, which are listed in the order of the form. See [Several fields in one step](#several-fields-in-one-step). Groups are not offered: a group has no element of its own in the form, only its fields have. |
| Element | none | For what is not a field: a CSS selector, looked up in the whole page. Used only when Fields is empty. |
| Side | Automatic | Where the box sits: Automatic, Top, Bottom, Start or End. Start and End follow the text direction. Automatic is below, or where there is the most room when below has none. |
| Alignment | Start | How the box lines up with the highlighted part along that side: Start, Center or End. |

![The settings of one step in a drawer: title, the description in the Markdown editor, the two fields it points at, an element selector, side and alignment](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/tour/docs/images/step-options-light.png)

A step with neither fields nor an element is shown in the middle of the window, with the whole page dimmed. A step with nothing in it at all is left out.

A title or a description can be a translation string of the project: pick one with the button in the Title input, or type its reference, such as `$t:tour_welcome`, into either. The reference has to be the whole text; inside a sentence it is not replaced.

## The text of a step

The description of a step is Markdown. The settings of a step edit it with the stock Markdown editor, whose Preview shows what the formatting comes to.

![A step whose text has a word in bold, a picture of a lighthouse as wide as the box, and a quote under it](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/tour/docs/images/text-light.png)

- **Formatting.** Bold, italics, strikethrough, headings, bulleted and numbered lists, quotes, code, rules and tables. An empty line starts a new paragraph; a single line break does not break the line, as usual in Markdown. End a line with two spaces to break it.
- **Links** open in a new tab, so the tour and what was typed into the form stay where they are, whichever way a link was written. A link is a stop of the Tab key.
- **Images** are never wider than the box, which is at most 22rem wide (352px at the usual font size of a browser), and keep their proportions. The image button of the editor uploads a file, or takes one from the file library or an address. A new upload goes into the folder of the option **Image folder**, or to the top of the file library when none is chosen. The option only says where uploads go from then on; it moves no file.
- **Who sees an image.** An image from the file library is fetched as the user who takes the tour, so it shows to the users whose role may read that file. Give the folder a read permission for everybody who is to see the tour.
- **Images from elsewhere.** Directus lets its pages load images from its own address only (the `img-src` of its Content Security Policy), so an image at the address of another site, typed into the text by hand, does not show unless the project allows that site with `CONTENT_SECURITY_POLICY_DIRECTIVES__IMG_SRC`. The image button of the editor avoids this: given an address, it copies the image into the file library.
- **Where an image lives.** The editor writes the full address of the file into the text, such as `https://example.com/assets/<id>`. A tour which is moved to another instance with the schema keeps pointing at the first one.
- **Markup.** Markdown may hold HTML. The app draws the text with its own Markdown renderer, which removes scripts, event handlers, stylesheets, frames and addresses which are scripts before anything reaches the page. What it lets through, such as an element with a style of its own, is drawn inside the text and nowhere else in the window.
- **Size.** The title and the text are in the size of the text of the form, as the app sets it, and so is a heading in the text, which is told from the rest by its weight. There is no option for the size, as Directus has none for its own text.

## How a tour behaves

- **Next and Back** move one step. On the last step Next reads Done. Back is offered only when there is an earlier step which can be shown at that moment, so not on the first step the tour shows.
- **Leaving.** Escape, the cross in the corner of the box and Done end the tour at once, without a question.
- **Only the box is used.** A click anywhere else does nothing, on the dimmed page and on the highlighted part alike: a field in the cut-out cannot be typed into, a dropdown in it does not open, a button in it is not pressed. A wheel or a finger over the page still scrolls it, so a field which is taller than the window can be read to its end.
- **From step to step** the page scrolls to a target which does not show in full, the cut-out glides to it and the box with it, in about a third of a second. A user who asks the system for less motion gets all three at once.
- **The progress** ("2 / 5") counts every step of the tour, shown or skipped.
- **A target which is not there** is waited for, for about half a second, which is long enough for a form to draw its fields, and then the step is skipped, forwards or backwards. When no later step can be shown the tour ends. The tour never opens a closed group for the user.
- **The arrow keys** move one step, in the text direction: in a right-to-left language the left arrow goes on.
- **A long text scrolls inside the box,** which is never taller than the window, and in a narrow window never taller than the room beside the highlighted field. While it scrolls, the text is a stop of the Tab key, and while it has the focus the arrow keys, Page Up, Page Down, Home and End scroll it.
- **The app's own dialogs come first.** While a dialog of the app is open over the form the tour is in, such as the question about unsaved changes, the tour is out of the way: nothing of it is drawn and it takes no key. When the dialog is closed, the tour is back on the step it was on.
- **One tour at a time.** Starting a second one ends the first.
- **A tour changes nothing.** The field holds no value and never reports one, so a tour leaves the item as it was. It works the same in a form which is read-only, on a new item and in a singleton.
- **No button** in a batch edit and in the comparison of versions or revisions.

## Several fields in one step

A step can name more than one field, and the fields are then cut out of the dimming together. That works for fields which are next to each other in the form: side by side in a row, one above the other, or a block of both.

![A step which highlights two fields in one row: "Title" and "Author" are cut out of the dimming together, and the box under them reads "What it is called, and by whom"](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/tour/docs/images/fields-light.png)

- **Next to each other** means that the two face each other, with a part of their width or their height in common, and that no other field lies between them. A wide field and a narrow one under it are next to each other; two fields which only meet at a corner are not.
- **The cut-out is the rectangle around the fields** whenever that rectangle holds no field the step does not name. When it would, as with a wide field and only one of the two narrow ones under it, the cut-out follows the named fields, in the shape of an L, and the other field stays dimmed.
- **Fields which are not next to the others are left out.** Of the fields a step names, the largest set which hangs together is highlighted; when two sets are as large, the one with the field named first. A line in the box says so, "Highlighted 1 of 2 fields", to administrators only, so whoever wrote the step finds the slip and an editor is not bothered with it.
- **Fields which are not on the page do not count:** a field hidden by a condition or in a closed group is passed over, and the step shows the rest. The step is skipped only when none of its fields is there.
- **What is next to what depends on the window.** In a narrow window the form has one column, and two fields which stand side by side in a wide window may have a third between them there. The tour looks at the form as it is at that moment.
- There is no limit to the number of fields. A cut-out which is taller than the window is shown from its top, and the page scrolls under a wheel or a finger.

## Recipes

**The usual tour.** A welcome without a target, a step for each field which needs a word, and a closing step without a target.

**Explain a button of the header.** Leave Fields empty and give Element a selector. The save button has no name of its own; in Directus 11.17 this finds it:

```
.header-bar .actions .v-button:has([data-icon="check"])
```

A selector depends on the markup of the app, which can change with a release of Directus. Steps which point at fields do not.

**Explain fields which belong together.** Choose all of them in Fields of one step, such as the two halves of an address or a start and an end date. They have to be next to each other; see [Several fields in one step](#several-fields-in-one-step).

**A tour for a related item.** Give the related collection a Tour field of its own. In the drawer of a related item its steps point at the fields of the drawer, also when the page behind has fields of the same keys.

**Point at a group.** A group cannot be chosen as a field. Point at a field inside it, or at the group by a selector. A step whose field is in a closed group is skipped.

## Starting by itself

With **Start by itself** on, the tour starts when the form opens for a user who has neither finished nor left this tour before. Finished or left, it does not start again; the button still starts it at any time.

What is remembered is one entry in the local storage of the browser, named by the id of the user, the collection, the key of the field and a short hash of the steps: `directus-extension-tour:<user>:<collection>:<field>:<hash>`. Nothing is stored in the database, so the extension needs no permission and no API. The price is that the memory is per browser:

- A user who signs in with another browser, on another device or in a private window sees the tour once there too.
- When a step is changed, added or removed, the tour counts as a new one and starts once more for everybody. A title or a text which is a translation string changes with the language of the user, so the tour also starts once more for a user who changes language.
- Where the browser blocks local storage, nothing is remembered and the tour starts every time.

The tour never starts by itself in a batch edit, in a comparison, or while the form is still loading. While a dialog of the app covers the form when it opens, the tour waits, and starts when the dialog is gone. When a form has two tours which start by themselves, the first starts and the second waits for the next visit. A Tour field in a closed group starts its tour when the group is opened.

## What is stored

The field stores nothing: it is an alias without a column, and the item never has a value under its key. The steps and the other options are part of the settings of the field (`directus_fields.options`), as JSON:

```json
{
	"buttonLabel": "Show me around",
	"buttonIcon": "explore",
	"buttonType": "primary",
	"folder": "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
	"autoStart": true,
	"steps": [
		{ "title": "Welcome", "description": "A few words about this form." },
		{ "fields": ["title"], "title": "The title", "description": "As printed on the **cover**.", "side": "bottom", "align": "start" },
		{ "fields": ["starts", "ends"], "title": "When it runs" },
		{ "element": ".header-bar .actions", "title": "Saving" }
	]
}
```

`fields` is a list of field keys, `description` is Markdown, and `folder` is the id of a folder of the file library or missing. `buttonType` is `normal`, `primary`, `info`, `success`, `warning` or `danger`, `side` is `auto`, `top`, `bottom`, `start` or `end`, and `align` is `start`, `center` or `end`; anything else reads as the default. A missing key, `null` and a value of the wrong type read as the default too.

## Compatibility

Built and tested against Directus 11.17.4. The `host` range starts at 11.15.0, but only 11.17.4 has been tested. It has not been run against Directus 12.

A step finds its field by the attributes which the form of Directus puts on every field (`data-field` and `data-collection`). Should a later release drop them, the steps would be skipped; nothing would break.

The text of a step is drawn by the app's own Markdown directive (`v-md`). Should a later release drop it, the text would be shown as it was written.

Tested in Chrome only, not yet in Firefox or Safari, and not with a screen reader. Forced colours were tried as Chrome emulates them, not with a contrast theme of Windows.

## Limitations

- A tour stays on one page. A step cannot open another item or another module.
- A tour shows and explains. A step cannot wait for the user to click or type something, and nothing on the page can be used until the tour is over.
- The fields of one step have to be next to each other. Fields in different places of the form need a step each.
- The tour does not open a closed group or a collapsed section to reach a field; the step is skipped.
- "Seen" is remembered per browser, not per user account. See [Starting by itself](#starting-by-itself).
- The list of steps in the settings names each step by its title. A step without a title shows as a dash there.
- A title is plain text. Only the text of a step is Markdown.
- The size of the title and the text is that of the app, and the greatest width of the box is fixed.
- An image is stored by its full address on the instance it was uploaded to, and shows only to users who may read the file. An image at the address of another site does not show under the usual settings of Directus. See [The text of a step](#the-text-of-a-step).
- When the folder of Image folder is deleted, the option still holds it: an upload from the editor of a step then fails with the app's error "Invalid foreign key" until another folder is chosen.
- An image which loads late makes the box grow when it arrives, and the box may then move to a side with more room.
- The box has no arrow which points at the field; the cut-out shows what is meant.
- A selector is not checked when it is typed in. One which is no valid CSS, or matches nothing, makes its step one which is skipped.
- In a batch edit and in a comparison the field draws nothing, but still takes its row in the form.
- The fixed texts of the tour ("Start tour", "Close", the notice of a tour without steps, the line an administrator reads about fields which are not next to each other, and what a screen reader hears of a step and of a text which scrolls) are in English. Back, Next and Done are in the language of the user.

## Development

This package lives in the [directus-extensions](https://github.com/dkrutsko/directus-extensions) repository, whose README covers the setup, the test Directus and releasing. The test Directus has a demo of the tour with every option, [described in its README](https://github.com/dkrutsko/directus-extensions/blob/main/sandbox/README.md#demos). After `npm install` in the repository root, run these in `packages/tour`:

```bash
npm run dev       # watch build, unminified
npm run check     # vue-tsc, then tsc over the tests
npm test          # vitest
npm run build
npm run validate
```

The code is laid out as follows:

- `src/index.ts` declares the interface and its options, `src/interface.vue` is the component with the button, the tour and all styles, and `src/preview.ts` is the drawing in the interface picker.
- `src/tour.ts` and `src/placement.ts` are everything which needs no browser: what the options and the steps come to, what is remembered, what a key means, and the geometry: which fields are highlighted together, the shape of the cut-out, the way from one step to the next, and where the box goes. They use no Vue, DOM or Directus APIs, so the tests run them in Node.
- `src/dom.ts` is what the tour reads from the page: where a target is, what clips and what scrolls it, what can take the focus.
- `tests` holds the unit tests, and `sandbox` the browser tests which run in a real Directus.

## License

[MIT](https://github.com/dkrutsko/directus-extensions/blob/main/packages/tour/LICENSE)
