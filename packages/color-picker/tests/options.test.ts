import { describe, expect, it } from 'vitest';
import { parseHex } from '../src/color';
import { DEFAULT_PRESETS, MOST_PRESETS, readOptions } from '../src/options';

describe('readOptions', () => {
	it('has defaults for a field without options', () => {
		const defaults = { opacity: false, mode: 'hue', input: 'drag', placement: 'auto', presets: DEFAULT_PRESETS };

		expect(readOptions({})).toEqual(defaults);
		expect(readOptions({ opacity: undefined, mode: undefined, input: undefined, placement: undefined, presets: undefined })).toEqual(defaults);
		expect(readOptions({ opacity: null, mode: null, input: null, placement: null })).toEqual(defaults);
	});

	it('takes one of the three input methods, and a drag for anything else', () => {
		for (const input of ['drag', 'relative', 'position']) expect(readOptions({ input }).input).toBe(input);
		for (const input of ['', 'Relative', 'piece', 'none', 3, {}, ['relative']]) expect(readOptions({ input }).input).toBe('drag');
	});

	it('takes one of the six placements, and automatic for anything else', () => {
		for (const placement of ['auto', 'top', 'bottom', 'start', 'end', 'center']) expect(readOptions({ placement }).placement).toBe(placement);
		for (const placement of ['', 'Top', 'left', 'right', 'middle', 2, {}, ['top']]) expect(readOptions({ placement }).placement).toBe('auto');
	});

	it('offers the colours of the stock Color interface to a field whose presets were never set', () => {
		const colors = DEFAULT_PRESETS.map((preset) => preset.color).join(' ');
		expect(colors).toBe('#6644FF #3399FF #2ECDA7 #FFC23B #FFA439 #E35169 #18222F #A2B5CD #FFFFFF');

		for (const preset of DEFAULT_PRESETS) {
			expect(preset.name).toMatch(/^\$t:colors\.[a-z]+$/);
			expect(parseHex(preset.color)).not.toBeNull();
		}

		expect(readOptions({}).presets).toEqual(DEFAULT_PRESETS);
		expect(readOptions({ presets: undefined }).presets).toEqual(DEFAULT_PRESETS);
	});

	it('hands out the default presets as a list of its own each time', () => {
		const first = readOptions({}).presets;
		first[0]!.name = 'Changed';
		first.pop();

		expect(readOptions({}).presets).toEqual(DEFAULT_PRESETS);
		expect(DEFAULT_PRESETS).toHaveLength(9);
	});

	it('offers nothing where the list of presets is empty, or was emptied in the options form, which stores `null`', () => {
		expect(readOptions({ presets: [] }).presets).toEqual([]);
		expect(readOptions({ presets: null }).presets).toEqual([]);
	});

	it('offers nothing where the presets are set to what is no list', () => {
		for (const value of ['', 0, false, 'none', {}]) expect(readOptions({ presets: value }).presets).toEqual([]);
	});

	it('takes an opacity only from `true`', () => {
		expect(readOptions({ opacity: true }).opacity).toBe(true);
		for (const value of [false, 'true', 1, {}, []]) expect(readOptions({ opacity: value }).opacity).toBe(false);
	});

	it('takes one of the six modes, and hue for anything else', () => {
		for (const mode of ['hue', 'saturation', 'brightness', 'red', 'green', 'blue']) expect(readOptions({ mode }).mode).toBe(mode);
		for (const mode of ['', 'Red', 'alpha', 3, {}, ['red']]) expect(readOptions({ mode }).mode).toBe('hue');
	});

	it('reads presets in the form the stock Color interface stores', () => {
		const presets = [
			{ name: 'Harbor', color: '#1f6feb' },
			{ name: '  Moss ', color: '2DA44E' },
			{ name: 'Short', color: '#0f8' },
		];

		expect(readOptions({ presets }).presets).toEqual([
			{ name: 'Harbor', color: '#1F6FEB' },
			{ name: 'Moss', color: '#2DA44E' },
			{ name: 'Short', color: '#00FF88' },
		]);
	});

	it('calls a preset without a name by its colour', () => {
		expect(readOptions({ presets: [{ color: '#123456' }, { name: '   ', color: '#654321' }, { name: 7, color: '#000' }] }).presets).toEqual([
			{ name: '#123456', color: '#123456' },
			{ name: '#654321', color: '#654321' },
			{ name: '#000000', color: '#000000' },
		]);
	});

	it('keeps the opacity of a preset only where the field takes one', () => {
		const presets = [
			{ name: 'Shade', color: '#00000066' },
			{ name: 'Solid', color: '#123456FF' },
		];

		expect(readOptions({ opacity: true, presets }).presets).toEqual([
			{ name: 'Shade', color: '#00000066' },
			{ name: 'Solid', color: '#123456' },
		]);

		expect(readOptions({ presets }).presets).toEqual([
			{ name: 'Shade', color: '#000000' },
			{ name: 'Solid', color: '#123456' },
		]);
	});

	it('leaves out what is no preset', () => {
		const presets = [null, 'red', 12, [], { name: 'No color' }, { name: 'Named', color: 'red' }, { name: 'Variable', color: 'var(--theme--primary)' }, { name: 'Good', color: '#ABCDEF' }];
		expect(readOptions({ presets }).presets).toEqual([{ name: 'Good', color: '#ABCDEF' }]);

		expect(readOptions({ presets: [null, 'red'] }).presets).toEqual([]);
	});

	it('cuts a long name and a long list', () => {
		const many = Array.from({ length: MOST_PRESETS + 40 }, (_, index) => ({ name: `Color ${index}`, color: '#123456' }));
		expect(readOptions({ presets: many }).presets).toHaveLength(MOST_PRESETS);

		const [preset] = readOptions({ presets: [{ name: 'x'.repeat(500), color: '#123456' }] }).presets;
		expect(preset!.name).toHaveLength(80);
	});
});
