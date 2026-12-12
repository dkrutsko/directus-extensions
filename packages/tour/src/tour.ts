// The part of the tour which needs no Vue, DOM or Directus: what the options
// and the steps come to, what is remembered about a tour which was seen, the
// texts which are put together, and what a key means. The unit tests run it
// in Node. The geometry is in placement.ts.

export const DEFAULT_LABEL = 'Start tour';
export const DEFAULT_ICON = 'tour';

export const BUTTON_TYPES = ['normal', 'primary', 'info', 'success', 'warning', 'danger'] as const;
export const SIDES = ['auto', 'top', 'bottom', 'start', 'end'] as const;
export const ALIGNMENTS = ['start', 'center', 'end'] as const;

export type ButtonType = (typeof BUTTON_TYPES)[number];
export type Side = (typeof SIDES)[number];
export type Align = (typeof ALIGNMENTS)[number];
export type Direction = 'ltr' | 'rtl';

/** What a step points at: fields of the form by their keys, anything on the page by a CSS selector, or nothing. */
export type Target = { kind: 'fields'; keys: string[] } | { kind: 'selector'; selector: string } | null;

export type Step = {
	target: Target;
	title: string;
	description: string;
	side: Side;
	align: Align;
};

export type Options = {
	steps: Step[];
	buttonLabel: string;
	/** `null` is a button without an icon. */
	buttonIcon: string | null;
	buttonType: ButtonType;
	autoStart: boolean;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

/** Text of an option: a string without the space around it, and nothing for anything else. */
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

const oneOf = <T extends string>(list: readonly T[], value: unknown, fallback: T): T =>
	list.includes(value as T) ? (value as T) : fallback;

/**
 * The keys of the fields a step points at, each once and in the order they
 * were chosen. A single key is a list of one; anything else is none.
 */
function keys(raw: unknown): string[] {
	const list = Array.isArray(raw) ? raw : [raw];
	return [...new Set(list.map(text).filter((key) => key !== ''))];
}

/**
 * One entry of `steps` as the tour uses it, or `null` for an entry which
 * says nothing: one which is no object, or has no text and no target.
 *
 * Fields win over a selector. A step without a target is shown in the
 * middle of the window.
 */
export function readStep(raw: unknown): Step | null {
	if (!isRecord(raw)) return null;

	const fields = keys(raw['fields']);
	const selector = text(raw['element']);
	const target: Target = fields.length > 0 ? { kind: 'fields', keys: fields } : selector ? { kind: 'selector', selector } : null;

	const title = text(raw['title']);
	const description = text(raw['description']);

	if (!target && !title && !description) return null;

	return {
		target,
		title,
		description,
		side: oneOf(SIDES, raw['side'], 'auto'),
		align: oneOf(ALIGNMENTS, raw['align'], 'start'),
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
export function readOptions(raw: {
	steps?: unknown;
	buttonLabel?: unknown;
	buttonIcon?: unknown;
	buttonType?: unknown;
	autoStart?: unknown;
}): Options {
	return {
		steps: readSteps(raw.steps),
		buttonLabel: text(raw.buttonLabel) || DEFAULT_LABEL,
		buttonIcon: raw.buttonIcon === null ? null : text(raw.buttonIcon) || DEFAULT_ICON,
		buttonType: oneOf(BUTTON_TYPES, raw.buttonType, 'normal'),
		autoStart: raw.autoStart === true,
	};
}

/** As much of a field of a collection as its place in the form depends on. `group` is the key of the group it is in. */
export type Placed = { key: string; group: string | null; sort: number | null; id: number | null; system: boolean };

/** Which of two numbers comes first, where a missing one comes last. */
const rank = (one: number | null, other: number | null) => (one === null ? (other === null ? 0 : 1) : other === null ? -1 : one - other);

/**
 * The fields of a collection in the order their form shows them: from the
 * top, with the fields of a group right after the group. Among themselves
 * the fields of one group are ordered as the form orders them, by their
 * `sort` and then their `id`, the system's own first
 * (app/src/components/v-form/utils/get-form-fields.ts:16 and 47-64 in
 * Directus 11.17.4, and v-form.vue:211-216 for the groups); fields which
 * are equal in all of that keep the order they came in.
 *
 * A field whose group is not among the fields, or which is in a group that
 * is in itself, has no place in the form. It comes last, so that none is
 * lost.
 */
export function formOrder<T extends Placed>(fields: readonly T[]): T[] {
	const sorted = [...fields].sort((one, other) => Number(other.system) - Number(one.system) || rank(one.sort, other.sort) || rank(one.id, other.id));
	const placed = new Set<T>();

	const add = (group: string | null) => {
		for (const field of sorted) {
			if (placed.has(field) || field.group !== group) continue;

			placed.add(field);
			add(field.key);
		}
	};

	add(null);
	for (const field of sorted) placed.add(field);

	return [...placed];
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
 * What an administrator is told on a step which highlights fewer fields
 * than it could: `shown` of the `there` fields which are on the page. The
 * others are not next to them in the form.
 */
export function leftOutText(shown: number, there: number): string {
	return `Highlighted ${shown} of ${there} fields: the fields of a step have to be next to each other in the form.`;
}

/**
 * The step which Back leads to from the step at `index`, or `null` when
 * there is none, and Back is not offered.
 *
 * It is the nearest earlier step which can be shown now, which `canShow`
 * says: a step for the middle of the window always can, one with a target
 * only while its target is in the page.
 */
export function stepBefore(steps: readonly Step[], index: number, canShow: (step: Step, index: number) => boolean): number | null {
	if (steps[index] === undefined) return null;

	for (let before = index - 1; before >= 0; before--) {
		if (canShow(steps[before]!, before)) return before;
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

/**
 * A short hash of the steps (FNV-1a, 32 bits, in base 36), so that a tour
 * which was changed counts as one nobody has seen. It covers everything a
 * step holds and the order of the steps.
 */
export function hashOf(steps: readonly Step[]): string {
	const source = JSON.stringify(
		steps.map((step) => [
			step.target?.kind ?? '',
			step.target?.kind === 'fields' ? step.target.keys : (step.target?.selector ?? ''),
			step.title,
			step.description,
			step.side,
			step.align,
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
