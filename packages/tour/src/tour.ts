// The part of the tour which needs no Vue, DOM or Directus: what the options
// and the steps come to, what is remembered about a tour which was seen, the
// texts which are put together, and what a key means. The unit tests run it
// in Node. The geometry is in placement.ts.

export const DEFAULT_LABEL = 'Start tour';
export const DEFAULT_ICON = 'tour';

export const SIDES = ['auto', 'top', 'bottom', 'start', 'end'] as const;
export const ALIGNMENTS = ['start', 'center', 'end'] as const;

export type Side = (typeof SIDES)[number];
export type Align = (typeof ALIGNMENTS)[number];
export type Direction = 'ltr' | 'rtl';

/** What a step points at: a field of the form by its key, anything on the page by a CSS selector, or nothing. */
export type Target = { kind: 'field'; key: string } | { kind: 'selector'; selector: string } | null;

export type Step = {
	target: Target;
	title: string;
	description: string;
	side: Side;
	align: Align;
	forceClick: boolean;
	preventBack: boolean;
};

export type Options = {
	steps: Step[];
	buttonLabel: string;
	/** `null` is a button without an icon. */
	buttonIcon: string | null;
	autoStart: boolean;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

/** Text of an option: a string without the space around it, and nothing for anything else. */
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

const oneOf = <T extends string>(list: readonly T[], value: unknown, fallback: T): T =>
	list.includes(value as T) ? (value as T) : fallback;

/**
 * One entry of `steps` as the tour uses it, or `null` for an entry which
 * says nothing: one which is no object, or has no text and no target.
 *
 * A field wins over a selector. A step without a target is shown in the
 * middle of the window; nothing can be clicked there, so "click to continue"
 * is dropped from it and the step keeps its Next.
 */
export function readStep(raw: unknown): Step | null {
	if (!isRecord(raw)) return null;

	const field = text(raw['field']);
	const selector = text(raw['element']);
	const target: Target = field ? { kind: 'field', key: field } : selector ? { kind: 'selector', selector } : null;

	const title = text(raw['title']);
	const description = text(raw['description']);

	if (!target && !title && !description) return null;

	return {
		target,
		title,
		description,
		side: oneOf(SIDES, raw['side'], 'auto'),
		align: oneOf(ALIGNMENTS, raw['align'], 'start'),
		forceClick: raw['forceClick'] === true && target !== null,
		preventBack: raw['preventBack'] === true,
	};
}

/** The steps of a tour, in their order. Anything which is not a list has none. */
export function readSteps(raw: unknown): Step[] {
	if (!Array.isArray(raw)) return [];
	return raw.map(readStep).filter((step) => step !== null);
}

/**
 * The options as the component uses them. Every key may be missing, `null`
 * or of the wrong type, and then reads as its default; nothing throws.
 *
 * An icon which was never set (`undefined`) is the default, and one which was
 * cleared in the icon picker, which stores `null`, is no icon.
 */
export function readOptions(raw: { steps?: unknown; buttonLabel?: unknown; buttonIcon?: unknown; autoStart?: unknown }): Options {
	return {
		steps: readSteps(raw.steps),
		buttonLabel: text(raw.buttonLabel) || DEFAULT_LABEL,
		buttonIcon: raw.buttonIcon === null ? null : text(raw.buttonIcon) || DEFAULT_ICON,
		autoStart: raw.autoStart === true,
	};
}

/** "2 / 5": where the tour is, counting every step it has, shown or skipped. */
export function progressText(index: number, total: number): string {
	return `${index + 1} / ${total}`;
}

/** What a screen reader hears when a step is shown. */
export function announcement(index: number, total: number, title: string): string {
	const place = `Step ${index + 1} of ${total}`;
	return title ? `${place}: ${title}` : place;
}

/**
 * The step which Back leads to from the step at `index`, or `null` when
 * there is none, and Back is not offered.
 *
 * It is the nearest earlier step which can be shown now, which `canShow`
 * says: a step for the middle of the window always can, one with a target
 * only while its target is in the page. There is none from the first step,
 * from a step which forbids going back, and past an earlier step which
 * forbids it: such a step is a point of no return for everything before it,
 * also while it cannot be shown itself.
 */
export function stepBefore(steps: readonly Step[], index: number, canShow: (step: Step, index: number) => boolean): number | null {
	if (steps[index] === undefined || steps[index].preventBack) return null;

	for (let before = index - 1; before >= 0; before--) {
		const step = steps[before]!;

		if (canShow(step, before)) return before;
		if (step.preventBack) return null;
	}

	return null;
}

/**
 * Which way an arrow key moves the tour: 1 is the next step, -1 the one
 * before, 0 not at all. The arrows follow the text direction, so in a
 * right-to-left page the left arrow is "next".
 */
export function arrowMove(key: string, direction: Direction): 1 | -1 | 0 {
	if (key !== 'ArrowLeft' && key !== 'ArrowRight') return 0;
	return (key === 'ArrowRight') === (direction === 'ltr') ? 1 : -1;
}

/** What is known about the element which has the focus, for `usesArrows`. */
export type Focused = { tag: string; type?: string | null; role?: string | null; editable?: boolean };

// Inputs which do nothing with the left and right arrows.
const PLAIN_INPUTS = ['button', 'submit', 'reset', 'checkbox', 'file', 'image', 'color', 'hidden'];

// Roles whose widgets move something with the arrows.
const ARROW_ROLES = [
	'textbox',
	'searchbox',
	'combobox',
	'listbox',
	'option',
	'slider',
	'spinbutton',
	'scrollbar',
	'menu',
	'menubar',
	'menuitem',
	'menuitemcheckbox',
	'menuitemradio',
	'tablist',
	'tab',
	'radiogroup',
	'radio',
	'tree',
	'treeitem',
	'grid',
	'gridcell',
];

/**
 * Whether the focused element takes text or uses the arrow keys itself: a
 * text input, a text area, a select, a slider, an editor. The tour leaves
 * the arrows to it, so the caret still moves in a field which is being
 * explained.
 */
export function usesArrows(focused: Focused): boolean {
	const tag = focused.tag.toLowerCase();

	if (focused.editable) return true;
	if (tag === 'textarea' || tag === 'select') return true;
	if (tag === 'input') return !PLAIN_INPUTS.includes((focused.type ?? 'text').toLowerCase());
	return ARROW_ROLES.includes((focused.role ?? '').toLowerCase());
}

/**
 * A short hash of the steps (FNV-1a, 32 bits, in base 36), so that a tour
 * which was changed counts as one nobody has seen. It covers everything a
 * step holds and the order of the steps.
 */
export function hashOf(steps: readonly Step[]): string {
	const source = JSON.stringify(
		steps.map((step) => [
			step.target?.kind ?? '',
			step.target?.kind === 'field' ? step.target.key : (step.target?.selector ?? ''),
			step.title,
			step.description,
			step.side,
			step.align,
			step.forceClick,
			step.preventBack,
		]),
	);

	let hash = 0x811c9dc5;

	for (let index = 0; index < source.length; index++) {
		hash ^= source.charCodeAt(index);
		hash = Math.imul(hash, 0x01000193);
	}

	return (hash >>> 0).toString(36);
}

const STORAGE = 'directus-extension-tour';

/**
 * What every key of one tour of one user starts with, whatever its steps
 * are. Each part is encoded, so no key of a collection or a field can run
 * into the next part.
 */
export function storagePrefix(user: string | null, collection: string, field: string): string {
	return `${[STORAGE, user ?? '', collection, field].map(encodeURIComponent).join(':')}:`;
}

/** The key under which the browser remembers that this user has seen this tour with these steps. */
export function storageKey(user: string | null, collection: string, field: string, hash: string): string {
	return storagePrefix(user, collection, field) + encodeURIComponent(hash);
}

/** As much of the browser's `Storage` as is used, so the tests can hand in one of their own. */
export type SeenStore = {
	readonly length: number;
	key(index: number): string | null;
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
	removeItem(key: string): void;
};

/** Whether the tour was seen. Storage which is missing or refuses is "not seen", never an error. */
export function wasSeen(store: SeenStore | null, key: string): boolean {
	try {
		return store !== null && store.getItem(key) !== null;
	} catch {
		return false;
	}
}

/**
 * Remembers that the tour was seen, and forgets the entries of the same tour
 * with other steps, so one tour of one user is one entry however often its
 * steps change. Storage which is missing, full or refuses remembers nothing.
 */
export function markSeen(store: SeenStore | null, key: string, prefix: string): void {
	if (store === null) return;

	try {
		const stale: string[] = [];

		for (let index = 0; index < store.length; index++) {
			const name = store.key(index);
			if (name !== null && name !== key && name.startsWith(prefix)) stale.push(name);
		}

		for (const name of stale) store.removeItem(name);
		store.setItem(key, '1');
	} catch {
		// Blocked or full: the tour will start by itself once more.
	}
}
