import { describe, expect, test } from 'vitest';
import {
	DEFAULT_ICON,
	DEFAULT_LABEL,
	announcement,
	arrowMove,
	formOrder,
	hashOf,
	leftOutText,
	markSeen,
	progressText,
	readOptions,
	readStep,
	readSteps,
	stepBefore,
	storageKey,
	storagePrefix,
	wasSeen,
} from '../src/tour';
import type { Placed, SeenStore, Step } from '../src/tour';

/** A step as `readStep` gives it, with everything at its default but what is named. */
const step = (overrides: Partial<Step> = {}): Step => ({
	target: null,
	title: '',
	description: '',
	side: 'auto',
	align: 'start',
	...overrides,
});

describe('a step', () => {
	test('with a field points at that field', () => {
		expect(readStep({ fields: ['title'], title: 'The title' })).toEqual(step({ target: { kind: 'fields', keys: ['title'] }, title: 'The title' }));
	});

	test('with several fields points at all of them, in the order they were chosen', () => {
		expect(readStep({ fields: ['add', 'remove', 'notes'] })?.target).toEqual({ kind: 'fields', keys: ['add', 'remove', 'notes'] });
	});

	test('names each field once, without the space around its key, and passes over what is no key', () => {
		expect(readStep({ fields: [' title ', 'title', '', '  ', null, 7, ['body'], { key: 'body' }, 'body'] })?.target).toEqual({
			kind: 'fields',
			keys: ['title', 'body'],
		});
	});

	test('takes one key which is no list as a list of one', () => {
		expect(readStep({ fields: ' title ' })?.target).toEqual({ kind: 'fields', keys: ['title'] });
	});

	test('with only a selector points at what the selector matches', () => {
		expect(readStep({ element: '.header-bar .actions' })?.target).toEqual({ kind: 'selector', selector: '.header-bar .actions' });
	});

	test('with both points at the fields', () => {
		expect(readStep({ fields: ['title'], element: '.header-bar' })?.target).toEqual({ kind: 'fields', keys: ['title'] });
	});

	test('with neither is a step for the middle of the window', () => {
		expect(readStep({ title: 'Welcome', description: 'A few words.' })).toEqual(step({ title: 'Welcome', description: 'A few words.' }));
	});

	test('with fields or a selector of spaces, or of another type, has no target', () => {
		for (const empty of ['', '   ', null, undefined, 0, 12, true, {}, [], [''], [null, 3]]) {
			expect(readStep({ fields: empty, element: empty, title: 'Welcome' })?.target).toBeNull();
		}

		// No field leaves the selector its turn.
		expect(readStep({ fields: ['  '], element: '#save' })?.target).toEqual({ kind: 'selector', selector: '#save' });
	});

	test('with no text and no target says nothing and is dropped', () => {
		expect(readStep({})).toBeNull();
		expect(readStep({ title: '  ', description: '\n', fields: [], element: null })).toBeNull();
		expect(readStep({ side: 'top', align: 'end' })).toBeNull();
	});

	test('with a target and no text is kept', () => {
		expect(readStep({ fields: ['title'] })).toEqual(step({ target: { kind: 'fields', keys: ['title'] } }));
	});

	test('which is no object is dropped', () => {
		for (const entry of [null, undefined, 'title', 3, true, [], [{ fields: ['title'] }], () => ({ fields: ['title'] })]) {
			expect(readStep(entry)).toBeNull();
		}
	});

	test('keeps its text as text: trimmed at the ends, with its line breaks and its markup', () => {
		const read = readStep({ title: '  <b>Bold</b>  ', description: ' One line.\nAnother.\n\n<img src=x onerror=alert(1)> ' });

		expect(read?.title).toBe('<b>Bold</b>');
		expect(read?.description).toBe('One line.\nAnother.\n\n<img src=x onerror=alert(1)>');
	});

	test('reads text of another type as no text', () => {
		expect(readStep({ fields: ['title'], title: 12, description: { text: 'x' } })).toEqual(step({ target: { kind: 'fields', keys: ['title'] } }));
	});

	test('takes each side and each alignment', () => {
		for (const side of ['auto', 'top', 'bottom', 'start', 'end']) expect(readStep({ fields: ['a'], side })?.side).toBe(side);
		for (const align of ['start', 'center', 'end']) expect(readStep({ fields: ['a'], align })?.align).toBe(align);
	});

	test('reads a side or an alignment it does not know as the default', () => {
		for (const odd of ['left', 'right', 'over', 'TOP', ' top', '', null, undefined, 1, {}, ['top']]) {
			expect(readStep({ fields: ['a'], side: odd })?.side).toBe('auto');
		}

		for (const odd of ['middle', 'left', 'Center', '', null, undefined, 0, {}, ['end']]) {
			expect(readStep({ fields: ['a'], align: odd })?.align).toBe('start');
		}
	});
});

describe('the steps of a tour', () => {
	test('are none when the option is missing or is no list', () => {
		for (const raw of [undefined, null, '', 'steps', 0, 5, true, {}, { 0: { fields: ['a'] }, length: 1 }]) {
			expect(readSteps(raw)).toEqual([]);
		}
	});

	test('are none for a list of things which are no steps', () => {
		expect(readSteps([null, undefined, 'title', 1, [], {}, { title: ' ' }])).toEqual([]);
	});

	test('keep their order, without the entries which say nothing', () => {
		const steps = readSteps([{ title: 'Welcome' }, null, { fields: ['title'] }, {}, { element: '#save', title: 'Save' }, 'x', { description: 'Bye' }]);

		expect(steps.map((entry) => entry.title || entry.description || entry.target)).toEqual([
			'Welcome',
			{ kind: 'fields', keys: ['title'] },
			'Save',
			'Bye',
		]);
	});
});

describe('the options', () => {
	test('have their defaults when nothing is set', () => {
		expect(readOptions({})).toEqual({ steps: [], buttonLabel: DEFAULT_LABEL, buttonIcon: DEFAULT_ICON, buttonType: 'normal', autoStart: false });
		expect(DEFAULT_LABEL).toBe('Start tour');
		expect(DEFAULT_ICON).toBe('tour');
	});

	test('are taken as they are set', () => {
		const options = readOptions({
			steps: [{ fields: ['title'] }],
			buttonLabel: ' Show me around ',
			buttonIcon: 'explore',
			buttonType: 'success',
			autoStart: true,
		});

		expect(options.steps).toHaveLength(1);
		expect(options.buttonLabel).toBe('Show me around');
		expect(options.buttonIcon).toBe('explore');
		expect(options.buttonType).toBe('success');
		expect(options.autoStart).toBe(true);
	});

	test('read a label which is empty or no text as the default', () => {
		for (const odd of ['', '   ', null, undefined, 0, 7, true, {}, ['Go']]) {
			expect(readOptions({ buttonLabel: odd }).buttonLabel).toBe(DEFAULT_LABEL);
		}
	});

	test('tell an icon which was cleared from one which was never set', () => {
		expect(readOptions({ buttonIcon: null }).buttonIcon).toBeNull();
		expect(readOptions({ buttonIcon: undefined }).buttonIcon).toBe(DEFAULT_ICON);
		expect(readOptions({}).buttonIcon).toBe(DEFAULT_ICON);
	});

	test('read an icon which is empty or no text as the default', () => {
		for (const odd of ['', '  ', 0, 3, true, false, {}, ['save']]) {
			expect(readOptions({ buttonIcon: odd }).buttonIcon).toBe(DEFAULT_ICON);
		}
	});

	test('take each type of button, and read one they do not know as the quiet one', () => {
		for (const type of ['normal', 'primary', 'info', 'success', 'warning', 'danger']) expect(readOptions({ buttonType: type }).buttonType).toBe(type);

		for (const odd of ['', 'Primary', ' danger', 'secondary', 'error', null, undefined, 0, 1, true, {}, ['info']]) {
			expect(readOptions({ buttonType: odd }).buttonType).toBe('normal');
		}
	});

	test('start the tour by itself only for `true`', () => {
		for (const odd of [false, null, undefined, 1, 'true', {}, []]) expect(readOptions({ autoStart: odd }).autoStart).toBe(false);
	});

	test('never throw, whatever is stored', () => {
		const odd = [undefined, null, 0, 1, '', 'x', true, false, [], {}, [[]], [null], { steps: 1 }, Symbol('s'), () => 1, 10n, Number.NaN];

		for (const steps of odd) {
			for (const other of odd) {
				expect(() => readOptions({ steps, buttonLabel: other, buttonIcon: other, autoStart: other })).not.toThrow();
			}
		}
	});
});

describe('the fields in the order of the form', () => {
	/** A field of a collection, at the top of the form and with nothing to order it by unless it is said. */
	const placed = (key: string, overrides: Partial<Placed> = {}): Placed => ({ key, group: null, sort: null, id: null, system: false, ...overrides });
	const keysOf = (fields: Placed[]) => formOrder(fields).map((field) => field.key);

	test('are ordered by their sort', () => {
		expect(keysOf([placed('summary', { sort: 3 }), placed('title', { sort: 1 }), placed('author', { sort: 2 })])).toEqual(['title', 'author', 'summary']);
	});

	test('with the same sort are ordered by their id', () => {
		expect(keysOf([placed('author', { sort: 1, id: 9 }), placed('title', { sort: 1, id: 4 })])).toEqual(['title', 'author']);
	});

	test('without a sort come after the ones which have one, in the order they came in', () => {
		expect(keysOf([placed('pages'), placed('isbn'), placed('title', { sort: 2 }), placed('author', { sort: 0 })])).toEqual([
			'author',
			'title',
			'pages',
			'isbn',
		]);
	});

	test('of a group come right after the group, in their own order', () => {
		const fields = [
			placed('pages', { group: 'more', sort: 2 }),
			placed('shelf', { sort: 3 }),
			placed('isbn', { group: 'more', sort: 1 }),
			placed('more', { sort: 2 }),
			placed('title', { sort: 1 }),
		];

		expect(keysOf(fields)).toEqual(['title', 'more', 'isbn', 'pages', 'shelf']);
	});

	test('of a group in a group come right after that group', () => {
		const fields = [
			placed('last', { sort: 2 }),
			placed('outer', { sort: 1 }),
			placed('deep', { group: 'inner', sort: 1 }),
			placed('inner', { group: 'outer', sort: 1 }),
			placed('beside', { group: 'outer', sort: 2 }),
		];

		expect(keysOf(fields)).toEqual(['outer', 'inner', 'deep', 'beside', 'last']);
	});

	test('of the system come before the others, whatever their sort', () => {
		expect(keysOf([placed('nickname', { sort: 1 }), placed('email', { sort: 5, system: true }), placed('name', { sort: 2, system: true })])).toEqual([
			'name',
			'email',
			'nickname',
		]);
	});

	test('whose group is not there, or is in itself, come last and are not lost', () => {
		const fields = [
			placed('stray', { group: 'gone', sort: 1 }),
			placed('one', { group: 'other', sort: 1 }),
			placed('other', { group: 'one', sort: 2 }),
			placed('title', { sort: 9 }),
		];

		expect(keysOf(fields)).toEqual(['title', 'stray', 'one', 'other']);
	});

	test('are the same fields, and the list which came in is left as it was', () => {
		const fields = [placed('b', { sort: 2 }), placed('a', { sort: 1 })];
		const ordered = formOrder(fields);

		expect(ordered).toEqual([fields[1], fields[0]]);
		expect(fields.map((field) => field.key)).toEqual(['b', 'a']);
		expect(formOrder([])).toEqual([]);
	});
});

describe('the progress', () => {
	test('counts from one, over every step of the tour', () => {
		expect(progressText(0, 5)).toBe('1 / 5');
		expect(progressText(1, 5)).toBe('2 / 5');
		expect(progressText(4, 5)).toBe('5 / 5');
		expect(progressText(0, 1)).toBe('1 / 1');
	});

	test('is announced with the title of the step', () => {
		expect(announcement(1, 5, 'The title')).toBe('Step 2 of 5: The title');
		expect(announcement(0, 3, '')).toBe('Step 1 of 3');
	});
});

describe('a step which highlights fewer fields than it names', () => {
	test('says how many, and why', () => {
		expect(leftOutText(1, 2)).toBe('Highlighted 1 of 2 fields: the fields of a step have to be next to each other in the form.');
		expect(leftOutText(2, 5)).toContain('Highlighted 2 of 5 fields');
	});
});

describe('going back', () => {
	const always = () => true;
	const never = () => false;

	/** Shown are the steps with a title; the others stand for steps whose target is not in the page. */
	const titled = (entry: Step) => entry.title !== '';
	const there = step({ title: 'There' });
	const gone = step();

	test('leads to the step before', () => {
		const steps = [step(), step(), step()];

		expect(stepBefore(steps, 1, always)).toBe(0);
		expect(stepBefore(steps, 2, always)).toBe(1);
	});

	test('is not offered on the first step', () => {
		expect(stepBefore([step(), step()], 0, always)).toBeNull();
	});

	test('passes over the steps which cannot be shown now', () => {
		expect(stepBefore([there, gone, gone, there], 3, titled)).toBe(0);
		expect(stepBefore([there, there, gone, there], 3, titled)).toBe(1);
	});

	test('is not offered when no earlier step can be shown', () => {
		// The tour opened on its second step, because the first has no target in the page.
		expect(stepBefore([gone, there, there], 1, titled)).toBeNull();
		expect(stepBefore([gone, gone, there], 2, titled)).toBeNull();
		expect(stepBefore([step(), step(), step()], 2, never)).toBeNull();

		// From the third there is the second.
		expect(stepBefore([gone, there, there], 2, titled)).toBe(1);
	});

	test('asks about each step with its place in the tour', () => {
		const asked: number[] = [];
		const steps = [step(), step(), step(), step()];

		stepBefore(steps, 3, (_entry, at) => (asked.push(at), at === 1));
		expect(asked).toEqual([2, 1]);
	});

	test('is not offered before the tour shows a step, or beyond its end', () => {
		expect(stepBefore([step(), step()], -1, always)).toBeNull();
		expect(stepBefore([step(), step()], 2, always)).toBeNull();
		expect(stepBefore([], 0, always)).toBeNull();
	});
});

describe('the arrow keys', () => {
	test('go on with the right arrow and back with the left one, left to right', () => {
		expect(arrowMove('ArrowRight', 'ltr')).toBe(1);
		expect(arrowMove('ArrowLeft', 'ltr')).toBe(-1);
	});

	test('are the other way round, right to left', () => {
		expect(arrowMove('ArrowLeft', 'rtl')).toBe(1);
		expect(arrowMove('ArrowRight', 'rtl')).toBe(-1);
	});

	test('are the only keys which move the tour', () => {
		for (const key of ['ArrowUp', 'ArrowDown', 'Enter', ' ', 'Tab', 'Escape', 'a', 'Home', 'End', 'PageDown', '']) {
			expect(arrowMove(key, 'ltr')).toBe(0);
			expect(arrowMove(key, 'rtl')).toBe(0);
		}
	});
});

describe('the hash of the steps', () => {
	const steps = () =>
		readSteps([{ title: 'Welcome' }, { fields: ['title'], title: 'The title', description: 'On the cover.' }, { element: '#save', side: 'top' }]);

	test('is the same for the same steps', () => {
		expect(hashOf(steps())).toBe(hashOf(steps()));
	});

	test('is short, and safe in a key', () => {
		expect(hashOf(steps())).toMatch(/^[0-9a-z]{1,7}$/);
		expect(hashOf([])).toMatch(/^[0-9a-z]{1,7}$/);
	});

	test('is another when a title changes', () => {
		const changed = steps();
		changed[1] = { ...changed[1]!, title: 'The Title' };
		expect(hashOf(changed)).not.toBe(hashOf(steps()));
	});

	test('is another when a text changes', () => {
		const changed = steps();
		changed[1] = { ...changed[1]!, description: 'On the spine.' };
		expect(hashOf(changed)).not.toBe(hashOf(steps()));
	});

	test('is another when a target changes', () => {
		const field = steps();
		field[1] = { ...field[1]!, target: { kind: 'fields', keys: ['name'] } };
		expect(hashOf(field)).not.toBe(hashOf(steps()));

		// A field and a selector of the same text are two targets.
		const one = readSteps([{ fields: ['title'] }]);
		const other = readSteps([{ element: 'title' }]);
		expect(hashOf(one)).not.toBe(hashOf(other));

		// One field more, and two keys which read like one.
		expect(hashOf(readSteps([{ fields: ['title', 'body'] }]))).not.toBe(hashOf(one));
		expect(hashOf(readSteps([{ fields: ['a', 'b'] }]))).not.toBe(hashOf(readSteps([{ fields: ['a,b'] }])));
	});

	test('is another when the order changes', () => {
		expect(hashOf(steps().reverse())).not.toBe(hashOf(steps()));
	});

	test('is another when a step is added or taken away', () => {
		expect(hashOf(steps().slice(0, 2))).not.toBe(hashOf(steps()));
		expect(hashOf([...steps(), ...readSteps([{ title: 'Bye' }])])).not.toBe(hashOf(steps()));
	});

	test('is another when the side or the alignment of a step changes', () => {
		const base = hashOf(readSteps([{ fields: ['a'] }]));

		for (const change of [{ side: 'top' }, { align: 'end' }]) {
			expect(hashOf(readSteps([{ fields: ['a'], ...change }]))).not.toBe(base);
		}
	});

	test('does not let text of one step run into the next', () => {
		expect(hashOf(readSteps([{ title: 'ab' }, { title: 'c' }]))).not.toBe(hashOf(readSteps([{ title: 'a' }, { title: 'bc' }])));
	});
});

describe('the storage key', () => {
	test('is stable', () => {
		expect(storageKey('u1', 'articles', 'tour', 'abc')).toBe(storageKey('u1', 'articles', 'tour', 'abc'));
		expect(storageKey('u1', 'articles', 'tour', 'abc')).toBe('directus-extension-tour:u1:articles:tour:abc');
	});

	test('is another for another user, collection, field or hash', () => {
		const keys = [
			storageKey('u1', 'articles', 'tour', 'abc'),
			storageKey('u2', 'articles', 'tour', 'abc'),
			storageKey('u1', 'pages', 'tour', 'abc'),
			storageKey('u1', 'articles', 'intro', 'abc'),
			storageKey('u1', 'articles', 'tour', 'abd'),
			storageKey(null, 'articles', 'tour', 'abc'),
		];

		expect(new Set(keys).size).toBe(keys.length);
	});

	test('keeps its parts apart, whatever they hold', () => {
		expect(storageKey('u', 'a:b', 'c', 'h')).not.toBe(storageKey('u', 'a', 'b:c', 'h'));
		expect(storageKey('u:a', 'b', 'c', 'h')).not.toBe(storageKey('u', 'a:b', 'c', 'h'));
		expect(storageKey('u', 'a', 'b', 'c:h')).not.toBe(storageKey('u', 'a', 'b:c', 'h'));
	});

	test('starts with what all keys of the tour share', () => {
		const prefix = storagePrefix('u1', 'articles', 'tour');

		expect(storageKey('u1', 'articles', 'tour', 'abc').startsWith(prefix)).toBe(true);
		expect(storageKey('u1', 'articles', 'tour', 'xyz').startsWith(prefix)).toBe(true);

		// Not the key of a field whose name only starts the same.
		expect(storageKey('u1', 'articles', 'tour2', 'abc').startsWith(prefix)).toBe(false);
		expect(storageKey('u1', 'articles2', 'tour', 'abc').startsWith(prefix)).toBe(false);
	});
});

/** A store as a browser has it, over a map. */
function memory(initial: Record<string, string> = {}): SeenStore & { data: Map<string, string> } {
	const data = new Map(Object.entries(initial));

	return {
		data,
		get length() {
			return data.size;
		},
		key: (index) => [...data.keys()][index] ?? null,
		getItem: (key) => data.get(key) ?? null,
		setItem: (key, value) => void data.set(key, value),
		removeItem: (key) => void data.delete(key),
	};
}

/** A store which refuses everything, as a browser with its storage blocked does. */
const blocked: SeenStore = {
	get length(): number {
		throw new Error('blocked');
	},
	key: () => {
		throw new Error('blocked');
	},
	getItem: () => {
		throw new Error('blocked');
	},
	setItem: () => {
		throw new Error('blocked');
	},
	removeItem: () => {
		throw new Error('blocked');
	},
};

describe('what is remembered', () => {
	const prefix = storagePrefix('u1', 'articles', 'tour');
	const key = storageKey('u1', 'articles', 'tour', 'abc');

	test('a tour is not seen until it is marked', () => {
		const store = memory();

		expect(wasSeen(store, key)).toBe(false);
		markSeen(store, key, prefix);
		expect(wasSeen(store, key)).toBe(true);
	});

	test('a tour whose steps changed has not been seen', () => {
		const store = memory();
		markSeen(store, key, prefix);

		expect(wasSeen(store, storageKey('u1', 'articles', 'tour', 'xyz'))).toBe(false);
	});

	test('one tour of one user is one entry, however often its steps change', () => {
		const store = memory();
		const next = storageKey('u1', 'articles', 'tour', 'xyz');

		markSeen(store, key, prefix);
		markSeen(store, next, prefix);

		expect([...store.data.keys()]).toEqual([next]);
	});

	test('the entries of other tours, other users and other things are left alone', () => {
		const others = {
			[storageKey('u2', 'articles', 'tour', 'abc')]: '1',
			[storageKey('u1', 'pages', 'tour', 'abc')]: '1',
			[storageKey('u1', 'articles', 'tour2', 'abc')]: '1',
			'auth-token': 'something',
		};

		const store = memory(others);
		markSeen(store, key, prefix);

		expect(Object.fromEntries(store.data)).toEqual({ ...others, [key]: '1' });
	});

	test('marking twice changes nothing', () => {
		const store = memory();
		markSeen(store, key, prefix);
		markSeen(store, key, prefix);

		expect([...store.data.keys()]).toEqual([key]);
	});

	test('without storage nothing is seen and nothing throws', () => {
		expect(wasSeen(null, key)).toBe(false);
		expect(() => markSeen(null, key, prefix)).not.toThrow();
	});

	test('storage which refuses is "not seen", never an error', () => {
		expect(wasSeen(blocked, key)).toBe(false);
		expect(() => markSeen(blocked, key, prefix)).not.toThrow();
	});

	test('storage which is full remembers nothing, and does not throw', () => {
		const full = { ...memory(), setItem: () => { throw new Error('QuotaExceededError'); } };

		expect(() => markSeen(full, key, prefix)).not.toThrow();
		expect(wasSeen(full, key)).toBe(false);
	});
});
