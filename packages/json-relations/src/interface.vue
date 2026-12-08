<script setup lang="ts">
import { useApi, useStores } from '@directus/extensions-sdk';
import { computed, inject, nextTick, ref, resolveComponent, watch, type Ref } from 'vue';
import { useAppText } from './app/i18n';
import { useItemSource } from './app/items';
import { type Labelled, useLabels } from './app/use-labels';
import { allOf, fill, type Filter, held, keyFilter } from './shared/filters';
import { prefixOf } from './shared/labels';
import { ADD_LABEL } from './shared/option-fields';
import { allowed, creatable, type Place, placesAlong, sourcesOf, wayTo } from './shared/options';
import { landing, pageCount, pageWithin, shownOf } from './shared/paging';
import { endpointOf, openable, routeOf } from './shared/system';
import { deepToAsk, fieldsToAsk, keysOf } from './shared/through';
import { add, check, type Entry, listOf, move, type Problem, readEntry, removeAt, replaceAt, setFields, type Step, valueOf } from './shared/value';

/**
 * Builder (JSON): links to items of one or more collections, kept as a JSON array in the field itself. `docs/format.md`
 * describes the value and `docs/design.md` why it is built this way. All paths below are of the Directus 11.17.4 source.
 *
 * Everything which decides something is in `src/shared`, without Vue, where the unit tests run it: this component
 * draws the entries and opens the stock drawers. It is written from what the stock relational interfaces do for a
 * user, not from their code, and it draws with the components the app registers for everyone
 * (app/src/components/register.ts:151-158): `drawer-collection` to pick items, `drawer-item` to open, change and make
 * one, `render-template` for a label, `v-form` for the extra fields.
 *
 * Three things differ from a stock relational interface, because there is no relation behind the field:
 *
 * 1. **Labels are loaded by the field,** one request for each collection of the page which is shown (`app/items.ts`).
 * 2. **An item which is changed or made from the field is saved at once.** `drawer-item` saves nothing itself: it
 *    hands back what was edited (app/src/views/private/components/overlay-item.vue:514-586), and a stock interface
 *    passes that on to be saved with the parent, through the relation. Here the field sends it to the API when the
 *    drawer is confirmed, and says so in the drawer.
 * 3. **The field is not `relational`,** so the Repeater offers it for its rows
 *    (app/src/interfaces/_system/system-interface/system-interface.vue:35-36). Inside a row, the values a filter can
 *    name with `{{ field }}` are those of the row: every form provides its own (app/src/components/v-form/v-form.vue:172).
 *
 * **A drawer is mounted closed and opened a tick later, and stays mounted when it closes.** The app slides a drawer
 * in and out with its dialog transition (app/src/components/v-dialog.vue:114-126), which plays for a change and not
 * for what is mounted as it is, or taken away as it is: a drawer mounted open, or unmounted to close it, appears and
 * goes without the slide.
 */

// The options arrive as props, one for each key, as stored: JSON which anyone can write. They are typed `unknown` and
// read in one place, `readOptions`, which makes of each what it can be.
const props = defineProps<{
	value?: unknown;
	disabled?: boolean;
	nonEditable?: boolean;
	collections?: unknown;
	maxItems?: unknown;
	enableSelect?: unknown;
	enableCreate?: unknown;
	enableLink?: unknown;
	enableSort?: unknown;
	allowDuplicates?: unknown;
	limit?: unknown;
	viewLimit?: unknown;
	prefix?: unknown;
	addLabel?: unknown;
}>();

const emit = defineEmits<{ input: [value: unknown[] | null] }>();

const api = useApi();
const { useNotificationsStore, usePermissionsStore } = useStores();
const notifications = useNotificationsStore();
const permissions = usePermissionsStore();
const items = useItemSource();
const text = useAppText();

/** The values of the form the field is in, for the `{{ field }}` of a filter. */
const formValues = inject<Ref<Record<string, unknown>>>('values', ref({}));

const options = items.optionsOf(() => props);
const list = computed(() => listOf(props.value));

/** A field which can be looked at and not changed: read-only, or one this user may not change. */
const viewOnly = computed(() => props.disabled === true || props.nonEditable === true);

/** The look of a Many to One: one item, replaced and removed, and no list. A value which already holds more is a list. */
const single = computed(() => options.value.maxItems === 1 && list.value.length <= 1);

const full = computed(() => options.value.maxItems !== null && list.value.length >= options.value.maxItems);

interface Row {
	/** The place of the entry in the value. */
	index: number;
	raw: unknown;
	entry: Entry | null;
	/** The place of the options the entry belongs to: where it was picked. `null` where the options have none for it. */
	place: Place | null;
	/** The item of the entry, with the template of its place. */
	own: Labelled | null;
	/** The items it was picked through, from the first, each with the template of its place. */
	way: Labelled[];
}

const rows = computed<Row[]>(() =>
	list.value.map((raw, index) => {
		const entry = readEntry(raw);
		if (entry === null) return { index, raw, entry, place: null, own: null, way: [] };

		// The label of each item is drawn with the template of the place it was picked at, as far as the options
		// still have one, and else with what its collection falls back to.
		const along = placesAlong(options.value.places, entry);
		const labelled = (collection: string, item: string, at: number): Labelled => ({
			collection,
			item,
			template: items.templateFor(collection, along[at]?.template),
		});
		const steps = entry.via ?? [];

		return {
			index,
			raw,
			entry,
			place: along.at(-1) ?? null,
			own: labelled(entry.collection, entry.item, steps.length),
			way: steps.map((step, at) => labelled(step.collection, step.item, at)),
		};
	}),
);

const problems = computed(() => {
	const byIndex = new Map<number, Problem[]>();
	const { places, maxItems, allowDuplicates } = options.value;

	for (const problem of check(props.value, { allowed: (entry) => allowed(places, entry), maxItems, allowDuplicates })) {
		const found = byIndex.get(problem.index);
		if (found) found.push(problem);
		else byIndex.set(problem.index, [problem]);
	}

	return byIndex;
});

// ---------------------------------------------------------------------------------------------------------------
// What is shown

const page = ref(1);

watch(
	() => [list.value.length, options.value.limit] as const,
	([total, limit]) => (page.value = pageWithin(page.value, total, limit)),
);

const pages = computed(() => pageCount(list.value.length, options.value.limit));
const shown = computed(() => shownOf(list.value.length, viewOnly.value, page.value, options.value.limit, options.value.viewLimit));
const visible = computed(() => rows.value.slice(shown.value.start, shown.value.end));

const labels = useLabels(items, () => visible.value.flatMap((row) => (row.own ? [row.own, ...row.way] : [])));

const sources = computed(() => sourcesOf(options.value));

/** The collection is named where it is not plain from the field: with several to pick from, or for an entry without a place. */
const severalCollections = computed(() => new Set(sources.value.map((place) => place.collection)).size > 1);
const namesCollection = (row: Row) => severalCollections.value || row.place === null;

/** What cannot be read, for the eye: its JSON, cut where it gets long. */
function brief(raw: unknown): string {
	const json = JSON.stringify(raw) ?? String(raw);
	return json.length > 80 ? `${json.slice(0, 79)}…` : json;
}

function warningOf(row: Row): string | null {
	const found = problems.value.get(row.index) ?? [];
	const parts: string[] = [];

	for (const problem of found) {
		if (problem.code === 'unlisted') parts.push('The options of the field no longer have a place for this entry.');
		if (problem.code === 'duplicate') parts.push('The field already holds this entry, and duplicates are not allowed.');
		if (problem.code === 'over') parts.push(`The field takes at most ${options.value.maxItems}.`);
	}

	return parts.length > 0 ? parts.join(' ') : null;
}

// The key of a row for Vue: the same for the same stored entry wherever it moves, so a row which is dragged or moved
// with the keys stays the element it was. An entry which is no object has only its place.
const ids = new WeakMap<object, number>();
let lastId = 0;

function keyOf(row: Row): string {
	if (typeof row.raw !== 'object' || row.raw === null) return `at-${row.index}`;

	let id = ids.get(row.raw);
	if (id === undefined) ids.set(row.raw, (id = ++lastId));
	return `entry-${id}`;
}

// ---------------------------------------------------------------------------------------------------------------
// Changing the value

function commit(next: readonly unknown[]) {
	emit('input', valueOf(next));
}

function notify(title: string, type: 'info' | 'warning' | 'error' = 'info') {
	notifications.add({ title, type });
}

/** What the API said was wrong, or what the error says itself. */
function failed(error: unknown) {
	const response = (error as { response?: { data?: { errors?: { message?: unknown }[] } } })?.response;
	const message = response?.data?.errors?.[0]?.message;

	notify(typeof message === 'string' ? message : error instanceof Error ? error.message : 'The request failed.', 'error');
}

function remove(index: number) {
	commit(removeAt(list.value, index));
}

/** Takes what a picker or a new item hands back: one entry replaces the one at `replace`, or all go to the end. */
function take(collection: string, keys: readonly string[], via: readonly Step[], replace: number | null) {
	const entries: Entry[] = keys.map((item) => ({ collection, item, ...(via.length > 0 ? { via: [...via] } : {}) }));
	if (entries.length === 0) return;

	if (replace !== null && replace < list.value.length) {
		commit(replaceAt(list.value, replace, entries[0]!));
		return;
	}

	const result = add(list.value, entries, options.value);
	if (result.added > 0) commit(result.list);

	if (result.cut > 0) {
		notify(`${result.added} of ${result.added + result.cut} added: the field takes at most ${options.value.maxItems}.`, 'warning');
	}
}

// ---------------------------------------------------------------------------------------------------------------
// Picking

/**
 * What a place is called: its collection, or the field which lists its items. A field of a Many to Any which lists
 * several collections has the one which is meant after it: "Members (People)".
 */
function placeName(place: Place) {
	if (place.parent === null || place.field === null) return items.nameOf(place.collection);

	const name = items.fieldName(place.parent.collection, place.field);
	return place.list?.several ? `${name} (${items.nameOf(place.collection)})` : name;
}

/** The way to a place in words, as the menu to add entries lists it: "Teams › Members". */
const sourceLabel = (place: Place) => wayTo(place).map(placeName).join(' › ');

const addLabel = computed(() => options.value.addLabel ?? ADD_LABEL);

interface Picker {
	id: number;
	open: boolean;
	collection: string;
	multiple: boolean;
	filter: Filter | undefined;
	title: string;
	done(keys: string[]): void;
}

// The pickers which are mounted: the one which is open, and the one before it while it slides out. A place under
// another is picked in steps, a drawer for each, and the next one opens while the last one closes.
const pickers = ref<Picker[]>([]);
let lastPicker = 0;

async function openPicker(next: Omit<Picker, 'id' | 'open'>) {
	const id = ++lastPicker;

	// Whatever closed before the last one has long gone from the screen.
	pickers.value = [...pickers.value.filter((picker, at, all) => picker.open || at === all.length - 1), { ...next, id, open: false }];

	await nextTick();
	pickers.value = pickers.value.map((picker) => (picker.id === id ? { ...picker, open: true } : picker));
}

/** A picker closing itself closes only itself: by then the next step may be open already. */
function pickerClosed(id: number, active: boolean) {
	if (!active) pickers.value = pickers.value.map((picker) => (picker.id === id ? { ...picker, open: false } : picker));
}

function picked(picker: Picker, keys: (string | number)[] | null) {
	if (Array.isArray(keys)) picker.done(keys.map(String));
}

/**
 * One step of picking at a place. `way` is the way to the place, from its collection down, and `via` the items which
 * were picked on it so far. The first step picks an item of the collection. Each later one asks the item before it for
 * the keys its field lists, and offers those. The last step picks the entries; the steps before it pick one item each.
 */
async function step(way: Place[], via: Step[], replace: number | null) {
	const place = way[via.length]!;
	const last = via.length === way.length - 1;
	const primaryKey = items.primaryKeyOf(place.collection);
	const before = via.at(-1);
	let listed: Filter | undefined;

	if (before && place.list) {
		let keys: string[];

		try {
			const response = await api.get(`${endpointOf(before.collection)}/${encodeURIComponent(before.item)}`, {
				params: { fields: fieldsToAsk(place.list, primaryKey), deep: deepToAsk(place.list) },
			});

			keys = keysOf(place.list, response.data?.data, primaryKey);
		} catch (error) {
			failed(error);
			return;
		}

		if (keys.length === 0) {
			notify(`${placeName(place)}: nothing is listed there for what was picked.`, 'info');
			return;
		}

		listed = keyFilter(primaryKey, keys, true);
	}

	// What the field holds already is left out, as the stock Builder does (app/src/interfaces/list-m2a/list-m2a.vue:285-330).
	const taken = last && !options.value.allowDuplicates ? held(list.value, place.collection, via) : [];
	const room = !last || replace !== null ? 1 : options.value.maxItems === null ? null : options.value.maxItems - list.value.length;

	await openPicker({
		collection: place.collection,
		multiple: room !== 1,
		filter: allOf(fill(place.filter, formValues.value), listed, keyFilter(primaryKey, taken, false)),
		title: way.length > 1 ? sourceLabel(way.at(-1)!) : text('select_item', 'Select Item'),
		done: (keys) => {
			if (last) take(place.collection, keys, via, replace);
			else if (keys[0] !== undefined)
				void step(way, [...via, { collection: place.collection, item: keys[0], field: way[via.length + 1]!.field! }], replace);
		},
	});
}

function pick(place: Place, replace: number | null = null) {
	void step(wayTo(place), [], replace);
}

// ---------------------------------------------------------------------------------------------------------------
// Opening, changing and making an item

interface Editing {
	id: number;
	collection: string;
	/** The key of the item, or "+" for a new one. */
	key: string;
	/** What the drawer starts with: nothing, or what could not be saved. */
	edits: Record<string, unknown>;
	replace: number | null;
}

const editing = ref<Editing | null>(null);
const editingOpen = ref(false);
let drawers = 0;

const createIn = computed(() => creatable(options.value).filter((place) => permissions.hasPermission(place.collection, 'create')));

async function openDrawer(next: Omit<Editing, 'id'>) {
	editingOpen.value = false;
	editing.value = { ...next, id: ++drawers };

	await nextTick();
	editingOpen.value = true;
}

/**
 * A row opens its item. One which cannot be loaded has nothing to open, and a key which could lead a request
 * elsewhere is never handed to the drawer (`openable`).
 */
const opens = (row: Row) => row.entry !== null && row.own !== null && openable(row.entry.collection, row.entry.item) && labels.stateOf(row.own) != null;

function open(row: Row) {
	if (row.entry && opens(row)) void openDrawer({ collection: row.entry.collection, key: row.entry.item, edits: {}, replace: null });
}

function create(place: Place, replace: number | null = null) {
	void openDrawer({ collection: place.collection, key: '+', edits: {}, replace });
}

/**
 * Saves what the drawer hands back, right away: there is no relation which would carry it to the parent's save. When
 * the API refuses it, the drawer opens again with the same edits, so they are not lost with the error.
 */
async function save(edits: Record<string, unknown>) {
	const current = editing.value;
	if (current === null) return;

	const primaryKey = items.primaryKeyOf(current.collection);

	try {
		if (current.key === '+') {
			const response = await api.post(endpointOf(current.collection), edits);
			const key: unknown = response.data?.data?.[primaryKey];

			if (typeof key !== 'string' && typeof key !== 'number') throw new Error('The item was saved, but the API did not return its key.');
			take(current.collection, [String(key)], [], current.replace);
		} else {
			// The drawer adds the key of the item to what it hands back (overlay-item.vue:559-561); it is in the address.
			const { [primaryKey]: _, ...changes } = edits;

			if (Object.keys(changes).length > 0) await api.patch(`${endpointOf(current.collection)}/${encodeURIComponent(current.key)}`, changes);
			labels.reload({ collection: current.collection, item: current.key });
		}
	} catch (error) {
		failed(error);
		void openDrawer({ ...current, edits });
	}
}

// `router-link` is registered by the router of the app. Without one the entries have no link.
const routerLink = resolveComponent('RouterLink');
const linkOf = (entry: Entry) => (options.value.enableLink && typeof routerLink !== 'string' ? routeOf(entry.collection, entry.item) : null);

// ---------------------------------------------------------------------------------------------------------------
// The extra fields

/** The extra fields of a row, as `v-form` takes fields: those of the place it was picked at. One without an interface gets the one the form picks for its type. */
const formFieldsOf = (row: Row | undefined) =>
	(row?.place?.fields ?? []).map((field) => ({
		field: field.field,
		name: field.name,
		type: field.type,
		schema: null,
		meta: { width: 'full', ...field.meta, field: field.field, required: field.meta['required'] === true },
	}));

// A form gets the stored values as what it starts from and hands back only what was changed, with `null` for a value
// which was taken away (app/src/components/v-form/v-form.vue:89-95 and 295-303), which is what `setFields` takes.
const valuesOf = (row: Row | undefined): Record<string, unknown> => ({ ...(row?.entry?.fields ?? {}) });

interface FieldsOf {
	index: number;
	fields: ReturnType<typeof formFieldsOf>;
	stored: Record<string, unknown>;
	draft: Record<string, unknown>;
}

const fieldsOf = ref<FieldsOf | null>(null);
const fieldsOpen = ref(false);
const fieldsErrors = ref<Record<string, unknown>[]>([]);

function openFields(row: Row) {
	fieldsOf.value = { index: row.index, fields: formFieldsOf(row), stored: valuesOf(row), draft: {} };
	fieldsErrors.value = [];
	fieldsOpen.value = true;
}

const empty = (value: unknown) => value === null || value === undefined || value === '';

function saveFields() {
	const current = fieldsOf.value;
	if (current === null || viewOnly.value) return;

	// Nothing on the server knows these fields, so this is the one place a required one is asked for.
	const merged = { ...current.stored, ...current.draft };
	const missing = current.fields.filter((field) => field.meta.required && empty(merged[field.field]));

	if (missing.length > 0) {
		fieldsErrors.value = missing.map((field) => ({ code: 'FAILED_VALIDATION', field: field.field, type: 'nnull' }));
		return;
	}

	commit(setFields(list.value, current.index, current.draft));
	fieldsOpen.value = false;
}

/** The one entry of a field which looks like a Many to One has its form under it, with no drawer in between. */
function setInline(changes: Record<string, unknown> | null) {
	if (changes && Object.keys(changes).length > 0) commit(setFields(list.value, 0, changes));
}

// ---------------------------------------------------------------------------------------------------------------
// Reordering

const sortable = computed(() => options.value.enableSort && !viewOnly.value && !single.value && list.value.length > 1);

const listElement = ref<{ $el?: HTMLElement } | null>(null);
const rowElements = () => [...(listElement.value?.$el?.querySelectorAll<HTMLElement>(':scope > .jr-row') ?? [])];

interface Drag {
	from: number;
	to: number;
	/** How far the pointer has gone, in pixels. */
	shift: number;
	/** How far the rows it passes move to make room: its height and the gap to its neighbour. */
	room: number;
}

const drag = ref<Drag | null>(null);
let middles: number[] = [];
let startedAt = 0;

function startDrag(event: PointerEvent, at: number) {
	if (!sortable.value || event.button !== 0) return;

	const boxes = rowElements().map((element) => element.getBoundingClientRect());
	const own = boxes[at];
	if (!own) return;

	const gap = boxes[at + 1] ? boxes[at + 1]!.top - own.bottom : boxes[at - 1] ? own.top - boxes[at - 1]!.bottom : 0;

	event.preventDefault();
	(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);

	middles = boxes.map((box) => box.top + box.height / 2);
	startedAt = event.clientY;
	drag.value = { from: at, to: at, shift: 0, room: own.height + gap };
}

function moveDrag(event: PointerEvent) {
	const current = drag.value;
	if (current === null) return;

	const shift = event.clientY - startedAt;
	drag.value = { ...current, shift, to: landing(middles, current.from, middles[current.from]! + shift) };
}

function endDrag(drop: boolean) {
	const current = drag.value;
	drag.value = null;

	if (drop && current && current.to !== current.from) commit(move(list.value, shown.value.start + current.from, shown.value.start + current.to));
}

function dragStyle(at: number) {
	const current = drag.value;
	if (current === null) return undefined;

	if (at === current.from) return { transform: `translateY(${current.shift}px)`, zIndex: 2, transition: 'none' };
	if (at > current.from && at <= current.to) return { transform: `translateY(${-current.room}px)` };
	if (at < current.from && at >= current.to) return { transform: `translateY(${current.room}px)` };
	return undefined;
}

// The place of the entry which the keys just moved. Once the form has handed the new value back and the rows are
// drawn again, the handle at that place gets the focus, so the next press of a key moves the same entry on.
let moved: number | null = null;

watch(
	list,
	async () => {
		if (moved === null) return;

		const at = moved - shown.value.start;
		moved = null;

		await nextTick();
		rowElements()[at]?.querySelector<HTMLElement>('.jr-handle')?.focus();
	},
	{ flush: 'post' },
);

/** The arrow keys on a handle move its entry one place, also over the edge of a page. */
function nudge(row: Row, by: number) {
	const to = row.index + by;
	if (!sortable.value || to < 0 || to >= list.value.length) return;

	moved = to;
	page.value = Math.floor(to / options.value.limit) + 1;
	commit(move(list.value, row.index, to));
}
</script>

<!--
	Two rules of the styles, said here because a comment in a style block stays in the bundle: a row which opens
	nothing keeps the plain cursor, and the footer is not drawn where it has neither a button nor the pagination, as
	under a field which is full of its one item.
-->
<template>
	<v-notice v-if="options.places.length === 0 && list.length === 0" type="warning">
		Choose the collections this field links to, under Collections in the options of its interface.
	</v-notice>

	<div v-else class="json-relations" :class="{ 'jr-single': single, 'jr-dragging': drag !== null }">
		<v-notice v-if="list.length === 0 && (viewOnly || !single)">{{ text('no_items', 'No items') }}</v-notice>

		<v-list v-else-if="list.length > 0" ref="listElement" class="jr-list">
			<v-list-item
				v-for="(row, at) in visible"
				:key="keyOf(row)"
				block
				:dense="visible.length > 4"
				:clickable="opens(row)"
				class="jr-row"
				:class="{ 'jr-lifted': drag?.from === at }"
				:style="dragStyle(at)"
				@click="open(row)"
			>
				<span
					v-if="sortable"
					class="jr-handle"
					role="button"
					tabindex="0"
					aria-label="Reorder: drag, or use the arrow keys"
					@click.stop
					@pointerdown="startDrag($event, at)"
					@pointermove="moveDrag"
					@pointerup="endDrag(true)"
					@pointercancel="endDrag(false)"
					@lostpointercapture="endDrag(false)"
					@keydown.up.prevent.stop="nudge(row, -1)"
					@keydown.down.prevent.stop="nudge(row, 1)"
				>
					<v-icon name="drag_handle" />
				</span>

				<template v-if="row.entry === null || row.own === null">
					<v-icon name="error_outline" small class="jr-lead" />
					<span class="jr-label jr-off">
						Unreadable entry
						<code>{{ brief(row.raw) }}</code>
					</span>
				</template>

				<template v-else>
					<span class="jr-label" :class="{ 'jr-off': labels.stateOf(row.own) === null }">
						<span v-if="namesCollection(row)" class="jr-collection">{{ items.nameOf(row.entry.collection) }}:</span>
						<span v-if="prefixOf(options.prefix, row.entry)" class="jr-prefix">{{ prefixOf(options.prefix, row.entry) }}</span>

						<v-skeleton-loader v-if="labels.stateOf(row.own) === undefined" type="text" class="jr-loading" />
						<span v-else-if="labels.stateOf(row.own) === null" class="jr-unavailable">
							<v-icon name="link_off" small />
							<code>{{ row.entry.item }}</code>
							<span>unavailable</span>
						</span>
						<render-template v-else class="jr-item" :collection="row.own.collection" :item="labels.stateOf(row.own)" :template="row.own.template" />

						<span v-if="row.way.length > 0" class="jr-via">
							<span class="jr-bracket">(</span>
							<template v-for="(passed, depth) in row.way" :key="depth">
								<span v-if="depth > 0" class="jr-then">→</span>
								<render-template
									v-if="labels.stateOf(passed)"
									:collection="passed.collection"
									:item="labels.stateOf(passed)"
									:template="passed.template"
								/>
								<code v-else-if="labels.stateOf(passed) === null">{{ passed.item }}</code>
							</template>
							<span class="jr-bracket">)</span>
						</span>
					</span>
				</template>

				<span class="jr-spacer" />

				<span class="jr-actions" @click.stop>
					<v-icon v-if="warningOf(row)" v-tooltip="warningOf(row)" name="warning" class="jr-warning" />

					<v-icon
						v-if="row.entry && formFieldsOf(row).length > 0 && !single"
						v-tooltip="viewOnly ? 'Fields' : 'Edit Fields'"
						name="edit_note"
						clickable
						class="jr-fields"
						@click="openFields(row)"
					/>

					<template v-if="single && !viewOnly && options.enableSelect && sources.length > 0">
						<v-icon
							v-if="sources.length === 1"
							v-tooltip="'Replace'"
							name="swap_horiz"
							clickable
							class="jr-replace"
							@click="pick(sources[0]!, row.index)"
						/>
						<v-menu v-else show-arrow placement="bottom-end">
							<template #activator="{ toggle }">
								<v-icon v-tooltip="'Replace'" name="swap_horiz" clickable class="jr-replace" @click="toggle" />
							</template>
							<v-list>
								<v-list-item v-for="place in sources" :key="place.path" clickable @click="pick(place, row.index)">
									<v-list-item-icon><v-icon :name="items.iconOf(place.collection)" /></v-list-item-icon>
									<v-list-item-content>{{ sourceLabel(place) }}</v-list-item-content>
								</v-list-item>
							</v-list>
						</v-menu>
					</template>

					<component :is="routerLink" v-if="row.entry && linkOf(row.entry)" :to="linkOf(row.entry)" class="jr-link">
						<v-icon v-tooltip="text('navigate_to_item', 'Navigate to Item')" name="launch" />
					</component>

					<v-remove v-if="!viewOnly" deselect class="jr-remove" @action="remove(row.index)" />
				</span>
			</v-list-item>
		</v-list>

		<div v-if="single && list.length === 1 && rows[0]?.entry && formFieldsOf(rows[0]).length > 0" class="jr-inline">
			<v-form
				:fields="formFieldsOf(rows[0])"
				:initial-values="valuesOf(rows[0])"
				:model-value="{}"
				primary-key="+"
				:disabled="viewOnly"
				@update:model-value="setInline"
			/>
		</div>

		<div v-if="viewOnly && shown.rest > 0" class="jr-rest">and {{ shown.rest }} more</div>

		<div v-if="!viewOnly" class="jr-footer">
			<template v-if="!(single && list.length === 1)">
				<template v-if="options.enableSelect && sources.length > 0">
					<v-button v-if="sources.length === 1" class="jr-add" :disabled="full" @click="pick(sources[0]!)">{{ addLabel }}</v-button>
					<v-menu v-else show-arrow placement="bottom-start" :disabled="full">
						<template #activator="{ toggle }">
							<v-button class="jr-add" :disabled="full" @click="toggle">
								{{ addLabel }}
								<v-icon name="arrow_drop_down" right />
							</v-button>
						</template>
						<v-list>
							<v-list-item v-for="place in sources" :key="place.path" clickable @click="pick(place)">
								<v-list-item-icon><v-icon :name="items.iconOf(place.collection)" /></v-list-item-icon>
								<v-list-item-content>{{ sourceLabel(place) }}</v-list-item-content>
							</v-list-item>
						</v-list>
					</v-menu>
				</template>

				<template v-if="options.enableCreate && createIn.length > 0">
					<v-button v-if="createIn.length === 1" class="jr-create" :disabled="full" @click="create(createIn[0]!)">
						{{ text('create_new', 'Create New') }}
					</v-button>
					<v-menu v-else show-arrow placement="bottom-start" :disabled="full">
						<template #activator="{ toggle }">
							<v-button class="jr-create" :disabled="full" @click="toggle">
								{{ text('create_new', 'Create New') }}
								<v-icon name="arrow_drop_down" right />
							</v-button>
						</template>
						<v-list>
							<v-list-item v-for="place in createIn" :key="place.path" clickable @click="create(place)">
								<v-list-item-icon><v-icon :name="items.iconOf(place.collection)" /></v-list-item-icon>
								<v-list-item-content>{{ items.nameOf(place.collection) }}</v-list-item-content>
							</v-list-item>
						</v-list>
					</v-menu>
				</template>
			</template>

			<span class="jr-spacer" />

			<v-pagination v-if="pages > 1" v-model="page" :length="pages" :total-visible="2" show-first-last />
		</div>

		<drawer-collection
			v-for="picker in pickers"
			:key="`pick-${picker.id}`"
			:active="picker.open"
			:collection="picker.collection"
			:multiple="picker.multiple"
			:filter="picker.filter"
			:selection="[]"
			:drawer-props="{ title: picker.title }"
			@input="picked(picker, $event)"
			@update:active="pickerClosed(picker.id, $event)"
		/>

		<drawer-item
			v-if="editing"
			:key="`item-${editing.id}`"
			:active="editingOpen"
			:collection="editing.collection"
			:primary-key="editing.key"
			:edits="editing.edits"
			:disabled="viewOnly"
			:non-editable="viewOnly"
			@input="save"
			@update:active="editingOpen = $event"
		>
			<template v-if="!viewOnly" #actions>
				<v-chip
					v-tooltip.bottom="
						'Saving here saves the item right away. It does not wait for the item this field is on, and cancelling that does not undo it.'
					"
					small
					class="jr-at-once"
				>
					Saved at once
				</v-chip>
			</template>
		</drawer-item>

		<v-drawer
			v-model="fieldsOpen"
			:title="viewOnly ? 'Fields' : 'Edit Fields'"
			icon="edit_note"
			persistent
			@cancel="fieldsOpen = false"
			@apply="saveFields"
		>
			<template v-if="!viewOnly" #actions>
				<v-button v-tooltip.bottom="text('save', 'Save')" icon rounded small class="jr-save-fields" @click="saveFields">
					<v-icon name="check" small />
				</v-button>
			</template>

			<div v-if="fieldsOf" class="jr-drawer">
				<v-form
					v-model="fieldsOf.draft"
					:fields="fieldsOf.fields"
					:initial-values="fieldsOf.stored"
					primary-key="+"
					:disabled="viewOnly"
					:validation-errors="fieldsErrors"
				/>
			</div>
		</v-drawer>
	</div>
</template>

<style scoped>
.jr-list {
	--v-list-padding: 0;
}

.jr-row {
	position: relative;
	transition: transform var(--fast) var(--transition);
}

.jr-row:not(.clickable) {
	cursor: default;
}

.jr-lifted {
	box-shadow: var(--theme--form--field--input--box-shadow-focus, 0 0 0 2px var(--theme--primary-subdued));
}

.jr-dragging {
	user-select: none;
}

.jr-handle {
	display: inline-flex;
	margin-inline-end: 8px;
	color: var(--theme--foreground-subdued);
	border-radius: var(--theme--border-radius);
	cursor: grab;
	touch-action: none;
}

.jr-handle:hover,
.jr-handle:focus-visible {
	color: var(--theme--foreground);
}

.jr-handle:focus-visible {
	outline: 2px solid var(--theme--primary);
	outline-offset: 2px;
}

.jr-dragging .jr-handle {
	cursor: grabbing;
}

.jr-lead {
	margin-inline-end: 8px;
	color: var(--theme--foreground-subdued);
}

.jr-label {
	display: flex;
	flex: 0 1 auto;
	gap: 6px;
	align-items: center;
	min-inline-size: 0;
	overflow: hidden;
	white-space: nowrap;
}

.jr-label code {
	font-family: var(--theme--fonts--monospace--font-family);
	font-size: 0.875em;
}

.jr-off,
.jr-unavailable {
	color: var(--theme--foreground-subdued);
}

.jr-unavailable {
	display: inline-flex;
	gap: 6px;
	align-items: center;
}

.jr-collection {
	flex: none;
	color: var(--theme--primary);
}

.jr-prefix {
	flex: none;
	font-weight: 600;
}

.jr-item {
	min-inline-size: 0;
}

.jr-loading {
	inline-size: 8rem;
}

.jr-via {
	display: inline-flex;
	flex: 0 1 auto;
	align-items: center;
	min-inline-size: 0;
	color: var(--theme--foreground-subdued);
}

.jr-via .render-template {
	padding-inline-end: 0;
}

.jr-bracket {
	flex: none;
}

.jr-then {
	flex: none;
	margin-inline: 6px;
}

.jr-spacer {
	flex: 1 1 0;
}

.jr-actions {
	display: inline-flex;
	flex: none;
	gap: 8px;
	align-items: center;
	margin-inline-start: 8px;
	color: var(--theme--foreground-subdued);
}

.jr-actions .jr-link {
	display: inline-flex;
	color: inherit;
}

.jr-actions .jr-link:hover,
.jr-actions .v-icon.has-click:hover {
	color: var(--theme--foreground);
}

.jr-warning {
	color: var(--theme--warning);
}

.jr-inline {
	margin-block-start: 8px;
	padding: 12px;
	border: var(--theme--border-width) solid var(--theme--form--field--input--border-color);
	border-radius: var(--theme--border-radius);
}

.jr-rest {
	margin-block-start: 8px;
	color: var(--theme--foreground-subdued);
}

.jr-footer {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
	align-items: center;
	margin-block-start: 8px;
}

.jr-footer:not(:has(.v-button, .v-pagination)) {
	display: none;
}

.jr-drawer {
	padding: var(--content-padding);
	padding-block-end: var(--content-padding-bottom);
}

.jr-at-once {
	align-self: center;
	margin-inline-end: 8px;
}

@media (forced-colors: active) {
	.jr-lifted {
		outline: 2px solid Highlight;
	}

	.jr-handle:focus-visible {
		outline-color: Highlight;
	}
}
</style>
