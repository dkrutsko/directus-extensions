<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, shallowRef, useId, watch } from 'vue';
import { landing, scrollSpeed, shifts, slot, type Box } from './drag';
import { canAdd, mergeEdit, newRow, readExpand, readFields, readLimit, readSort, readStart, readText, summaryText, templateOf } from './fields';
import { useTexts } from './i18n';
import { useNestedReport } from './nested-validation';
import { foldErrors, OWN_INTERFACE, rowErrors, type NestedError, type Words } from './required';
import RepeaterRow from './row.vue';
import { afterOutside, appendRow, copyOf, heldOrder, insertRow, isRow, keyMaker, moveRow, readValue, removeRow, replaceRow, sameValue, startOpen, toStored, type Listed, type SetAside } from './rows';
import { sortRows, textOrder } from './sort';

/**
 * The Inline Repeater interface: the stock Repeater with its rows edited in
 * place. The field holds a list of rows, each a box which opens like an
 * accordion and shows the form of the sub-fields.
 *
 * The value and the options are the stock Repeater's
 * (app/src/interfaces/list/list.vue in Directus 11.17.4), so a field can move
 * between the two interfaces in either direction.
 *
 * The form passes every interface a good deal more than its value
 * (app/src/components/v-form/components/form-field-interface.vue:60-85). All
 * of it is declared below, used or not, and attributes do not fall through,
 * so nothing ends up on the root element.
 */
defineOptions({ inheritAttrs: false });

const props = defineProps<{
	value?: unknown;
	disabled?: boolean;
	nonEditable?: boolean;
	loading?: boolean;
	direction?: string;
	field?: string;

	// The options. They are stored in someone's schema and may have been
	// written by hand, so none of them is trusted to have its type.
	fields?: unknown;
	template?: unknown;
	addLabel?: unknown;
	sort?: unknown;
	limit?: unknown;
	placeholder?: unknown;
	confirmRemove?: unknown;
	expand?: unknown;
	start?: unknown;

	// The item the form is of: what is open belongs to it.
	primaryKey?: unknown;

	// Passed by the form and not needed here.
	autofocus?: boolean;
	batchMode?: boolean;
	batchActive?: boolean;
	comparisonMode?: boolean;
	comparisonActive?: boolean;
	comparisonSide?: unknown;
	width?: unknown;
	type?: unknown;
	collection?: unknown;
	fieldData?: unknown;
	length?: unknown;
	rawEditorEnabled?: boolean;
	version?: unknown;
}>();

const emit = defineEmits<{ input: [value: unknown[] | null] }>();

const text = useTexts();
const uid = useId();
const mint = keyMaker(uid);

// Called while the page is drawn, so a row is named in the language of the user.
const words: Words = { row: (number) => text('row', { number: String(number) }) };

//----------------------------------------------------------------------------//
// Options                                                                    //
//----------------------------------------------------------------------------//

const subFields = computed(() => readFields(props.fields));
const template = computed(() => templateOf(props.template, subFields.value));
const sortKey = computed(() => readSort(props.sort));
const limit = computed(() => readLimit(props.limit));
const confirms = computed(() => props.confirmRemove !== false);
const expand = computed(() => readExpand(props.expand));
const start = computed(() => readStart(props.start, expand.value));

/** One row is open at a time: opening a row closes the one which was open. */
const single = computed(() => expand.value === 'one');

const addText = computed(() => readText(props.addLabel) ?? text('add'));
const emptyText = computed(() => readText(props.placeholder) ?? text('empty'));

/**
 * `disabled` alone is a read-only field, a form which is loading, a batch
 * edit which is not activated, or a user who may read the collection but not
 * update it: dimmed, as every input of such a page is. With `nonEditable` it
 * is a comparison, of two revisions or of a content version with the main
 * item: the same, but drawn at full strength, as the stock Repeater draws it
 * (list.vue:241-245). Either way nothing can be changed, and nothing is ever
 * reported: the form does not always drop what a disabled field reports.
 */
const editable = computed(() => !props.disabled && !props.nonEditable);
const dimmed = computed(() => props.disabled === true && !props.nonEditable);

/** Rows are ordered by hand unless a sub-field orders them. */
const movable = computed(() => editable.value && sortKey.value === null);

// The app keeps the user's language on the root element. Text is ordered the
// way that language orders it.
const order = computed(() => textOrder(typeof document === 'undefined' ? null : document.documentElement.lang));

//----------------------------------------------------------------------------//
// The rows                                                                   //
//----------------------------------------------------------------------------//

const reading = computed(() => readValue(props.value));

/**
 * The key of each stored row, by position (see `Listed` in rows.ts), and the
 * keys in the order the rows are shown in when that is not the stored order:
 * with a sort option an open row stays where it is on screen.
 */
const keys = shallowRef<string[]>([]);
const shown = shallowRef<string[] | null>(null);

/** The keys of the rows which are open. It belongs to the rows, not to their positions. */
const open = reactive(new Set<string>());

/**
 * What was written last, until the form hands it back as the value: the list,
 * the keys which go with it and the order to show it in. A second change in
 * the same instant starts from here, not from a value which is already old.
 */
let written: (Listed & { value: unknown[] | null; shown: string[] | null }) | null = null;

/** The value the keys were worked out for. */
let seen: unknown;

/** Errors which fields inside the rows reported for themselves, by row and by sub-field. */
const reported = reactive(new Map<string, Map<string, NestedError[]>>());

const root = ref<HTMLElement | null>(null);
const list = ref<HTMLElement | null>(null);

/**
 * How often the form of a row was drawn anew, by key.
 *
 * When rows change places, the page moves their elements, and a frame which
 * is moved is loaded again by the browser, empty: the editor of a WYSIWYG
 * sub-field would show nothing, though the row still holds its text. So after
 * a change of order, the form of every open row which has a frame in it is
 * drawn anew from the row. Rows without one keep their form as it is.
 */
const redrawn = reactive(new Map<string, number>());

/**
 * A row which is being dragged by its handle: where it came from, where it
 * would land, and where every row was when the drag started (see drag.ts).
 */
const drag = ref<{ key: string; from: number; to: number; boxes: Box[]; gap: number } | null>(null);

/**
 * The rows of the list which the field held before the one it holds now, and
 * the item they belonged to (see `afterOutside` in rows.ts).
 *
 * When an item is saved, the page loads it again, and for a moment hands the
 * field its default value, and "+" for the primary key, before it hands back
 * what was saved. Taken at its word, that would close every open row with
 * each save. So what is replaced from outside is set aside, and taken back
 * when the very same list returns to the same item. It is kept for one value
 * only: the next value from outside either is that list or replaces what is
 * set aside.
 */
let aside: SetAside | null = null;

/** The item the list which is shown belongs to: the primary key it arrived with. */
let shownOf: unknown;

// The value and the primary key are looked at together, once both are in: the
// page changes them in one go, and a list has to be judged with the key it
// came with. A watcher which runs before the component is drawn does that; one
// which runs at once would see the new value with the old key.
watch(
	[() => props.value, () => props.primaryKey],
	([value, item]) => {
		const items = readValue(value).items;

		if (written && sameValue(value ?? null, written.value)) {
			// Our own change came back: the keys are the ones it was made with.
			keys.value = written.keys;
			shown.value = written.shown;
			aside = null;
		} else if (item !== shownOf || keys.value.length !== items.length || !sameValue(value ?? null, seen ?? null)) {
			// The value was replaced from outside: the item loaded, a revision was
			// restored, another user's change arrived, the page is loading, or
			// the form now shows another item, be it with the very same rows.
			const before = { keys: keys.value, shown: shown.value, open: [...open], item: shownOf, value: seen };
			// A list of its own starts as the `start` option says. One which is back is as the user left it.
			const after = afterOutside(before, aside, item, value, items.length, mint, (fresh) => startOpen(fresh, items, start.value));

			aside = before.keys.length > 0 ? before : null;
			keys.value = after.keys;
			shown.value = after.shown;
			open.clear();
			for (const key of after.open) open.add(key);

			reported.clear();
			if (drag.value) endDrag(false);
		}

		written = null;
		seen = value;
		shownOf = item;

		const present = new Set(keys.value);
		for (const key of open) if (!present.has(key)) open.delete(key);
		for (const key of reported.keys()) if (!present.has(key)) reported.delete(key);
		for (const key of redrawn.keys()) if (!present.has(key)) redrawn.delete(key);
	},
	{ immediate: true },
);

type Shown = { key: string; index: number; item: unknown };

/** The rows in the order they are shown, each with its place in the stored list. */
const rows = computed<Shown[]>(() => {
	const items = reading.value.items;
	const at = new Map(keys.value.map((key, index) => [key, index]));
	const held = shown.value;
	const sequence = held && held.length === items.length && held.every((key) => at.has(key)) ? held : keys.value;

	return sequence.flatMap((key) => {
		const index = at.get(key);
		return index === undefined || index >= items.length ? [] : [{ key, index, item: items[index] }];
	});
});

// See `redrawn`.
watch(
	() => rows.value.map((row) => row.key),
	(now, before) => {
		const stayed = new Set(now.filter((key) => before.includes(key)));
		const was = before.filter((key) => stayed.has(key));
		if (now.filter((key) => stayed.has(key)).every((key, index) => key === was[index])) return;

		for (const key of open) {
			if (root.value?.ownerDocument.getElementById(`${key}-panel`)?.querySelector('iframe')) redrawn.set(key, (redrawn.get(key) ?? 0) + 1);
		}
	},
	{ flush: 'post' },
);

const openable = computed(() => rows.value.filter(({ item }) => isRow(item)).map(({ key }) => key));
const anyOpen = computed(() => openable.value.some((key) => open.has(key)));
const allOpen = computed(() => openable.value.every((key) => open.has(key)));

const hasFields = computed(() => subFields.value.length > 0);
const atLimit = computed(() => !canAdd(reading.value.items.length, limit.value));
const showAdd = computed(() => editable.value && hasFields.value && (reading.value.state === 'incompatible' || !atLimit.value));

/** Expand All and Collapse All: with at least two rows, where the `expand` option has them. */
const showAll = computed(() => expand.value === 'all' && rows.value.length > 1);

/**
 * How many rows there are of how many there may be, under a field which has a
 * limit and can be changed. At the limit it is drawn as a warning: no more
 * can be added.
 */
const showCount = computed(() => editable.value && hasFields.value && limit.value !== null && reading.value.state !== 'incompatible');
const countText = computed(() => text('count', { count: String(reading.value.items.length), limit: String(limit.value ?? 0) }));

/** The list as it is now: what was just written, or what the form holds. */
function current(): Listed & { shown: string[] | null } {
	return written ?? { items: reading.value.items, keys: keys.value, shown: shown.value };
}

/** An order to show the rows in, or `null` when it is the stored order. */
function unlessStored(sequence: string[] | null, stored: string[]): string[] | null {
	return sequence && sequence.some((key, index) => key !== stored[index]) ? sequence : null;
}

/**
 * Writes a list: sorted when a sub-field orders the rows, as `null` when it is
 * empty, and with the rows which are open held where they are on screen.
 */
function write(next: Listed) {
	if (!editable.value) return;

	const before = current();
	const sorted = sortKey.value === null ? next : sortRows(next, sortKey.value, order.value);
	const held = sortKey.value === null ? null : heldOrder(before.shown ?? before.keys, sorted.keys, open);
	const value = toStored(sorted.items);

	const mine = { ...sorted, value, shown: unlessStored(held, sorted.keys) };
	written = mine;
	emit('input', value);

	// A form which did not take the change never hands it back.
	nextTick(() => {
		if (written === mine) written = null;
	});
}

/** Lets the rows which are not open go to their sorted places, or all rows when `all`. */
function settle(all = false) {
	if (shown.value === null) return;
	shown.value = all ? null : unlessStored(heldOrder(shown.value, keys.value, open), keys.value);
}

//----------------------------------------------------------------------------//
// Focus                                                                      //
//----------------------------------------------------------------------------//

/**
 * Runs once the page is drawn again and the app's dialog has let go of the
 * focus. The dialog holds the focus in a trap, which it opens one tick after
 * it closes (app/src/components/v-dialog.vue:89-105 in Directus 11.17.4), and
 * the trap then hands the focus back to where it was, in a timer of its own.
 * A timer started from a timer comes after that one, so the focus stays where
 * `action` puts it.
 */
function later(action: () => void) {
	nextTick(() => setTimeout(() => setTimeout(action, 0), 0));
}

const element = (id: string) => (root.value ? root.value.ownerDocument.getElementById(id) : null);

function focusToggle(key: string) {
	element(`${key}-toggle`)?.focus();
}

function focusAdd() {
	root.value?.querySelector<HTMLElement>(':scope > .ir-bar .ir-add button')?.focus();
}

const CONTROL = 'input:not([type="hidden"]), textarea, select, button, [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

/** Puts the focus into the first control of a row's form, in this field. The form is drawn a moment after the row opens. */
function focusForm(key: string, tries = 20) {
	const panel = element(`${key}-panel`);
	// The control is looked for in the interfaces of the form, not in the labels
	// of its fields, which are buttons too; and only in this panel, which is
	// itself inside the interface of the item's field.
	const controls = panel ? [...panel.querySelectorAll<HTMLElement>(`:scope .field > .interface :is(${CONTROL})`)] : [];
	const first = controls.find((control) => !control.matches(':disabled') && control.getClientRects().length > 0);

	// A row which is pinned is kept where it is: the pin shows the control once the rows have stopped moving.
	if (first) first.focus({ preventScroll: pinned?.key === key });
	else if (tries > 0) requestAnimationFrame(() => focusForm(key, tries - 1));
	else focusToggle(key);
}

// With a sort option, a row which is open is let go to its sorted place when
// the focus leaves the field. A menu or a dialog of the app is drawn elsewhere
// in the page, and the focus going there has not left: it belongs to whatever
// opened it.
function onFocusOut(event: FocusEvent) {
	const next = event.relatedTarget;
	if (!(next instanceof Element) || root.value?.contains(next)) return;
	if (next.closest('#menu-outlet, #dialog-outlet')) return;
	settle(true);
}

const announcement = ref('');

//----------------------------------------------------------------------------//
// Actions                                                                    //
//----------------------------------------------------------------------------//

/**
 * The row whose header is kept where it is in the window, and the way to let
 * go of it.
 *
 * Where one row is open at a time, opening a row closes another. One which
 * closes above takes its height away, and the row which was just opened would
 * slide up from under the pointer, or out of the window. So while the panels
 * move, the nearest scrolling area is scrolled by as much as the header of
 * the opened row has moved, on every frame. At the top of that area there is
 * nothing left to scroll by, and the row moves after all. A turn of the wheel
 * or a finger on the page ends it: the user is scrolling then.
 */
let pinned: { key: string; release: () => void } | null = null;

// A pin lasts while a panel of this field opens or closes: at least until the
// page has drawn the start of that, and never longer than a second.
const PIN_LEAST = 100;
const PIN_MOST = 1000;

function pin(key: string) {
	pinned?.release();

	const view = root.value?.ownerDocument.defaultView;
	if (!view) return;

	const started = view.performance.now();
	const header = () => element(`${key}-toggle`);

	// Where the header is now. A row which is new has none yet: it is pinned where it first appears.
	let top = header()?.getBoundingClientRect().top ?? null;
	let scroller: Element | null | undefined;
	let frame = 0;
	let over = false;

	const release = () => {
		if (over) return;
		over = true;
		view.cancelAnimationFrame(frame);
		view.removeEventListener('wheel', release);
		view.removeEventListener('touchmove', release);
		if (pinned?.key === key) pinned = null;
	};

	const step = () => {
		if (over) return;

		const now = header()?.getBoundingClientRect().top;

		if (now !== undefined && top === null) {
			top = now;
		} else if (now !== undefined && top !== null && Math.abs(now - top) >= 0.5) {
			if (scroller === undefined) scroller = list.value ? scrollerOf(list.value) : null;
			scroller?.scrollBy({ top: now - top, behavior: 'instant' });
		}

		const age = view.performance.now() - started;
		const moving = root.value?.querySelector('.ir-expand-enter-active, .ir-expand-leave-active');

		if (age < PIN_MOST && (moving || age < PIN_LEAST)) {
			frame = view.requestAnimationFrame(step);
			return;
		}

		release();

		// The focus was put into the form of a new row without scrolling to it (see `focusForm`).
		const active = root.value?.ownerDocument.activeElement;
		if (active instanceof HTMLElement && element(`${key}-panel`)?.contains(active)) active.scrollIntoView({ block: 'nearest' });
	};

	pinned = { key, release };
	view.addEventListener('wheel', release, { passive: true });
	view.addEventListener('touchmove', release, { passive: true });

	// Once as soon as the page is drawn again, before it is painted: rows which change places do so at once.
	nextTick(step);
}

/**
 * Before the row `key` opens: where one row is open at a time, closes the row
 * which is open and keeps the header of `key` where it is meanwhile. Returns
 * whether a row was closed.
 */
function closeOthers(key: string): boolean {
	if (!single.value || open.size === 0) return false;

	pin(key);
	open.clear();
	return true;
}

// The option can change under a field which is drawn, in the settings: of
// several open rows the first stays open.
watch(single, (now) => {
	if (!now || open.size < 2) return;

	const first = rows.value.find((row) => open.has(row.key));
	open.clear();
	if (first) open.add(first.key);
	settle();
});

function toggle(key: string) {
	if (open.has(key)) {
		open.delete(key);
		settle();
	} else {
		const closed = closeOthers(key);
		open.add(key);
		if (closed) settle();
	}
}

function expandAll() {
	for (const key of openable.value) open.add(key);
}

function collapseAll() {
	open.clear();
	settle();
}

/** What the dialog asks about: removing a row, or replacing a value which is not a list. */
const asking = ref<{ about: 'remove'; key: string; label: string } | { about: 'replace' } | null>(null);

function add() {
	if (!showAdd.value) return;

	if (reading.value.state === 'incompatible' && !written) {
		asking.value = { about: 'replace' };
		return;
	}

	const key = mint();
	closeOthers(key);
	open.add(key);
	write(appendRow(current(), newRow(subFields.value), key));
	later(() => focusForm(key));
}

function replace() {
	const key = mint();
	closeOthers(key);
	open.add(key);
	write({ items: [newRow(subFields.value)], keys: [key] });
	later(() => focusForm(key));
}

/** `row` is the row as its form was drawn from it, `emitted` what the form reported (see `mergeEdit`). */
function update(row: Shown, emitted: unknown) {
	const now = current();
	const before = now.items[now.keys.indexOf(row.key)];
	if (!isRow(before) || !isRow(row.item)) return;

	const after = mergeEdit(before, row.item, emitted, subFields.value);
	if (after !== before) write(replaceRow(now, row.key, after));
}

function askRemove(row: Shown, position: number) {
	if (!editable.value) return;

	if (confirms.value) {
		const label = summaryText(template.value, row.item, subFields.value) || words.row(position);
		asking.value = { about: 'remove', key: row.key, label };
	} else {
		remove(row.key);
	}
}

function remove(key: string) {
	const sequence = rows.value.map((row) => row.key);
	const at = sequence.indexOf(key);
	if (at === -1) return;

	// The focus goes to the row which takes the place, else to the one before, else to the add button.
	const others = sequence.filter((other) => other !== key && openable.value.includes(other));
	const target = others.find((other) => sequence.indexOf(other) > at) ?? others[others.length - 1];

	open.delete(key);
	write(removeRow(current(), key));
	later(() => (target ? focusToggle(target) : focusAdd()));
}

function duplicate(row: Shown) {
	if (!editable.value || atLimit.value || !isRow(row.item)) return;

	const now = current();
	const index = now.keys.indexOf(row.key);
	if (index === -1) return;

	const key = mint();
	closeOthers(key);
	open.add(key);
	write(insertRow(now, index + 1, copyOf(now.items[index]), key));
	later(() => focusForm(key));
}

function move(row: Shown, by: -1 | 1, from: 'toggle' | 'menu') {
	if (!movable.value) return;

	const now = current();
	const index = now.keys.indexOf(row.key);
	const target = index + by;
	if (index === -1 || target < 0 || target >= now.keys.length) return;

	write(moveRow(now, index, target));
	announcement.value = text('moved', { row: words.row(target + 1), count: String(now.keys.length) });

	// Moving the elements of a row in the page can cost them the focus. By the
	// keyboard it is put back as soon as the page is drawn, before the next key
	// can arrive: Alt+Down, Alt+Down has to move the row twice.
	if (from === 'toggle') nextTick(() => focusToggle(row.key));
	else later(() => root.value?.querySelector<HTMLElement>(`[data-row="${row.key}"] > .ir-header .ir-more`)?.focus());
}

function go(row: Shown, to: 'previous' | 'next' | 'first' | 'last') {
	const sequence = openable.value;
	const at = sequence.indexOf(row.key);
	const target = { previous: sequence[at - 1], next: sequence[at + 1], first: sequence[0], last: sequence[sequence.length - 1] }[to];
	if (target) focusToggle(target);
}

function confirm() {
	const question = asking.value;
	asking.value = null;

	if (question?.about === 'remove') remove(question.key);
	if (question?.about === 'replace') replace();
}

//----------------------------------------------------------------------------//
// Dragging                                                                   //
//----------------------------------------------------------------------------//

// Pointer events cover the mouse, a pen and a finger alike. The handle
// captures the pointer, so the drag goes on outside the list and the window.
// The value is written once, when the row is dropped.

// What the drag needs and the page does not draw.
let grip: {
	handle: HTMLElement;
	row: HTMLElement;
	pointer: number;
	y: number;
	offset: number;
	scroller: Element | null;
	frame: number;
} | null = null;

const pushed = computed(() => (drag.value ? shifts(drag.value.boxes, drag.value.from, drag.value.to, drag.value.gap) : []));
const gapBox = computed(() => (drag.value ? slot(drag.value.boxes, drag.value.from, drag.value.to) : null));

/** The nearest element around the list which scrolls: the page's content, or that of a drawer. */
function scrollerOf(start: Element): Element | null {
	for (let parent = start.parentElement; parent; parent = parent.parentElement) {
		const overflow = getComputedStyle(parent).overflowY;
		if ((overflow === 'auto' || overflow === 'scroll') && parent.scrollHeight > parent.clientHeight) return parent;
	}

	return start.ownerDocument.scrollingElement;
}

function grab(row: Shown, event: PointerEvent) {
	if (!movable.value || drag.value || !list.value) return;
	if (event.pointerType === 'mouse' && event.button !== 0) return;

	const handle = event.currentTarget as HTMLElement;
	const dragged = handle.closest<HTMLElement>('.ir-row');
	if (!dragged) return;

	// No text is selected and the focus stays where it is.
	event.preventDefault();

	const origin = list.value.getBoundingClientRect().top;
	const elements = [...list.value.querySelectorAll<HTMLElement>(':scope > .ir-row')];

	const boxes = elements.map((element) => {
		const box = element.getBoundingClientRect();
		return { start: box.top - origin, size: box.height };
	});

	const from = elements.indexOf(dragged);
	if (from === -1) return;

	const gap = boxes[1] ? boxes[1].start - (boxes[0]!.start + boxes[0]!.size) : 0;

	grip = {
		handle,
		row: dragged,
		pointer: event.pointerId,
		y: event.clientY,
		offset: event.clientY - origin - boxes[from]!.start,
		scroller: scrollerOf(list.value),
		frame: 0,
	};

	drag.value = { key: row.key, from, to: from, boxes, gap };

	handle.setPointerCapture(event.pointerId);
	handle.addEventListener('pointermove', onDragMove);
	handle.addEventListener('pointerup', onDragUp);
	handle.addEventListener('pointercancel', onDragCancel);
	handle.addEventListener('lostpointercapture', onDragCancel);
	window.addEventListener('keydown', onDragKey, true);

	grip.frame = requestAnimationFrame(dragFrame);
}

/** Puts the dragged row under the pointer, and works out where it would land. */
function follow() {
	if (!grip || !drag.value || !list.value) return;

	const { boxes, from } = drag.value;
	const box = boxes[from]!;
	const end = boxes[boxes.length - 1]!;
	const pointer = grip.y - list.value.getBoundingClientRect().top;

	// The row stays within the list.
	const start = Math.max(0, Math.min(pointer - grip.offset, end.start + end.size - box.size));
	grip.row.style.transform = `translateY(${start - box.start}px)`;

	const to = landing(Math.max(0, Math.min(pointer, end.start + end.size)), boxes, from);
	if (to !== drag.value.to) drag.value = { ...drag.value, to };
}

/** Scrolls while the pointer is near an edge of the scrolling area, on every frame of the drag. */
function dragFrame() {
	if (!grip) return;

	if (grip.scroller) {
		const box = grip.scroller.getBoundingClientRect();
		const speed = scrollSpeed(grip.y, Math.max(0, box.top), Math.min(window.innerHeight, box.bottom));

		if (speed !== 0) {
			grip.scroller.scrollBy(0, speed);
			follow();
		}
	}

	grip.frame = requestAnimationFrame(dragFrame);
}

function onDragMove(event: PointerEvent) {
	if (!grip || event.pointerId !== grip.pointer) return;
	grip.y = event.clientY;
	follow();
}

function onDragUp(event: PointerEvent) {
	if (grip && event.pointerId === grip.pointer) endDrag(true);
}

function onDragCancel() {
	endDrag(false);
}

// Escape puts the row back. The key is taken before the app sees it, or it
// would also close the drawer the field may be in.
function onDragKey(event: KeyboardEvent) {
	if (event.key !== 'Escape') return;
	event.preventDefault();
	event.stopPropagation();
	endDrag(false);
}

function endDrag(drop: boolean) {
	const state = drag.value;
	const held = grip;
	if (!state || !held) return;

	drag.value = null;
	grip = null;

	cancelAnimationFrame(held.frame);
	held.handle.removeEventListener('pointermove', onDragMove);
	held.handle.removeEventListener('pointerup', onDragUp);
	held.handle.removeEventListener('pointercancel', onDragCancel);
	held.handle.removeEventListener('lostpointercapture', onDragCancel);
	window.removeEventListener('keydown', onDragKey, true);
	if (held.handle.hasPointerCapture(held.pointer)) held.handle.releasePointerCapture(held.pointer);
	held.row.style.transform = '';

	if (drop && state.to !== state.from) write(moveRow(current(), state.from, state.to));
}

//----------------------------------------------------------------------------//
// Required sub-fields                                                        //
//----------------------------------------------------------------------------//

const report = useNestedReport();

const requiredText = computed(() => text('required'));

function onNested(row: Shown, fieldKey: string, list: NestedError[]) {
	// A repeater inside a row is checked from here, closed rows included (see `missingIn`).
	if (subFields.value.find((field) => field.field === fieldKey)?.meta['interface'] === OWN_INTERFACE) return;

	const ofRow = reported.get(row.key) ?? new Map<string, NestedError[]>();
	ofRow.set(fieldKey, list);
	reported.set(row.key, ofRow);
}

/**
 * Everything which stops the item from being saved: a required value missing
 * in any row, and what fields inside the rows reported. Only the copy of the
 * field which can be edited has any: a read-only field and the panes of a
 * comparison cannot be put right there.
 */
const errors = computed<NestedError[]>(() => {
	const fieldKey = props.field;
	if (!editable.value || !fieldKey || reading.value.state !== 'rows') return [];

	// The notice names a row by its place on screen, as its buttons do. With a
	// sort option that is not always its place in the stored list.
	const places: number[] = [];
	rows.value.forEach(({ index }, at) => (places[index] = at + 1));

	const own = rowErrors(fieldKey, reading.value.items, subFields.value, words, requiredText.value, places);

	const inner = rows.value.flatMap(({ key, index }, at) =>
		[...(reported.get(key)?.values() ?? [])].flatMap((list) => foldErrors(fieldKey, index, subFields.value, list, words, at + 1)),
	);

	return [...own, ...inner];
});

// The key this copy of the field has errors reported under. A copy without
// errors never reports, not even an empty list: the panes of a comparison
// report under the same key as the field in the page, and would wipe what
// that one reported.
let reporting: string | null = null;

watch(
	[errors, () => props.field],
	([list, fieldKey]) => {
		if (reporting !== null && (reporting !== fieldKey || list.length === 0)) {
			report(reporting, []);
			reporting = null;
		}

		if (fieldKey && list.length > 0) {
			report(fieldKey, list);
			reporting = fieldKey;
		}
	},
	{ immediate: true },
);

onBeforeUnmount(() => {
	pinned?.release();
	if (drag.value) endDrag(false);
	if (reporting !== null) report(reporting, []);
});
</script>

<template>
	<div ref="root" class="inline-repeater" :class="{ 'ir-dimmed': dimmed, 'ir-dragging': drag !== null }" @focusout="onFocusOut">
		<v-notice v-if="!hasFields" type="warning">{{ text('no_fields') }}</v-notice>

		<template v-else>
			<v-notice v-if="reading.state === 'empty'">{{ emptyText }}</v-notice>

			<v-notice v-else-if="reading.state === 'incompatible'" type="warning">{{ text('incompatible') }}</v-notice>

			<div v-else ref="list" class="ir-list">
				<RepeaterRow
					v-for="(row, at) in rows"
					:key="row.key"
					:row-key="row.key"
					:item="row.item"
					:position="at + 1"
					:fields="subFields"
					:template="template"
					:open="open.has(row.key)"
					:redraws="redrawn.get(row.key) ?? 0"
					:editable="editable"
					:movable="movable"
					:first="at === 0"
					:last="at === rows.length - 1"
					:can-duplicate="!atLimit"
					:confirm-remove="confirms"
					:disabled="disabled === true"
					:non-editable="nonEditable === true"
					:direction="direction"
					:words="words"
					:text="text"
					:dragged="drag?.key === row.key"
					:sliding="drag !== null && drag.key !== row.key"
					:shift="drag && drag.key !== row.key ? (pushed[at] ?? 0) : 0"
					@toggle="toggle(row.key)"
					@update="update(row, $event)"
					@remove="askRemove(row, at + 1)"
					@duplicate="duplicate(row)"
					@move="(by, from) => move(row, by, from)"
					@go="go(row, $event)"
					@grab="grab(row, $event)"
					@nested="(fieldKey, list) => onNested(row, fieldKey, list)"
				/>

				<div v-if="gapBox" class="ir-gap" :style="{ top: `${gapBox.start}px`, height: `${gapBox.size}px` }" />
			</div>

			<div v-if="showAdd || showAll || showCount" class="ir-bar">
				<v-button v-if="showAdd" class="ir-add" @click="add">{{ addText }}</v-button>

				<span v-if="showCount" class="ir-count" :class="{ 'ir-full': atLimit }">{{ countText }}</span>

				<div v-if="showAll" class="ir-all">
					<v-button secondary icon :disabled="!anyOpen" :tooltip="text('collapse_all')" @click="collapseAll">
						<v-icon name="unfold_less" />
						<span class="ir-hidden">{{ text('collapse_all') }}</span>
					</v-button>

					<v-button secondary icon :disabled="allOpen" :tooltip="text('expand_all')" @click="expandAll">
						<v-icon name="unfold_more" />
						<span class="ir-hidden">{{ text('expand_all') }}</span>
					</v-button>
				</div>
			</div>
		</template>

		<span class="ir-hidden" role="status" aria-live="polite">{{ announcement }}</span>

		<v-dialog :model-value="asking !== null" @update:model-value="asking = null" @esc="asking = null" @apply="confirm">
			<v-card v-if="asking">
				<v-card-title v-if="asking.about === 'remove'">{{ text('remove_question', { row: asking.label }) }}</v-card-title>

				<template v-else>
					<v-card-title>{{ text('replace_question') }}</v-card-title>
					<v-card-text>{{ text('replace_copy') }}</v-card-text>
				</template>

				<v-card-actions>
					<v-button secondary @click="asking = null">{{ text('cancel') }}</v-button>
					<v-button kind="danger" @click="confirm">{{ text(asking.about === 'remove' ? 'remove' : 'replace') }}</v-button>
				</v-card-actions>
			</v-card>
		</v-dialog>
	</div>
</template>

<!--
	Why the styles below are as they are. The notes stand here and not in the style block, because the build ships
	that block as it is written, comments and all.

	.ir-dimmed
		Read-only: the look of a disabled stock input (app/src/components/v-input.vue:487-493 in Directus
		11.17.4), as the stock Repeater gives its rows (list.vue:339-341). A comparison of versions is not dimmed.

	.ir-dragging
		While a row is dragged nothing is selected, and the pointer keeps its look outside the handle.

	.ir-gap
		Where the dragged row will land.

	.ir-all
		Expand all and Collapse all stay at the end of the line, with or without an add button.

	.ir-count
		The number of rows beside the limit, in the colour of a note. At the limit it is the colour of an error,
		as the count of characters left under a stock input is when there are none
		(app/src/interfaces/input/input.vue:98-102, 148-150).

	.ir-hidden
		Text for assistive technology only.
-->
<style scoped>
.ir-list {
	position: relative;
	display: flex;
	flex-direction: column;
	gap: 0.5rem;
}

.ir-dimmed :deep(.ir-row) {
	color: var(--theme--foreground-subdued);
	background-color: var(--theme--form--field--input--background-subdued);
}

.ir-dragging {
	cursor: grabbing;
	user-select: none;
}

.ir-gap {
	position: absolute;
	inset-inline: 0;
	z-index: 1;
	background-color: var(--theme--background-subdued);
	border: var(--theme--border-width) dashed var(--theme--primary);
	border-radius: var(--theme--border-radius);
	pointer-events: none;
}

.ir-bar {
	display: flex;
	flex-wrap: wrap;
	gap: 0.5rem;
	align-items: center;
	margin-block-start: 0.5rem;
}

.ir-all {
	display: flex;
	gap: 0.5rem;
	margin-inline-start: auto;
}

.ir-count {
	color: var(--theme--foreground-subdued);
	font-variant-numeric: tabular-nums;
}

.ir-full {
	color: var(--theme--danger);
}

.ir-hidden {
	position: absolute;
	inline-size: 1px;
	block-size: 1px;
	overflow: hidden;
	white-space: nowrap;
	clip-path: inset(50%);
}
</style>
