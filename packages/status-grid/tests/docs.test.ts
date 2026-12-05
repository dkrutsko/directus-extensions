import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { read } from '../src/grid';
import type { Preset } from '../src/grid';

// What the documentation shows is what the interface takes: the values written out in the README and in
// docs/format.md are read here, and the notices which docs/format.md lists are the ones the reader gives. People
// search that table for what their field says, so it is held to the reader both ways: every row is a notice which a
// value here brings up, every notice has a row, and every notice the source can give is brought up here.

const text = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

/** The JSON blocks of a Markdown file. */
const blocks = (file: string): unknown[] => [...text(file).matchAll(/```json\n([\s\S]*?)```/g)].map((match) => JSON.parse(match[1]!));

// The states which the examples name without defining them: those of the field in the Quick start.
const PRESETS: Preset[] = ['ok', 'warn', 'down'].map((name) => ({ name, cell: { color: '#2ECDA7' } }));

/** A block as a value: a value as it is, a cell as the one cell of a value, a pattern as the colour of such a cell. */
function valueOf(block: unknown): unknown {
	const fields = block as Record<string, unknown>;

	if ('cells' in fields) return block;
	if ('type' in fields) return { cells: [{ color: block }] };
	return { cells: [block] };
}

describe('the values in the documentation', () => {
	test.each(['README.md', 'docs/format.md'])('every JSON block of %s is read', (file) => {
		const written = blocks(file);

		expect(written.length).toBeGreaterThan(1);

		for (const block of written) {
			const reading = read(valueOf(block), PRESETS);
			expect(reading, JSON.stringify(block)).toMatchObject({ ok: true });
		}
	});

	test('the example at the top of docs/format.md reads as the text under it says', () => {
		const reading = read(blocks('docs/format.md')[0]);

		expect(reading.ok).toBe(true);
		if (!reading.ok || !reading.grid) return;

		// Seven places in rows of four: an empty one, one with a tooltip of its own, one at half its size, one
		// without a state.
		expect(reading.grid.columns).toBe(4);
		expect(reading.grid.cells).toHaveLength(7);
		expect(reading.grid.cells[3]).toBeNull();
		expect(reading.grid.cells[4]).toMatchObject({ state: 'down', tip: 'Rack 4, since Tuesday' });
		expect(reading.grid.cells[5]).toMatchObject({ state: 'ok', share: 0.5 });
		expect(reading.grid.cells[6]).toMatchObject({ state: null });
		expect(reading.grid.choices).toEqual(['ok', 'warn', 'down']);
	});
});

describe('the notices which docs/format.md lists', () => {
	// The first column of the table under "When a value is rejected". A notice which names a place starts with
	// three dots there.
	const listed = [
		...text('docs/format.md')
			.split('## When a value is rejected')[1]!
			.matchAll(/^\| `([^`]+)` \|/gm),
	].map((match) => match[1]!);

	// A value for every notice, and what the reader says of it.
	const refused: [unknown, string][] = [
		['{', 'The value is not valid JSON.'],
		[[], 'The value must be an object which holds "cells".'],
		[{}, '"cells" must be a list.'],
		[{ cells: Array.from({ length: 10_001 }, () => null) }, 'There can be 10,000 cells at most.'],
		[{ cells: [null, null, 7] }, 'Cell 3 must be the name of a shared cell, an object or null.'],
		[{ cells: [null, null, 'ook'] }, 'Cell 3: there is no shared cell "ook".'],
		[{ choices: ['ook'], cells: [] }, '"choices": there is no shared cell "ook".'],
		[{ cells: [null, null, { use: 7 }] }, 'Cell 3: "use" must be the name of a shared cell.'],
		[{ shared: [], cells: [] }, '"shared" must be an object of cells by name.'],
		[{ shared: { ok: 'green' }, cells: [] }, 'The shared cell "ok" must be an object.'],
		[{ shared: Object.fromEntries(Array.from({ length: 501 }, (_, index) => [`s${index}`, {}])), cells: [] }, 'There can be 500 shared cells at most.'],
		[
			{ shared: { a: { use: 'b' }, b: { use: 'a' } }, cells: [] },
			'The shared cell "a": the shared cells use each other in a circle, or in a chain of more than 32.',
		],
		[{ shared: { a: { reserved: 'yes' } }, cells: [] }, 'The shared cell "a": "reserved" must be true or false.'],
		[{ cells: [{ color: 'red' }] }, 'Cell 1: "red" is not a hex color or a theme variable.'],
		[{ cells: [{ color: 7 }] }, 'Cell 1: "color" must be a color or an object with "type" and "colors".'],
		[
			{ cells: [{ color: { type: 'zebra', colors: '#111111' } }] },
			'Cell 1: the "type" of a color must be one of solid, split, dot, stripes, checker, hollow.',
		],
		[{ cells: [{ color: { type: 'stripes', colors: [] } }] }, 'Cell 1: "stripes" needs one color or two in "colors".'],
		[{ cells: [{ color: { type: 'stripes', colors: [7] } }] }, 'Cell 1: "colors" must hold hex colors or theme variables.'],
		[{ cells: [{ color: { type: 'stripes', colors: '#111111', angle: '45' } }] }, 'Cell 1: "angle" must be a number of degrees.'],
		[{ cells: [{ background: 'grey' }] }, 'Cell 1: "background" must be a hex color or a theme variable.'],
		[{ cells: [{ tip: 4 }] }, 'Cell 1: "tip" must be text.'],
		[{ cells: [{ link: 7 }] }, 'Cell 1: "link" must be an address, or an object with "collection" and "id".'],
		[{ cells: [{ link: { collection: 'disks', id: 4 } }] }, 'Cell 1: the "collection" and the "id" of a link must each be text which is not empty.'],
		[{ cells: [{ link: 'javascript:alert(1)' }] }, 'Cell 1: a link cannot be a "javascript:" address.'],
		[{ cells: [{ link: 'https://' }] }, 'Cell 1: "https://" is not an address a link can open.'],
		[{ cells: [{ link: `https://example.com/${'a'.repeat(2000)}` }] }, 'Cell 1: a link can be 2,000 characters at most.'],
		[{ cells: [{ scale: '50' }] }, 'Cell 1: "scale" must be a number.'],
		[{ choices: 'ok', cells: [] }, '"choices" must be a list of names of shared cells.'],
		[{ columns: 0, cells: [] }, '"columns" must be a whole number from 1 to 1,000.'],
	];

	test.each(refused)('%j', (value, notice) => {
		expect(read(value, PRESETS)).toEqual({ ok: false, message: notice });
	});

	/** Whether a row of the table stands for a notice: as it is written, or after the place which the notice names. */
	const stands = (row: string, notice: string) => (row.startsWith('…') ? notice.endsWith(row.slice(1)) : notice === row);

	test('every row of the table is a notice the reader gives, and every notice it gives has a row', () => {
		const said = refused.map(([, notice]) => notice);
		const rows = listed.filter((row) => row !== 'The value could not be read.');

		for (const row of rows)
			expect(
				said.some((notice) => stands(row, notice)),
				`no value here brings up the row: ${row}`,
			).toBe(true);
		for (const notice of said)
			expect(
				rows.some((row) => stands(row, notice)),
				`the table has no row for: ${notice}`,
			).toBe(true);

		// One row for each, and none twice.
		expect(rows).toHaveLength(said.length);
		expect(new Set(rows).size).toBe(rows.length);

		// And the one for what nobody foresaw.
		expect(listed).toContain('The value could not be read.');
		expect(text('src/grid.ts')).toContain("message: 'The value could not be read.'");
	});

	test('every notice the source can give is one which a value above brings up', () => {
		// The notices as the source writes them: the text of every refusal, with a gap wherever it puts something in.
		const source = text('src/grid.ts');
		const written = [...source.matchAll(/new Refusal\(\s*(`[^`]*`|'[^']*'|[A-Za-z_]\w*)\s*,?\s*\)/g)].map((match) => {
			const given = match[1]!;
			if (given.startsWith('`') || given.startsWith("'")) return given.slice(1, -1);

			// A notice which is put together before it is thrown.
			const named = new RegExp(`const ${given} = \`([^\`]*)\`;`).exec(source);
			if (!named) throw new Error(`the notice "${given}" is not written out in the source`);
			return named[1]!;
		});

		const patterns = [...new Set(written)].map((notice) => {
			const parts = notice.split(/\$\{[^}]*\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
			return { notice, pattern: new RegExp(`^${parts.join('.*')}$`, 's') };
		});

		// Everything the reader refuses is found: the count is that of the notices as the source has them now.
		expect(source.match(/new Refusal\(/g)).toHaveLength(written.length);
		expect(patterns.length).toBeGreaterThan(25);

		const said = refused.map(([, notice]) => notice);
		for (const { notice, pattern } of patterns)
			expect(
				said.some((message) => pattern.test(message)),
				`no value here brings up: ${notice}`,
			).toBe(true);
	});
});
