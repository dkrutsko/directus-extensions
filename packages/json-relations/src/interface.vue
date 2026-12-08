<script setup lang="ts">
import { useApi, useStores } from '@directus/extensions-sdk';
import { computed, inject, nextTick, ref, resolveComponent, watch, type Ref } from 'vue';
import DragHandle from './app/drag-handle.vue';
import { useAppText } from './app/i18n';
import { useItemSource } from './app/items';
import { type Labelled, useLabels } from './app/use-labels';
import { usePicking } from './app/use-picking';
import { useRefocus, useReorder } from './app/use-reorder';
import { prefixOf } from './shared/labels';
import { ADD_LABEL } from './shared/option-fields';
import { allowed, creatable, missing, type Place, placesAlong, sourcesOf, wayTo } from './shared/options';
import { pageCount, pageWithin, shownOf } from './shared/paging';
import { endpointOf, openable, routeOf } from './shared/system';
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
	/** What is shown before the item, made of its extra fields. */
	prefix: string | null;
	/** The extra fields of the entry, as a form takes fields: those of the place it was picked at. */
	fields: FormField[];
	/** The names of those which need a value and have none. */
	missing: string[];
}

type FormField = ReturnType<typeof formFieldsOf>[number];

/** The extra fields of a place, as `v-form` takes fields. One without an interface gets the one the form picks for its type. */
const formFieldsOf = (place: Place | null) =>
	(place?.fields ?? []).map((field) => ({
		field: field.field,
		name: field.name,
		type: field.type,
		schema: null,
		meta: { width: 'full', ...field.meta, field: field.field, required: field.meta['required'] === true },
	}));

/** One entry as it is drawn. Only the entries which are shown are read this way, however many the value holds. */
function rowOf(raw: unknown, index: number): Row {
	const entry = readEntry(raw);
	if (entry === null) return { index, raw, entry, place: null, own: null, way: [], prefix: null, fields: [], missing: [] };

	// The label of each item is drawn with the template of the place it was picked at, as far as the options still
	// have one, and else with what its collection falls back to.
	const along = placesAlong(options.value.places, entry);
	const labelled = (collection: string, item: string, at: number): Labelled => ({
		collection,
		item,
		template: items.templateFor(collection, along[at]?.template),
	});
	const steps = entry.via ?? [];
	const place = along.at(-1) ?? null;

	return {
		index,
		raw,
		entry,
		place,
		own: labelled(entry.collection, entry.item, steps.length),
		way: steps.map((step, at) => labelled(step.collection, step.item, at)),
		prefix: prefixOf(options.value.prefix, entry),
		fields: formFieldsOf(place),
		missing: missing(place?.fields ?? [], entry.fields).map((field) => field.name),
	};
}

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
const visible = computed<Row[]>(() => list.value.slice(shown.value.start, shown.value.end).map((raw, at) => rowOf(raw, shown.value.start + at)));

const labels = useLabels(items, () => visible.value.flatMap((row) => (row.own ? [row.own, ...row.way] : [])));

/**
 * The ways to add entries. A place whose collection this user may not read, or which lies behind one, is left out:
 * its picker would have nothing to show. The app knows only the collections a user may read.
 */
const sources = computed(() => sourcesOf(options.value).filter((place) => wayTo(place).every((step) => items.exists(step.collection))));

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

	// Nothing refuses an entry whose required field was never filled in, so the row says it.
	if (row.missing.length > 0) parts.push(`Needs a value: ${row.missing.join(', ')}.`);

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

const addLabel = computed(() => options.value.addLabel ?? ADD_LABEL);

const { pickers, sourceLabel, pick, picked, closed: pickerClosed } = usePicking({ items, options, list, formValues, text, notify, failed, take });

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

// A form gets the stored values as what it starts from and hands back only what was changed, with `null` for a value
// which was taken away (app/src/components/v-form/v-form.vue:89-95 and 295-303), which is what `setFields` takes.
const valuesOf = (row: Row | undefined): Record<string, unknown> => ({ ...(row?.entry?.fields ?? {}) });

interface FieldsOf {
	index: number;
	fields: FormField[];
	stored: Record<string, unknown>;
	draft: Record<string, unknown>;
}

const fieldsOf = ref<FieldsOf | null>(null);
const fieldsOpen = ref(false);
const fieldsErrors = ref<Record<string, unknown>[]>([]);

function openFields(row: Row) {
	fieldsOf.value = { index: row.index, fields: row.fields, stored: valuesOf(row), draft: {} };
	fieldsErrors.value = [];
	fieldsOpen.value = true;
}

function saveFields() {
	const current = fieldsOf.value;
	if (current === null || viewOnly.value) return;

	// Nothing on the server knows these fields, so this is the one place a required one is asked for. A value which
	// was taken away comes back as `null` and counts as none.
	const without = missing(current.fields, { ...current.stored, ...current.draft });

	if (without.length > 0) {
		fieldsErrors.value = without.map((field) => ({ code: 'FAILED_VALIDATION', field: field.field, type: 'nnull' }));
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

// The field has one list of rows: the page which is shown.
const ROWS = '';

const reorder = useReorder((_, from, to) => commit(move(list.value, shown.value.start + from, shown.value.start + to)));

function startDrag(event: PointerEvent, at: number) {
	if (sortable.value)
		reorder.start(
			event,
			ROWS,
			at,
			rowElements().map((element) => element.getBoundingClientRect()),
		);
}

// The form hands the new value back, the rows are drawn again, and the handle of the entry which the keys moved gets
// the focus where it is now.
const refocus = useRefocus<number>(list, (index) => rowElements()[index - shown.value.start]?.querySelector<HTMLElement>('.jr-handle'));

/** The arrow keys on a handle move its entry one place, also over the edge of a page. */
function nudge(row: Row, by: -1 | 1) {
	const to = row.index + by;
	if (!sortable.value || to < 0 || to >= list.value.length) return;

	refocus(to);
	page.value = Math.floor(to / options.value.limit) + 1;
	commit(move(list.value, row.index, to));
}
</script>

<!--
	Three rules of the styles, said here because a comment in a style block stays in the bundle: a row which opens
	nothing keeps the plain cursor, and the footer is not drawn where it has neither a button nor the pagination, as
	under a field which is full of its one item. And a row glides when another is dragged past it: the stock list item
	names what it lets glide, its colours, in a rule which outranks a plain one of ours
	(app/src/components/v-list-item.vue:297-298), so the rule which adds `transform` to those is written to outrank that.
-->
<template>
	<v-notice v-if="options.places.length === 0 && list.length === 0" type="warning">
		Choose the collections this field links to, under Collections in the options of its interface.
	</v-notice>

	<div v-else class="json-relations" :class="{ 'jr-single': single, 'jr-dragging': reorder.drag.value !== null, 'jr-settling': reorder.settling.value }">
		<v-notice v-if="list.length === 0 && (viewOnly || !single)">{{ text('no_items', 'No items') }}</v-notice>

		<v-list v-else-if="list.length > 0" ref="listElement" class="jr-list">
			<v-list-item
				v-for="(row, at) in visible"
				:key="keyOf(row)"
				block
				:dense="visible.length > 4"
				:clickable="opens(row)"
				class="jr-row"
				:class="{ 'jr-lifted': reorder.lifted(ROWS, at) }"
				:style="reorder.styleOf(ROWS, at)"
				@click="open(row)"
			>
				<drag-handle
					v-if="sortable"
					class="jr-handle"
					:dragging="reorder.drag.value !== null"
					@start="startDrag($event, at)"
					@move="reorder.move"
					@end="reorder.end"
					@nudge="nudge(row, $event)"
				/>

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
						<span v-if="row.prefix" class="jr-prefix">{{ row.prefix }}</span>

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
						v-if="row.entry && row.fields.length > 0 && !single"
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

		<div v-if="single && list.length === 1 && visible[0]?.entry && visible[0].fields.length > 0" class="jr-inline">
			<v-form
				:fields="visible[0].fields"
				:initial-values="valuesOf(visible[0])"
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
}

.jr-list .jr-row.v-list-item {
	transition-property: transform, background-color, border-color;
}

.jr-settling .jr-list .jr-row.v-list-item {
	transition: none;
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
}
</style>
