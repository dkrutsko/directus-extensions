import { describe, expect, it } from 'vitest';
import { parseHex } from '../src/color';
import { DEFAULT_PRESETS, MOST_PRESETS, readOptions } from '../src/options';
import { RECENT_MOST } from '../src/recent';

describe('readOptions', () => {
	it('has defaults for a field without options', () => {
		const defaults = { opacity: false, mode: 'hue', input: 'drag', placement: 'auto', recent: 0, presets: DEFAULT_PRESETS };

		expect(readOptions({})).toEqual(defaults);
		expect(readOptions({ opacity: undefined, mode: undefined, input: undefined, placement: undefined, recent: undefined, defaults: undefined, presets: undefined })).toEqual(defaults);
		expect(readOptions({ opacity: null, mode: null, input: null, placement: null, recent: null, defaults: null, presets: null })).toEqual(defaults);
	});

	it('takes one of the three input methods, and a drag for anything else', () => {
		for (const input of ['drag', 'relative', 'position']) expect(readOptions({ input }).input).toBe(input);
		for (const input of ['', 'Relative', 'piece', 'none', 3, {}, ['relative']]) expect(readOptions({ input }).input).toBe('drag');
	});

	it('offers as many recent colours as the field asks for, up to two lines of them, and none for anything else', () => {
		expect(RECENT_MOST).toBe(28);

		for (const recent of [0, 1, 4, 14, 28]) expect(readOptions({ recent }).recent).toBe(recent);
		for (const recent of [29, 100, 1e9]) expect(readOptions({ recent }).recent).toBe(28);
		for (const recent of [-1, -0.5, -1e9]) expect(readOptions({ recent }).recent).toBe(0);

		expect(readOptions({ recent: 4.9 }).recent).toBe(4);
		expect(Object.is(readOptions({ recent: -0 }).recent, 0)).toBe(true);

		for (const recent of [true, false, undefined, null, '', '8', NaN, Infinity, -Infinity, {}, [8]]) expect(readOptions({ recent }).recent).toBe(0);
	});

	it('takes one of the six placements, and automatic for anything else', () => {
		for (const placement of ['auto', 'top', 'bottom', 'start', 'end', 'center']) expect(readOptions({ placement }).placement).toBe(placement);
		for (const placement of ['', 'Top', 'left', 'right', 'middle', 2, {}, ['top']]) expect(readOptions({ placement }).placement).toBe('auto');
	});

	it('offers the colours of the stock Color interface unless the field turns them off', () => {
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

	it('hands out the default colours as a list of its own each time', () => {
		const first = readOptions({}).presets;
		first[0]!.name = 'Changed';
		first.pop();

		expect(readOptions({}).presets).toEqual(DEFAULT_PRESETS);
		expect(DEFAULT_PRESETS).toHaveLength(9);
	});

	it('offers the default colours first, and then the presets of the field', () => {
		const presets = [
			{ name: 'Harbor', color: '#1F6FEB' },
			{ name: 'Moss', color: '#2DA44E' },
		];

		expect(readOptions({ presets }).presets).toEqual([...DEFAULT_PRESETS, ...presets]);
		expect(readOptions({ defaults: true, presets }).presets).toEqual([...DEFAULT_PRESETS, ...presets]);
		expect(readOptions({ defaults: false, presets }).presets).toEqual(presets);
	});

	it('offers a default colour which the field has as a preset once, as the preset of the field', () => {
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

	it('offers none of its own where the presets are set to what is no list', () => {
		for (const value of ['', 0, false, 'none', {}, null, []]) expect(readOptions({ defaults: false, presets: value }).presets).toEqual([]);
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

		expect(readOptions({ defaults: false, presets }).presets).toEqual([
			{ name: 'Harbor', color: '#1F6FEB' },
			{ name: 'Moss', color: '#2DA44E' },
			{ name: 'Short', color: '#00FF88' },
		]);
	});

	it('calls a preset without a name by its colour', () => {
		expect(readOptions({ defaults: false, presets: [{ color: '#123456' }, { name: '   ', color: '#654321' }, { name: 7, color: '#000' }] }).presets).toEqual([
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

		expect(readOptions({ defaults: false, opacity: true, presets }).presets).toEqual([
			{ name: 'Shade', color: '#00000066' },
			{ name: 'Solid', color: '#123456' },
		]);

		expect(readOptions({ defaults: false, presets }).presets).toEqual([
			{ name: 'Shade', color: '#000000' },
			{ name: 'Solid', color: '#123456' },
		]);
	});

	it('leaves out what is no preset', () => {
		const presets = [null, 'red', 12, [], { name: 'No color' }, { name: 'Named', color: 'red' }, { name: 'Variable', color: 'var(--theme--primary)' }, { name: 'Good', color: '#ABCDEF' }];
		expect(readOptions({ defaults: false, presets }).presets).toEqual([{ name: 'Good', color: '#ABCDEF' }]);

		expect(readOptions({ defaults: false, presets: [null, 'red'] }).presets).toEqual([]);
	});

	it('cuts a long name and a long list', () => {
		const many = Array.from({ length: MOST_PRESETS + 40 }, (_, index) => ({ name: `Color ${index}`, color: '#123456' }));
		expect(readOptions({ defaults: false, presets: many }).presets).toHaveLength(MOST_PRESETS);

		const [preset] = readOptions({ defaults: false, presets: [{ name: 'x'.repeat(500), color: '#123456' }] }).presets;
		expect(preset!.name).toHaveLength(80);
	});
});
