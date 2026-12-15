import { describe, expect, test } from 'vitest';
import { parseHex } from '../src/color';
import { contrastFor, DEFAULT_PRESETS, MOST_CONTRAST, MOST_PRESETS, readOptions } from '../src/options';
import { RECENT_MOST } from '../src/recent';

describe('readOptions', () => {
	test('has defaults for a field without options', () => {
		const defaults = { opacity: false, slider: 'hue', input: 'drag', placement: 'auto', recent: 0, contrast: [], presets: DEFAULT_PRESETS };

		expect(readOptions({})).toEqual(defaults);
		expect(
			readOptions({
				opacity: undefined,
				slider: undefined,
				input: undefined,
				placement: undefined,
				recent: undefined,
				defaults: undefined,
				presets: undefined,
			}),
		).toEqual(defaults);
		expect(readOptions({ opacity: null, slider: null, input: null, placement: null, recent: null, defaults: null, presets: null })).toEqual(defaults);
	});

	test('takes one of the three input methods, and a drag for anything else', () => {
		for (const input of ['drag', 'relative', 'position']) expect(readOptions({ input }).input).toBe(input);
		for (const input of ['', 'Relative', 'piece', 'none', 3, {}, ['relative']]) expect(readOptions({ input }).input).toBe('drag');
	});

	test('offers as many recent colours as the field asks for, up to two lines of them, and none for anything else', () => {
		expect(RECENT_MOST).toBe(28);

		for (const recent of [0, 1, 4, 14, 28]) expect(readOptions({ recent }).recent).toBe(recent);
		for (const recent of [29, 100, 1e9]) expect(readOptions({ recent }).recent).toBe(28);
		for (const recent of [-1, -0.5, -1e9]) expect(readOptions({ recent }).recent).toBe(0);

		expect(readOptions({ recent: 4.9 }).recent).toBe(4);
		expect(Object.is(readOptions({ recent: -0 }).recent, 0)).toBe(true);

		for (const recent of [true, false, undefined, null, '', '8', NaN, Infinity, -Infinity, {}, [8]]) expect(readOptions({ recent }).recent).toBe(0);
	});

	test('shows the contrast with the colours the field names, in the form of its presets, each as a solid colour', () => {
		const pair = [
			{ name: 'White', color: '#FFFFFF' },
			{ name: 'Black', color: '#000000' },
		];

		expect(readOptions({ contrast: pair }).contrast).toEqual(pair.map((entry) => ({ ...entry, field: null })));
		expect(readOptions({ contrast: [{ name: '  Paper ', color: '#fff' }, { color: '000' }, { name: 7, color: ' #0b1fa8 ' }] }).contrast).toEqual([
			{ name: 'Paper', color: '#FFFFFF', field: null },
			{ name: '#000000', color: '#000000', field: null },
			{ name: '#0B1FA8', color: '#0B1FA8', field: null },
		]);

		// No colour keeps its opacity, and one which is there twice is there twice: the list is shown as it is set.
		const twice = [
			{ name: 'Ink', color: '#0B1FA880' },
			{ name: 'Again', color: '#0b1fa8' },
		];
		const both = [
			{ name: 'Ink', color: '#0B1FA8', field: null },
			{ name: 'Again', color: '#0B1FA8', field: null },
		];

		expect(readOptions({ contrast: twice }).contrast).toEqual(both);
		expect(readOptions({ contrast: twice, opacity: true }).contrast).toEqual(both);
	});

	test('takes a field of the item for a colour of the contrast, with or without a colour to fall back on', () => {
		const entries = [{ name: 'Background', field: 'background' }, { name: 'Border', color: '#d0d7de', field: ' border ' }, { field: 'accent' }];

		expect(readOptions({ contrast: entries }).contrast).toEqual([
			{ name: 'Background', color: null, field: 'background' },
			{ name: 'Border', color: '#D0D7DE', field: 'border' },
			{ name: 'accent', color: null, field: 'accent' },
		]);

		// What is no name of a field is none: the entry is then a colour, or nothing.
		const odd = [
			{ name: 'Path', field: 'author.color' },
			{ name: 'Long', field: 'f'.repeat(65) },
			{ name: 'Number', field: 7 },
			{ name: 'Blank', color: '#000', field: '  ' },
			{ name: 'Null', color: '#fff', field: null },
		];

		expect(readOptions({ contrast: odd }).contrast).toEqual([
			{ name: 'Blank', color: '#000000', field: null },
			{ name: 'Null', color: '#FFFFFF', field: null },
		]);

		// A field which two entries name is taken for both: they differ in the colour they fall back on.
		const again = [
			{ name: 'White', color: '#FFFFFF', field: 'background' },
			{ name: 'Black', color: '#000000' },
			{ name: 'Green', color: '#00FF00', field: 'background' },
		];

		expect(readOptions({ contrast: again }).contrast).toEqual([
			{ name: 'White', color: '#FFFFFF', field: 'background' },
			{ name: 'Black', color: '#000000', field: null },
			{ name: 'Green', color: '#00FF00', field: 'background' },
		]);
	});

	test('leaves out what is no colour with a name, and shows no contrast for what is no list', () => {
		const mixed = ['#FFFFFF', null, 7, {}, [], { name: 'No color' }, { name: 'Named', color: 'white' }, { name: 'Good', color: '#000000' }];

		expect(readOptions({ contrast: mixed }).contrast).toEqual([{ name: 'Good', color: '#000000', field: null }]);

		for (const contrast of [undefined, null, [], '', '#000000', true, 0, {}]) expect(readOptions({ contrast }).contrast, String(contrast)).toEqual([]);
	});

	test('shows the contrast with no more colours than a line holds: the first of the list, also where two are alike', () => {
		const many = Array.from({ length: 12 }, (_, index) => ({ name: `Blue ${index}`, color: `#0000${(Math.floor(index / 2) + 16).toString(16)}` }));

		expect(MOST_CONTRAST).toBe(5);
		expect(readOptions({ contrast: many }).contrast.map(({ color }) => color)).toEqual(['#000010', '#000010', '#000011', '#000011', '#000012']);
	});

	test('counts an entry with a field among the colours of the contrast, of which there are no more than a line holds', () => {
		const many = Array.from({ length: 8 }, (_, index) => ({ name: `Field ${index}`, field: `field_${index}` }));

		expect(readOptions({ contrast: many }).contrast.map(({ field }) => field)).toEqual(['field_0', 'field_1', 'field_2', 'field_3', 'field_4']);
	});

	test('keeps a colour which a field has twice among its presets, where it is not the contrast', () => {
		const twice = [
			{ name: 'One', color: '#123456' },
			{ name: 'Two', color: '#123456' },
		];

		expect(readOptions({ defaults: false, presets: twice }).presets).toEqual(twice);
	});

	test('takes one of the six placements, and automatic for anything else', () => {
		for (const placement of ['auto', 'top', 'bottom', 'start', 'end', 'center']) expect(readOptions({ placement }).placement).toBe(placement);
		for (const placement of ['', 'Top', 'left', 'right', 'middle', 2, {}, ['top']]) expect(readOptions({ placement }).placement).toBe('auto');
	});

	test('offers the colours of the stock Color interface unless the field turns them off', () => {
		const colors = DEFAULT_PRESETS.map((preset) => preset.color).join(' ');
		expect(colors).toBe('#6644FF #3399FF #2ECDA7 #FFC23B #FFA439 #E35169 #18222F #A2B5CD #FFFFFF');

		for (const preset of DEFAULT_PRESETS) {
			expect(preset.name).toMatch(/^\$t:colors\.[a-z]+$/);
			expect(parseHex(preset.color)).not.toBeNull();
		}

		// On for whatever is stored but `false`: a field without the option, and one of the stock interface.
		for (const defaults of [true, undefined, null, 0, '', 'false', {}]) expect(readOptions({ defaults }).presets).toEqual(DEFAULT_PRESETS);
		for (const presets of [undefined, null, [], '', {}]) expect(readOptions({ presets }).presets).toEqual(DEFAULT_PRESETS);

		expect(readOptions({ defaults: false }).presets).toEqual([]);
		expect(readOptions({ defaults: false, presets: null }).presets).toEqual([]);
	});

	test('hands out the default colours as a list of its own each time', () => {
		const first = readOptions({}).presets;
		first[0]!.name = 'Changed';
		first.pop();

		expect(readOptions({}).presets).toEqual(DEFAULT_PRESETS);
		expect(DEFAULT_PRESETS).toHaveLength(9);
	});

	test('offers the default colours first, and then the presets of the field', () => {
		const presets = [
			{ name: 'Harbor', color: '#1F6FEB' },
			{ name: 'Moss', color: '#2DA44E' },
		];

		expect(readOptions({ presets }).presets).toEqual([...DEFAULT_PRESETS, ...presets]);
		expect(readOptions({ defaults: true, presets }).presets).toEqual([...DEFAULT_PRESETS, ...presets]);
		expect(readOptions({ defaults: false, presets }).presets).toEqual(presets);
	});

	test('offers a default colour which the field has as a preset once, as the preset of the field', () => {
		const presets = [
			{ name: 'Paper', color: '#ffffff' },
			{ name: 'Brand', color: '#64F' },
			{ name: 'Mist', color: '#A2B5CD80' },
		];

		const names = (raw: Parameters<typeof readOptions>[0]) => readOptions(raw).presets.map((preset) => preset.name.replace('$t:colors.', ''));

		// Purple and white are the field's own. With an opacity the gray of the field is another colour than the default one.
		expect(names({ presets })).toEqual(['blue', 'green', 'yellow', 'orange', 'red', 'black', 'Paper', 'Brand', 'Mist']);
		expect(names({ presets, opacity: true })).toEqual(['blue', 'green', 'yellow', 'orange', 'red', 'black', 'gray', 'Paper', 'Brand', 'Mist']);
	});

	test('offers none of its own where the presets are set to what is no list', () => {
		for (const value of ['', 0, false, 'none', {}, null, []]) expect(readOptions({ defaults: false, presets: value }).presets).toEqual([]);
	});

	test('takes an opacity only from `true`', () => {
		expect(readOptions({ opacity: true }).opacity).toBe(true);
		for (const value of [false, 'true', 1, {}, []]) expect(readOptions({ opacity: value }).opacity).toBe(false);
	});

	test('takes one of the six modes, and hue for anything else', () => {
		for (const slider of ['hue', 'saturation', 'brightness', 'red', 'green', 'blue']) expect(readOptions({ slider }).slider).toBe(slider);
		for (const slider of ['', 'Red', 'alpha', 3, {}, ['red']]) expect(readOptions({ slider }).slider).toBe('hue');
	});

	test('reads presets in the form the stock Color interface stores', () => {
		const presets = [
			{ name: 'Harbor', color: '#1f6feb' },
			{ name: '  Moss ', color: '2DA44E' },
			{ name: 'Short', color: '#0f8' },
		];

		expect(readOptions({ defaults: false, presets }).presets).toEqual([
			{ name: 'Harbor', color: '#1F6FEB' },
			{ name: 'Moss', color: '#2DA44E' },
			{ name: 'Short', color: '#00FF88' },
		]);
	});

	test('calls a preset without a name by its colour', () => {
		expect(
			readOptions({ defaults: false, presets: [{ color: '#123456' }, { name: '   ', color: '#654321' }, { name: 7, color: '#000' }] }).presets,
		).toEqual([
			{ name: '#123456', color: '#123456' },
			{ name: '#654321', color: '#654321' },
			{ name: '#000000', color: '#000000' },
		]);
	});

	test('keeps the opacity of a preset only where the field takes one', () => {
		const presets = [
			{ name: 'Shade', color: '#00000066' },
			{ name: 'Solid', color: '#123456FF' },
		];

		expect(readOptions({ defaults: false, opacity: true, presets }).presets).toEqual([
			{ name: 'Shade', color: '#00000066' },
			{ name: 'Solid', color: '#123456' },
		]);

		expect(readOptions({ defaults: false, presets }).presets).toEqual([
			{ name: 'Shade', color: '#000000' },
			{ name: 'Solid', color: '#123456' },
		]);
	});

	test('leaves out what is no preset', () => {
		const presets = [
			null,
			'red',
			12,
			[],
			{ name: 'No color' },
			{ name: 'Named', color: 'red' },
			{ name: 'Variable', color: 'var(--theme--primary)' },
			{ name: 'Good', color: '#ABCDEF' },
		];
		expect(readOptions({ defaults: false, presets }).presets).toEqual([{ name: 'Good', color: '#ABCDEF' }]);

		expect(readOptions({ defaults: false, presets: [null, 'red'] }).presets).toEqual([]);
	});

	test('cuts a long name and a long list', () => {
		const many = Array.from({ length: MOST_PRESETS + 40 }, (_, index) => ({ name: `Color ${index}`, color: '#123456' }));
		expect(readOptions({ defaults: false, presets: many }).presets).toHaveLength(MOST_PRESETS);

		const [preset] = readOptions({ defaults: false, presets: [{ name: 'x'.repeat(500), color: '#123456' }] }).presets;
		expect(preset!.name).toHaveLength(80);
	});
});

describe('contrastFor', () => {
	const held: Record<string, string> = { background: '#102030', border: '#FFFFFF80', title: '#336699' };
	const colorOf = (field: string) => parseHex(held[field]);

	const { contrast } = readOptions({
		contrast: [
			{ name: 'White', color: '#FFFFFF' },
			{ name: 'Background', field: 'background' },
			{ name: 'Border', color: '#D0D7DE', field: 'border' },
			{ name: 'Accent', color: '#0B1FA8', field: 'accent' },
			{ name: 'Missing', field: 'missing' },
		],
	});

	test('gives an entry with a field the colour which that field holds, without its opacity', () => {
		expect(contrastFor(contrast, 'title', colorOf)).toEqual([
			{ name: 'White', color: '#FFFFFF' },
			{ name: 'Background', color: '#102030' },
			{ name: 'Border', color: '#FFFFFF' },
			{ name: 'Accent', color: '#0B1FA8' },
		]);
	});

	test('falls back on the colour of the entry where the field holds none, and leaves the entry out without one', () => {
		expect(contrastFor(contrast, null, () => null)).toEqual([
			{ name: 'White', color: '#FFFFFF' },
			{ name: 'Border', color: '#D0D7DE' },
			{ name: 'Accent', color: '#0B1FA8' },
		]);
	});

	test('does not compare a field with itself, and shows a colour again which two entries come to', () => {
		const asked: string[] = [];
		const own = contrastFor(contrast, 'border', (field) => (asked.push(field), colorOf(field)));

		expect(asked).not.toContain('border');
		expect(own.find(({ name }) => name === 'Border')).toEqual({ name: 'Border', color: '#D0D7DE' });

		expect(contrastFor(contrast, null, () => parseHex('#FFFFFF')).map(({ color }) => color)).toEqual([
			'#FFFFFF',
			'#FFFFFF',
			'#FFFFFF',
			'#FFFFFF',
			'#FFFFFF',
		]);
	});
});
