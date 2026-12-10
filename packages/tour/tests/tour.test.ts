import { describe, expect, test } from 'vitest';
import {
	DEFAULT_ICON,
	DEFAULT_LABEL,
	announcement,
	arrowMove,
	hashOf,
	markSeen,
	progressText,
	readOptions,
	readStep,
	readSteps,
	stepBefore,
	storageKey,
	storagePrefix,
	usesArrows,
	wasSeen,
} from '../src/tour';
import type { SeenStore, Step } from '../src/tour';

/** A step as `readStep` gives it, with everything at its default but what is named. */
const step = (overrides: Partial<Step> = {}): Step => ({
	target: null,
	title: '',
	description: '',
	side: 'auto',
	align: 'start',
	forceClick: false,
	preventBack: false,
	...overrides,
});

describe('a step', () => {
	test('with a field points at that field', () => {
		expect(readStep({ field: 'title', title: 'The title' })).toEqual(step({ target: { kind: 'field', key: 'title' }, title: 'The title' }));
	});

	test('with only a selector points at what the selector matches', () => {
		expect(readStep({ element: '.header-bar .actions' })?.target).toEqual({ kind: 'selector', selector: '.header-bar .actions' });
	});

	test('with both points at the field', () => {
		expect(readStep({ field: 'title', element: '.header-bar' })?.target).toEqual({ kind: 'field', key: 'title' });
	});

	test('with neither is a step for the middle of the window', () => {
		expect(readStep({ title: 'Welcome', description: 'A few words.' })).toEqual(step({ title: 'Welcome', description: 'A few words.' }));
	});

	test('with a field or a selector of spaces, or of another type, has no target', () => {
		for (const empty of ['', '   ', null, undefined, 0, 12, true, {}, ['title']]) {
			expect(readStep({ field: empty, element: empty, title: 'Welcome' })?.target).toBeNull();
		}

		// An empty field leaves the selector its turn.
		expect(readStep({ field: '  ', element: '#save' })?.target).toEqual({ kind: 'selector', selector: '#save' });
	});

	test('with no text and no target says nothing and is dropped', () => {
		expect(readStep({})).toBeNull();
		expect(readStep({ title: '  ', description: '\n', field: '', element: null })).toBeNull();
		expect(readStep({ side: 'top', align: 'end', forceClick: true, preventBack: true })).toBeNull();
	});

	test('with a target and no text is kept', () => {
		expect(readStep({ field: 'title' })).toEqual(step({ target: { kind: 'field', key: 'title' } }));
	});

	test('which is no object is dropped', () => {
		for (const entry of [null, undefined, 'title', 3, true, [], [{ field: 'title' }], () => ({ field: 'title' })]) {
			expect(readStep(entry)).toBeNull();
		}
	});

	test('keeps its text as text: trimmed at the ends, with its line breaks and its markup', () => {
		const read = readStep({ title: '  <b>Bold</b>  ', description: ' One line.\nAnother.\n\n<img src=x onerror=alert(1)> ' });

		expect(read?.title).toBe('<b>Bold</b>');
		expect(read?.description).toBe('One line.\nAnother.\n\n<img src=x onerror=alert(1)>');
	});

	test('reads text of another type as no text', () => {
		expect(readStep({ field: 'title', title: 12, description: { text: 'x' } })).toEqual(step({ target: { kind: 'field', key: 'title' } }));
	});

	test('takes each side and each alignment', () => {
		for (const side of ['auto', 'top', 'bottom', 'start', 'end']) expect(readStep({ field: 'a', side })?.side).toBe(side);
		for (const align of ['start', 'center', 'end']) expect(readStep({ field: 'a', align })?.align).toBe(align);
	});

	test('reads a side or an alignment it does not know as the default', () => {
		for (const odd of ['left', 'right', 'over', 'TOP', ' top', '', null, undefined, 1, {}, ['top']]) {
			expect(readStep({ field: 'a', side: odd })?.side).toBe('auto');
		}

		for (const odd of ['middle', 'left', 'Center', '', null, undefined, 0, {}, ['end']]) {
			expect(readStep({ field: 'a', align: odd })?.align).toBe('start');
		}
	});

	test('waits for a click and forbids going back only for `true`', () => {
		expect(readStep({ field: 'a', forceClick: true, preventBack: true })).toMatchObject({ forceClick: true, preventBack: true });

		for (const odd of [false, null, undefined, 1, 'true', 'yes', {}, []]) {
			expect(readStep({ field: 'a', forceClick: odd, preventBack: odd })).toMatchObject({ forceClick: false, preventBack: false });
		}
	});

	test('in the middle of the window cannot wait for a click, since there is nothing to click', () => {
		expect(readStep({ title: 'Welcome', forceClick: true })?.forceClick).toBe(false);
		expect(readStep({ element: '#save', forceClick: true })?.forceClick).toBe(true);
	});
});

describe('the steps of a tour', () => {
	test('are none when the option is missing or is no list', () => {
		for (const raw of [undefined, null, '', 'steps', 0, 5, true, {}, { 0: { field: 'a' }, length: 1 }]) {
			expect(readSteps(raw)).toEqual([]);
		}
	});

	test('are none for a list of things which are no steps', () => {
		expect(readSteps([null, undefined, 'title', 1, [], {}, { title: ' ' }])).toEqual([]);
	});

	test('keep their order, without the entries which say nothing', () => {
		const steps = readSteps([{ title: 'Welcome' }, null, { field: 'title' }, {}, { element: '#save', title: 'Save' }, 'x', { description: 'Bye' }]);

		expect(steps.map((entry) => entry.title || entry.description || entry.target)).toEqual([
			'Welcome',
			{ kind: 'field', key: 'title' },
			'Save',
			'Bye',
		]);
	});
});

describe('the options', () => {
	test('have their defaults when nothing is set', () => {
		expect(readOptions({})).toEqual({ steps: [], buttonLabel: DEFAULT_LABEL, buttonIcon: DEFAULT_ICON, autoStart: false });
		expect(DEFAULT_LABEL).toBe('Start tour');
		expect(DEFAULT_ICON).toBe('tour');
	});

	test('are taken as they are set', () => {
		const options = readOptions({ steps: [{ field: 'title' }], buttonLabel: ' Show me around ', buttonIcon: 'explore', autoStart: true });

		expect(options.steps).toHaveLength(1);
		expect(options.buttonLabel).toBe('Show me around');
		expect(options.buttonIcon).toBe('explore');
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

	test('is not offered on a step which forbids it', () => {
		const steps = [step(), step(), step({ preventBack: true }), step()];

		expect(stepBefore(steps, 2, always)).toBeNull();
		expect(stepBefore(steps, 3, always)).toBe(2);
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

	test('does not lead past a step which forbids going back, shown or not', () => {
		const wall = step({ preventBack: true });
		const shownWall = step({ preventBack: true, title: 'Wall' });

		// The wall cannot be shown: nothing before it can be reached.
		expect(stepBefore([there, wall, there], 2, titled)).toBeNull();
		expect(stepBefore([there, wall, gone, there], 3, titled)).toBeNull();

		// The wall can be shown: it is where Back leads, and from there on there is no Back.
		expect(stepBefore([there, shownWall, there], 2, titled)).toBe(1);
		expect(stepBefore([there, shownWall, there], 1, titled)).toBeNull();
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

	test('are left to what takes text', () => {
		expect(usesArrows({ tag: 'INPUT' })).toBe(true);
		expect(usesArrows({ tag: 'INPUT', type: null })).toBe(true);
		expect(usesArrows({ tag: 'input', type: 'text' })).toBe(true);
		expect(usesArrows({ tag: 'INPUT', type: 'search' })).toBe(true);
		expect(usesArrows({ tag: 'INPUT', type: 'NUMBER' })).toBe(true);
		expect(usesArrows({ tag: 'TEXTAREA' })).toBe(true);
		expect(usesArrows({ tag: 'DIV', editable: true })).toBe(true);
		expect(usesArrows({ tag: 'DIV', role: 'textbox' })).toBe(true);
	});

	test('are left to what moves with them', () => {
		expect(usesArrows({ tag: 'SELECT' })).toBe(true);
		expect(usesArrows({ tag: 'INPUT', type: 'range' })).toBe(true);
		expect(usesArrows({ tag: 'INPUT', type: 'radio' })).toBe(true);
		for (const role of ['slider', 'listbox', 'combobox', 'menu', 'menuitem', 'tab', 'tablist', 'radio', 'tree', 'grid', 'Spinbutton']) {
			expect(usesArrows({ tag: 'DIV', role })).toBe(true);
		}
	});

	test('move the tour from everything else', () => {
		expect(usesArrows({ tag: 'BUTTON' })).toBe(false);
		expect(usesArrows({ tag: 'A' })).toBe(false);
		expect(usesArrows({ tag: 'DIV' })).toBe(false);
		expect(usesArrows({ tag: 'DIV', role: 'button', editable: false })).toBe(false);
		expect(usesArrows({ tag: 'DIV', role: 'dialog' })).toBe(false);
		expect(usesArrows({ tag: 'INPUT', type: 'checkbox' })).toBe(false);
		expect(usesArrows({ tag: 'INPUT', type: 'button' })).toBe(false);
		expect(usesArrows({ tag: 'INPUT', type: 'file' })).toBe(false);
	});
});

describe('the hash of the steps', () => {
	const steps = () => readSteps([{ title: 'Welcome' }, { field: 'title', title: 'The title', description: 'On the cover.' }, { element: '#save', side: 'top' }]);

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
		field[1] = { ...field[1]!, target: { kind: 'field', key: 'name' } };
		expect(hashOf(field)).not.toBe(hashOf(steps()));

		// A field and a selector of the same text are two targets.
		const one = readSteps([{ field: 'title' }]);
		const other = readSteps([{ element: 'title' }]);
		expect(hashOf(one)).not.toBe(hashOf(other));
	});

	test('is another when the order changes', () => {
		expect(hashOf(steps().reverse())).not.toBe(hashOf(steps()));
	});

	test('is another when a step is added or taken away', () => {
		expect(hashOf(steps().slice(0, 2))).not.toBe(hashOf(steps()));
		expect(hashOf([...steps(), ...readSteps([{ title: 'Bye' }])])).not.toBe(hashOf(steps()));
	});

	test('is another when the side, the alignment or a switch of a step changes', () => {
		const base = hashOf(readSteps([{ field: 'a' }]));

		for (const change of [{ side: 'top' }, { align: 'end' }, { forceClick: true }, { preventBack: true }]) {
			expect(hashOf(readSteps([{ field: 'a', ...change }]))).not.toBe(base);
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
