import { describe, expect, it } from 'vitest';
import { MOST_PRESETS, readOptions } from '../src/options';

describe('readOptions', () => {
	it('has defaults for a field without options', () => {
		expect(readOptions({})).toEqual({ opacity: false, mode: 'hue', presets: [] });
		expect(readOptions({ opacity: undefined, mode: undefined, presets: undefined })).toEqual({ opacity: false, mode: 'hue', presets: [] });
		expect(readOptions({ opacity: null, mode: null, presets: null })).toEqual({ opacity: false, mode: 'hue', presets: [] });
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

		for (const value of ['#123456', { name: 'x', color: '#123456' }, 5, true]) expect(readOptions({ presets: value }).presets).toEqual([]);
	});

	it('cuts a long name and a long list', () => {
		const many = Array.from({ length: MOST_PRESETS + 40 }, (_, index) => ({ name: `Color ${index}`, color: '#123456' }));
		expect(readOptions({ presets: many }).presets).toHaveLength(MOST_PRESETS);

		const [preset] = readOptions({ presets: [{ name: 'x'.repeat(500), color: '#123456' }] }).presets;
		expect(preset!.name).toHaveLength(80);
	});
});
