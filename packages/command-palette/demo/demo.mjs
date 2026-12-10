// The demo of the Command Palette: a collection with a dozen invented mountain huts, to have something to find. The
// palette has no options and no field, so the collection shows nothing of it by itself: its notice says which key to
// press and what to type. The sandbox builds it from this file; how a definition works is in sandbox/README.md, "Demos".
import { collection, field, table } from '../../../sandbox/demo/define.mjs';

const HUTS = [
	['Alder Hut', 'Twelve beds by the river, open from May to October.'],
	['Birch Lodge', 'A wood stove, a drying room and a view of the lake.'],
	['Cairn Shelter', 'Four bunks above the pass. Bring your own stove.'],
	['Dipper Cabin', 'Beside the waterfall, half an hour from the road.'],
	['Eagle Rest', 'The highest hut of the range, staffed in summer.'],
	['Fern Hollow', 'In the beech wood, with a spring behind the house.'],
	['Gentian House', 'Thirty beds and a kitchen which serves until eight.'],
	['Hazel Ridge', 'On the ridge path, two hours from Hazel Mill.'],
	['Juniper Bothy', 'Unstaffed, always open, with room for six.'],
	['Kestrel Point', 'A lookout with two bunks and a logbook since 1962.'],
	['Larch Camp', 'Platforms for tents and a shared cooking shelter.'],
	['Marmot Hut', 'Closed in winter. The key is at the dairy below.'],
];

const demo = collection('demo_command_palette', {
	name: 'Command Palette',
	icon: 'keyboard_command_key',
	note: 'Mountain huts to find with the command palette',
	template: '{{name}}',

	about:
		'**Command Palette** opens on every page of the Data Studio with **⌘K** on a Mac and **Ctrl+K** on Windows and Linux: ' +
		'type to go to a collection, a bookmark or a page of the settings, to find an item, or to run an action, and press Enter.',

	fields: [
		field('name', 'Item', { describe: false, interface: 'input', width: 'half', note: 'What the palette shows for the item: the display template of the collection is this field.' }),
		field('description', 'Description', { describe: false, interface: 'input', width: 'half', note: 'Searched as well: the palette asks the full-text search of the API.' }),
	],

	items: HUTS.map(([name, description]) => ({ name, description })),
	presets: [table(['name', 'description'], { widths: { name: 220, description: 520 } })],
});

// The notice of a demo ends with how to try the options of its fields. The palette has none, so it says what to try.
demo.fields.find((entry) => entry.field === 'demo_intro').meta.options.text = [
	demo.fields.find((entry) => entry.field === 'demo_intro').meta.options.text.split('\n\n')[0],
	'These twelve mountain huts are only something to find. Press the key on this page and type `haz`: under the commands which fit, if any do, the palette lists the hut it found, Hazel Ridge. ' +
		'Two or more letters search the collection whose page is open, with your own permissions. From any other page, type `search command` and choose **Search Command Palette…** to search this collection alone.',
	'Also worth a try: `dark` switches the theme, `copy` copies the API URL of the item in view, and ⌘ or Ctrl with Enter opens a row in a new tab. ' +
		'`npm run demo` in the repository puts every demo back as its definition in `packages/<name>/demo` describes it.',
].join('\n\n');

export default demo;
