<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, useId, watch } from 'vue';
import { inPage, leftFor, panelId, toggleId } from './dom';
import { canAdd, holdsNumbers, mergeEdit, newRow, readOptions, viewOf, type RowView } from './fields';
import { useLanguage, useTexts } from './i18n';
import { useNestedReport } from './nested-validation';
import { errorsOf, foldErrors, isNested, missingIn, missingText, wordsOf, type NestedError } from './required';
import RepeaterRow from './row.vue';
import {
	appendRow,
	arrive,
	copyOf,
	heldOrder,
	insertRow,
	isRow,
	keyMaker,
	moveRow,
	NOTHING_KEPT,
	readValue,
	removeRow,
	replaceRow,
	sameValue,
	startOpen,
	toStored,
	type Listed,
	type Written,
} from './rows';
import { sortRows, textOrder } from './sort';
import { useDrag } from './use-drag';
import { usePin } from './use-pin';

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
 *
 * What a value which arrives means is decided in rows.ts (`arrive`), dragging
 * a row is use-drag.ts, and keeping a row in place while another closes is
 * use-pin.ts. The package's AGENTS.md, "How it works", has the rest.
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
	toggleAll?: unknown;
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
const language = useLanguage();
const uid = useId();
const mint = keyMaker(uid);

// Called while the page is drawn, so a row is named in the language of the user.
const words = wordsOf(text);

/**
 * The definitions of the sub-fields, as they were handed over first.
 *
 * The form hands every interface a copy of its options whenever any value of
 * the item changes: it works its fields out anew from the values, and copies
 * them all on the way (app/src/components/v-form/v-form.vue:193-200 and
 * app/src/utils/push-group-options-down.ts:4-7 in Directus 11.17.4). A copy
 * which holds the same data is not taken, as with the rows (see `Kept` in
 * rows.ts): the sub-fields, and with them the view of every row and its form,
 * then stay what they were, and a keystroke in another field of the item
 * draws no row again.
 */
const definitions = computed<unknown>((held) => (sameValue(props.fields, held) ? held : props.fields));

const options = computed(() =>
	readOptions({
		fields: definitions.value,
		template: props.template,
		addLabel: props.addLabel,
		sort: props.sort,
		limit: props.limit,
		placeholder: props.placeholder,
		confirmRemove: props.confirmRemove,
		expand: props.expand,
		toggleAll: props.toggleAll,
		start: props.start,
	}),
);

// Each on its own, so that what is drawn from one option is not drawn again when another changes.
const subFields = computed(() => options.value.fields);
const template = computed(() => options.value.template);
const sortKey = computed(() => options.value.sort);
const limit = computed(() => options.value.limit);
const confirms = computed(() => options.value.confirmRemove);
const start = computed(() => options.value.start);

/** One row is open at a time: opening a row closes the one which was open. */
const single = computed(() => options.value.expand === 'single');

const addText = computed(() => options.value.addLabel ?? text('add'));
const emptyText = computed(() => options.value.placeholder ?? text('empty'));

/**
 * `disabled` alone is a read-only field, a form which is loading, a batch
 * edit which is not activated, or a user who may read the collection but not
 * update it: dimmed, as every input of such a page is. With `nonEditable` it
 * is a comparison, of two revisions or of a content version with the main
 * item: the same, but drawn at full strength, as the stock Repeater draws it
 * (app/src/interfaces/list/list.vue:241-245). Either way nothing can be
 * changed, and nothing is ever reported: the form does not always drop what a
 * disabled field reports.
 */
const editable = computed(() => !props.disabled && !props.nonEditable);
const dimmed = computed(() => props.disabled === true && !props.nonEditable);

/** Rows are ordered by hand unless a sub-field orders them. */
const movable = computed(() => editable.value && sortKey.value === null);

/** Text is ordered the way the language of the user orders it, and the values of a sub-field which holds numbers as numbers. */
const order = computed(() => textOrder(language()));
const sortsNumbers = computed(() => holdsNumbers(subFields.value, sortKey.value));

const reading = computed(() => readValue(props.value));

/**
 * The rows which are drawn, the key of each by its place in that list (see
 * `Listed` in rows.ts), and the keys in the order the rows are shown in when
 * that is not the stored order: with a sort option an open row stays where it
 * is on screen. The rows are not read from the value directly: see `Kept` in
 * rows.ts for why they stay the objects they were.
 */
const items = shallowRef<unknown[]>([]);
const keys = shallowRef<string[]>([]);
const shown = shallowRef<string[] | null>(null);

/** The keys of the rows which are open. It belongs to the rows, not to their positions. */
const open = reactive(new Set<string>());

/**
 * What was written last, until the form hands it back as the value. A second
 * change in the same instant starts from here, not from a value which is
 * already old.
 */
let written: Written | null = null;

/** What else is kept about the list which is shown: the item and the value it arrived with, and what is set aside (see `Kept`). */
let memory = { item: NOTHING_KEPT.item, value: NOTHING_KEPT.value, standIn: NOTHING_KEPT.standIn, aside: NOTHING_KEPT.aside };

/** Errors which fields inside the rows reported for themselves, by row and by sub-field. */
const reported = reactive(new Map<string, Map<string, NestedError[]>>());

/** What the dialog asks about: removing a row, or replacing a value which is not a list. */
type Question = { about: 'remove'; key: string; label: string } | { about: 'replace' };

const asking = ref<Question | null>(null);

/** Whether the field has asked anything yet. The dialog is drawn from then on: most fields never ask, and a dialog is not for nothing. */
const asked = ref(false);

function ask(question: Question) {
	asked.value = true;
	// Once the dialog is in the page, closed: it then opens the first time as it does every other time.
	nextTick(() => (asking.value = question));
}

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

const { drag, pushed, gapBox, grab, cancel: cancelDrag } = useDrag(list, movable, drop);
const { pin, isPinned } = usePin(root);

// The value and the primary key are looked at together, once both are in: the
// page changes them in one go, and a list has to be judged with the key it
// came with. A watcher which runs before the component is drawn does that; one
// which runs at once would see the new value with the old key.
watch(
	[() => props.value, () => props.primaryKey],
	([value, item]) => {
		const before = { items: items.value, keys: keys.value, shown: shown.value, open: [...open], ...memory };
		const { kind, kept } = arrive(before, written, value, item, props.loading === true, mint, (fresh, arriving) => startOpen(fresh, arriving, start.value));

		items.value = kept.items;
		keys.value = kept.keys;
		shown.value = kept.shown;
		memory = { item: kept.item, value: kept.value, standIn: kept.standIn, aside: kept.aside };
		written = null;

		if (kind === 'outside') {
			open.clear();
			for (const key of kept.open) open.add(key);

			// What was going on belonged to the list which is gone: nothing says which of its rows is which now.
			reported.clear();
			asking.value = null;
			cancelDrag();
		}

		const present = new Set(keys.value);
		for (const key of open) if (!present.has(key)) open.delete(key);
		for (const key of reported.keys()) if (!present.has(key)) reported.delete(key);
		for (const key of redrawn.keys()) if (!present.has(key)) redrawn.delete(key);

		// A row which was removed by a key while it was dragged.
		if (drag.value && !present.has(drag.value.key)) cancelDrag();
	},
	{ immediate: true },
);

/** A row as the list draws it. */
interface Drawn {
	key: string;
	/** The place of the row in the stored list, from 0. */
	index: number;
	/** The stored element. */
	item: unknown;
	/** What is drawn of it, or `null` for an element which is no row. */
	view: RowView | null;
}

/** The rows in the order they are shown, each with its place in the stored list and what is drawn of it. */
const rows = computed<Drawn[]>(() => {
	const at = new Map(keys.value.map((key, index) => [key, index]));
	const held = shown.value;
	const sequence = held && held.length === items.value.length && held.every((key) => at.has(key)) ? held : keys.value;

	return sequence.flatMap((key) => {
		const index = at.get(key);
		if (index === undefined || index >= items.value.length) return [];

		const item = items.value[index];
		return [{ key, index, item, view: viewOf(item, subFields.value, template.value) }];
	});
});

// See `redrawn`.
watch(
	() => rows.value.map((row) => row.key),
	(now, before) => {
		const were = new Set(before);
		const are = new Set(now);
		const was = before.filter((key) => are.has(key));
		if (now.filter((key) => were.has(key)).every((key, index) => key === was[index])) return;

		for (const key of open) {
			if (inPage(root.value, panelId(key))?.querySelector('iframe')) redrawn.set(key, (redrawn.get(key) ?? 0) + 1);
		}
	},
	{ flush: 'post' },
);

const openable = computed(() => rows.value.filter(({ view }) => view !== null).map(({ key }) => key));
const anyOpen = computed(() => openable.value.some((key) => open.has(key)));
const allOpen = computed(() => openable.value.every((key) => open.has(key)));

const hasFields = computed(() => subFields.value.length > 0);
const atLimit = computed(() => !canAdd(items.value.length, limit.value));
const showAdd = computed(() => editable.value && hasFields.value && (reading.value.state === 'incompatible' || !atLimit.value));

/** Expand All and Collapse All: with at least two rows, where the field has the two buttons. */
const showAll = computed(() => options.value.toggleAll && rows.value.length > 1);

/**
 * How many rows there are of how many there may be, under a field which has a
 * limit and can be changed. At the limit it is drawn as a warning: no more
 * can be added.
 */
const showCount = computed(() => editable.value && hasFields.value && limit.value !== null && reading.value.state !== 'incompatible');
const countText = computed(() => text('limit_count', { count: String(items.value.length), limit: String(limit.value ?? 0) }));

/** The list as it is now: what was just written, or what the form holds. */
function current(): Listed & { shown: string[] | null } {
	return written ?? { items: items.value, keys: keys.value, shown: shown.value };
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
	const sorted = sortKey.value === null ? next : sortRows(next, sortKey.value, order.value, sortsNumbers.value);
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

/** Lets the rows which are not open go to their sorted places, or all rows when `all`. Returns whether any row changed places. */
function settle(all = false): boolean {
	const before = shown.value;
	if (before === null) return false;

	const next = all ? null : unlessStored(heldOrder(before, keys.value, open), keys.value);
	shown.value = next;
	return (next ?? keys.value).some((key, index) => key !== before[index]);
}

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

function focusToggle(key: string) {
	inPage(root.value, toggleId(key))?.focus();
}

function focusAdd() {
	root.value?.querySelector<HTMLElement>(':scope > .ir-bar .ir-add button')?.focus();
}

const CONTROL = 'input:not([type="hidden"]), textarea, select, button, [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

/** Puts the focus into the first control of a row's form, in this field. The form is drawn a moment after the row opens. */
function focusForm(key: string, tries = 20) {
	const panel = inPage(root.value, panelId(key));
	// The control is looked for in the interfaces of the form, not in the labels
	// of its fields, which are buttons too; and only in this panel, which is
	// itself inside the interface of the item's field.
	const controls = panel ? [...panel.querySelectorAll<HTMLElement>(`:scope .field > .interface :is(${CONTROL})`)] : [];
	const first = controls.find((control) => !control.matches(':disabled') && control.getClientRects().length > 0);

	// A row which is pinned is kept where it is: the pin shows the control once the rows have stopped moving.
	if (first) first.focus({ preventScroll: isPinned(key) });
	else if (tries > 0) requestAnimationFrame(() => focusForm(key, tries - 1));
	else focusToggle(key);
}

// With a sort option, a row which is open is let go to its sorted place when
// the focus goes to another field (see `leftFor`). The focus is watched in the
// whole page and not as it leaves this field: from the menu of a dropdown in a
// row, which is drawn elsewhere, it goes on to another field without ever
// leaving this one.
function onFocusIn(event: FocusEvent) {
	if (shown.value === null || !root.value) return;
	if (event.target instanceof Element && leftFor(root.value, event.target)) settle(true);
}

let page: Document | null = null;

onMounted(() => {
	page = root.value?.ownerDocument ?? null;
	page?.addEventListener('focusin', onFocusIn);
});

const announcement = ref('');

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
	const toggled = inPage(root.value, toggleId(key));
	const focused = toggled !== null && toggled === toggled.ownerDocument.activeElement;
	let moved = false;

	if (open.has(key)) {
		open.delete(key);
		moved = settle();
	} else {
		const closed = closeOthers(key);
		open.add(key);
		if (closed) moved = settle();
	}

	// Rows which went to their sorted places were moved in the page, which can cost the toggle the focus it had
	// (see `move`).
	if (moved && focused) nextTick(() => focusToggle(key));
}

function expandAll() {
	for (const key of openable.value) open.add(key);
}

function collapseAll() {
	open.clear();
	settle();
}

/** Writes a list which has a new row in it, under `key`: the row is open, alone where one row is open at a time, and gets the focus once it is drawn. */
function reveal(key: string, next: Listed) {
	closeOthers(key);
	open.add(key);
	write(next);
	later(() => focusForm(key));
}

function add() {
	if (!showAdd.value) return;

	if (reading.value.state === 'incompatible' && !written) {
		ask({ about: 'replace' });
		return;
	}

	const key = mint();
	reveal(key, appendRow(current(), newRow(subFields.value), key));
}

function replace() {
	const key = mint();
	reveal(key, { items: [newRow(subFields.value)], keys: [key] });
}

/** `row` is the row as its form was drawn from it, `emitted` what the form reported (see `mergeEdit`). */
function update(row: Drawn, emitted: unknown) {
	const now = current();
	const before = now.items[now.keys.indexOf(row.key)];
	if (!isRow(before) || !isRow(row.item)) return;

	const after = mergeEdit(before, row.item, emitted, subFields.value);
	if (after !== before) write(replaceRow(now, row.key, after));
}

function askRemove(row: Drawn, position: number) {
	if (!editable.value) return;

	if (confirms.value) ask({ about: 'remove', key: row.key, label: row.view?.summary || words.row(position) });
	else remove(row.key);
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

function duplicate(row: Drawn) {
	if (!editable.value || atLimit.value || !isRow(row.item)) return;

	const now = current();
	const index = now.keys.indexOf(row.key);
	if (index === -1) return;

	const key = mint();
	reveal(key, insertRow(now, index + 1, copyOf(now.items[index]), key));
}

function move(row: Drawn, by: -1 | 1, from: 'toggle' | 'menu') {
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

/**
 * A dragged row was dropped. Rows which can be dragged are shown as they are
 * stored, so the places of the drag are places in the list. Should the list
 * have changed under the drag, by a key which moved or removed a row, the row
 * is no longer where it was taken from, and the drop moves nothing.
 */
function drop(key: string, from: number, to: number) {
	const now = current();
	if (now.keys[from] === key) write(moveRow(now, from, to));
}

function go(row: Drawn, to: 'previous' | 'next' | 'first' | 'last') {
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

const report = useNestedReport();

const requiredText = computed(() => text('value_required'));

/**
 * What is missing in each row, by its place in the stored list (see
 * `missingIn`). It is worked out once: a closed row is marked with it, and
 * the item form is told. Only the copy of the field which can be edited has
 * any: a read-only field and the panes of a comparison cannot be put right.
 */
const missing = computed(() => (editable.value ? items.value.map((item) => missingIn(item, subFields.value, words)) : []));

function onNested(row: Drawn, fieldKey: string, errors: NestedError[]) {
	// A repeater inside a row is checked from here, closed rows included (see `missingIn`).
	if (subFields.value.some((field) => field.field === fieldKey && isNested(field))) return;

	const ofRow = reported.get(row.key) ?? new Map<string, NestedError[]>();
	ofRow.set(fieldKey, errors);
	reported.set(row.key, ofRow);
}

/**
 * Everything which stops the item from being saved: a required value missing
 * in any row, and what fields inside the rows reported.
 */
const errors = computed<NestedError[]>(() => {
	const fieldKey = props.field;
	if (!editable.value || !fieldKey || reading.value.state !== 'rows') return [];

	// The notice names a row by its place on screen, as its buttons do. With a
	// sort option that is not always its place in the stored list.
	const places: number[] = [];
	rows.value.forEach(({ index }, at) => (places[index] = at + 1));

	const own = errorsOf(fieldKey, missing.value, words, requiredText.value, places);

	const inner = rows.value.flatMap(({ key, index }, at) =>
		[...(reported.get(key)?.values() ?? [])].flatMap((ofField) => foldErrors(fieldKey, index, subFields.value, ofField, words, at + 1)),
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
	([found, fieldKey]) => {
		if (reporting !== null && (reporting !== fieldKey || found.length === 0)) {
			report(reporting, []);
			reporting = null;
		}

		if (fieldKey && found.length > 0) {
			report(fieldKey, found);
			reporting = fieldKey;
		}
	},
	{ immediate: true },
);

onBeforeUnmount(() => {
	page?.removeEventListener('focusin', onFocusIn);
	if (reporting !== null) report(reporting, []);
});
</script>

<template>
	<div ref="root" class="inline-repeater" :class="{ 'ir-dimmed': dimmed, 'ir-dragging': drag !== null }">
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
					:values="row.view?.values"
					:summary="row.view?.summary ?? ''"
					:missing="missingText(missing[row.index] ?? [])"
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
					@grab="grab(row.key, $event)"
					@nested="(fieldKey, found) => onNested(row, fieldKey, found)"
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

		<v-dialog v-if="asked" :model-value="asking !== null" @update:model-value="asking = null" @esc="asking = null" @apply="confirm">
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
		11.17.4), as the stock Repeater gives its rows (app/src/interfaces/list/list.vue:339-341). A comparison of
		versions is not dimmed.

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

	forced-colors
		Under a contrast theme of the system the browser takes every colour which is not a system colour away. The
		states which only a colour told apart are then told apart otherwise: the place a dragged row would land at
		has a border in `Highlight`, a field which is full has its count in bold, and the rows of a field which
		cannot be changed are in `GrayText`, as the browser paints what is disabled.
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

@media (forced-colors: active) {
	.ir-dimmed :deep(.ir-row) {
		color: GrayText;
		border-color: GrayText;
	}

	.ir-gap {
		border-color: Highlight;
	}

	.ir-full {
		font-weight: 700;
	}
}
</style>
