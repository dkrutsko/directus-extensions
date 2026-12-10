// The list of the palette: its groups for what was typed, where each line sits, which lines are drawn, and where the
// highlight goes for a key. No Vue, DOM or Directus: the unit tests run it in Node.
import { blank, rank } from './rank';
import { GROUPS, type GroupId, type Row } from './rows';

/** A group of the list. `key` of a row names it inside the whole list, for the highlight and for the page. */
export interface Section<T extends { key: string } = { key: string }> {
	id: string;
	title: string;
	rows: T[];
	/** A subdued line under the rows, such as "The search failed". It cannot be chosen. */
	note?: string;
}

/** A command as the root list shows it. */
export interface Listed {
	key: string;
	row: Row;
}

/** How many recent commands the list shows, and the storage keeps. */
export const RECENT_COMMANDS = 5;

/**
 * The groups of the root list.
 *
 * - Nothing typed: Context, Recent, then of every other group the rows which go somewhere, in the fixed order.
 * - Something typed: every row which fits, the best first inside its group, and the groups by their best row. Recent
 *   is hidden, and Context is a group like any other.
 *
 * `recent` holds ids of rows, newest first. One whose row this user does not have on this page is left out, and so is
 * a row of Context, which belongs to a page.
 */
export function rootSections(rows: readonly Row[], recent: readonly string[], query: string, titles: Record<GroupId, string>): Section<Listed>[] {
	const sections = new Map<GroupId, Listed[]>();

	const put = (group: GroupId, entry: Listed) => {
		const entries = sections.get(group);
		if (entries) entries.push(entry);
		else sections.set(group, [entry]);
	};

	if (blank(query)) {
		for (const group of GROUPS) sections.set(group, []);

		for (const id of recent.slice(0, RECENT_COMMANDS)) {
			const row = rows.find((entry) => entry.id === id && entry.group !== 'context');
			if (row) put('recent', { key: `recent/${row.id}`, row });
		}

		for (const row of rows) {
			if (row.group === 'context' || row.listed) put(row.group, { key: row.id, row });
		}
	} else {
		// A map keeps the order in which its keys were first set: the groups come out by their best row.
		for (const { row } of rank(rows, query)) put(row.group, { key: row.id, row });
	}

	return [...sections].filter(([, entries]) => entries.length > 0).map(([id, entries]) => ({ id, title: titles[id], rows: entries }));
}

/** The heights of the lines of the list, in pixels. The styles of the component use the same numbers. */
export const ROW_HEIGHT = 36;
export const HEADING_HEIGHT = 32;
/** The space between two groups. */
export const GROUP_GAP = 8;

export interface Placed<T extends { key: string }> {
	section: Section<T>;
	/** Where the heading starts, from the top of the list. */
	top: number;
	rows: {
		entry: T;
		top: number;
		/** The place of the row among all rows of the list, from 1, as a screen reader counts them. */
		position: number;
	}[];
	/** Where the note starts, when the group has one. */
	note: number | null;
}

/** Where every heading, row and note of the list sits, and how high the list is in all. */
export function layout<T extends { key: string }>(sections: readonly Section<T>[]): { placed: Placed<T>[]; height: number; count: number } {
	let top = 0;
	let position = 0;

	const placed = sections.map((section, index) => {
		if (index > 0) top += GROUP_GAP;
		const start = top;
		top += HEADING_HEIGHT;

		const rows = section.rows.map((entry) => {
			const row = { entry, top, position: ++position };
			top += ROW_HEIGHT;
			return row;
		});

		const note = section.note === undefined ? null : top;
		if (note !== null) top += ROW_HEIGHT;

		return { section, top: start, rows, note };
	});

	return { placed, height: top, count: position };
}

/**
 * The part of the list which is drawn: the groups which reach into the window from `from` to `to` (pixels from the top
 * of the list), each with its heading and only the rows inside the window. A project with hundreds of collections
 * has hundreds of rows, of which a dozen are in view.
 */
export function drawn<T extends { key: string }>(placed: readonly Placed<T>[], from: number, to: number): Placed<T>[] {
	const within = (top: number, height: number) => top + height > from && top < to;
	const drawn: Placed<T>[] = [];

	for (const group of placed) {
		const last = group.rows[group.rows.length - 1];
		const end = group.note !== null ? group.note + ROW_HEIGHT : last ? last.top + ROW_HEIGHT : group.top + HEADING_HEIGHT;
		if (!within(group.top, end - group.top)) continue;
		drawn.push({ ...group, rows: group.rows.filter((row) => within(row.top, ROW_HEIGHT)) });
	}

	return drawn;
}

/** Where the row with this key starts and ends, so the list can scroll to it. The first row of a group brings its heading along. */
export function spanOf<T extends { key: string }>(placed: readonly Placed<T>[], key: string | null): { top: number; bottom: number } | null {
	for (const group of placed) {
		const index = group.rows.findIndex((row) => row.entry.key === key);
		if (index === -1) continue;
		const row = group.rows[index]!;
		return { top: index === 0 ? group.top : row.top, bottom: row.top + ROW_HEIGHT };
	}

	return null;
}

export type Move = 'down' | 'up' | 'nextGroup' | 'previousGroup';

/**
 * Where the highlight goes for a key. Up and down go over all rows of all groups and wrap around at the ends; the two
 * group moves go to the first row of the next or the previous group, wrapping too. Returns the key of a row, or `null`
 * for a list without rows.
 */
export function moved(sections: readonly Section[], current: string | null, move: Move): string | null {
	const groups = sections.filter((section) => section.rows.length > 0);
	const keys = groups.flatMap((section) => section.rows.map((row) => row.key));
	if (keys.length === 0) return null;

	const forward = move === 'down' || move === 'nextGroup';
	const at = current === null ? -1 : keys.indexOf(current);
	if (at === -1) return forward ? keys[0]! : move === 'up' ? keys[keys.length - 1]! : groups[groups.length - 1]!.rows[0]!.key;

	if (move === 'down') return keys[(at + 1) % keys.length]!;
	if (move === 'up') return keys[(at - 1 + keys.length) % keys.length]!;

	const group = groups.findIndex((section) => section.rows.some((row) => row.key === current));
	const next = (group + (forward ? 1 : -1) + groups.length) % groups.length;
	return groups[next]!.rows[0]!.key;
}

/**
 * The highlight after the list has changed under it, such as when found items arrive: it stays on its row while that
 * row is still listed, and goes to the first row otherwise. Enter therefore runs what was highlighted when it was
 * pressed.
 */
export function kept(sections: readonly Section[], current: string | null): string | null {
	let first: string | null = null;

	for (const section of sections) {
		for (const row of section.rows) {
			if (row.key === current) return current;
			first ??= row.key;
		}
	}

	return first;
}

/** The first row of the list: where the highlight starts, and goes with every change of what was typed. */
export function firstOf(sections: readonly Section[]): string | null {
	return kept(sections, null);
}

/** What a screen reader hears after typing stops. */
export function countText(count: number): string {
	if (count === 0) return 'No results';
	return count === 1 ? '1 result' : `${count} results`;
}
