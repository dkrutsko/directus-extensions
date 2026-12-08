<script setup lang="ts">
import { useStores } from '@directus/extensions-sdk';
import { computed, nextTick, ref, watch } from 'vue';
import { useAppText } from './app/i18n';
import { useItemSource } from './app/items';
import {
	addRow,
	childrenOf,
	type Choice,
	fromForm,
	listId,
	moveRow,
	optionFields,
	placeFields,
	placeFromForm,
	placeToForm,
	removeRow,
	type Row,
	rowAt,
	rowsOf,
	setRow,
	toForm,
	type Where,
} from './shared/option-fields';
import { fieldsOfAll, readOptions } from './shared/options';
import { landing } from './shared/paging';
import { type ListField, listField, listFields } from './shared/through';

/**
 * The options of the interface. `shared/option-fields.ts` holds their forms as data and says why this is a component.
 * Directus hands a component the options as `value` and takes them back with `input`, in the dialog of a field and in
 * the dialog of a field of a Repeater alike
 * (app/src/interfaces/_system/system-interface-options/system-interface-options.vue:107-113 in Directus 11.17.4).
 *
 * **Collections is a tree which is built here.** A collection is added at the top. Under it go the fields of that
 * collection which list items, under each of those the fields of the items it lists, as deep as the fields go. A
 * Many to Any field and a Builder (JSON) field list items of several collections, and can go there once for each. Each
 * place is a row, indented under the place above it, and opens a drawer with its settings: what it is, whether an
 * item can be picked there, a template, a filter, and the extra fields of an entry picked there. A place is there
 * once: what is a place already is not offered again beside it.
 *
 * **A row is moved by its handle,** among the rows beside it and with everything under it: dragged, or with the
 * arrow keys while the handle has the focus. As in the field itself, this is pointer events and no drag library: the
 * one the app's own lists use is not registered for extensions.
 *
 * The other options are a plain stock form under it. The form has no initial values, so what it emits is all of its
 * options, as in the stock options form (the same file, 96-104), and a default is shown without being stored.
 */

// Directus also hands over the collection of the field. It must not fall through to a form, which would then draw
// the fields of that collection in place of the ones it is given.
defineOptions({ inheritAttrs: false });

const props = defineProps<{ value?: Record<string, unknown> | null }>();
const emit = defineEmits<{ input: [value: Record<string, unknown>] }>();

const { useCollectionsStore } = useStores();
const collections = useCollectionsStore();
const items = useItemSource();
const text = useAppText();

const rows = computed(() => rowsOf(props.value));

function store(next: Row[]) {
	const options: Record<string, unknown> = { ...(props.value ?? {}) };

	if (next.length > 0) options['collections'] = next;
	else delete options['collections'];

	emit('input', options);
}

// ---------------------------------------------------------------------------------------------------------------
// The tree, as the rows which are drawn

interface Line {
	where: number[];
	depth: number;
	row: Row;
	kind: 'collection' | 'field';
	/** The collection of the items which are picked at the place, or `null` where what it names is not there. */
	collection: string | null;
	/** The field which lists them, for a place under another whose field is there. */
	list: ListField | null;
	name: string;
	icon: string;
	selectable: boolean;
	extraFields: number;
	/** How many rows there are beside it, itself among them, and which of them it is. */
	beside: number;
	at: number;
}

const named = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);

function linesOf(list: Row[], parent: Line | null): Line[] {
	return list.flatMap((row, at) => {
		const kind = parent === null ? 'collection' : 'field';
		const key = named(row[kind]);

		// What a place under another lists is read off the relations and the fields of the collection above it.
		const listed =
			parent !== null && key !== null && parent.collection !== null ? listField(items.schema(), parent.collection, key, named(row['collection'])) : null;

		const collection = parent === null ? (key !== null && items.exists(key) ? key : null) : (listed?.collection ?? null);

		const line: Line = {
			where: [...(parent?.where ?? []), at],
			depth: parent === null ? 0 : parent.depth + 1,
			row,
			kind,
			collection,
			list: listed,
			name:
				key === null ? 'Not chosen' : parent === null ? items.nameOf(key) : parent.collection !== null ? items.fieldName(parent.collection, key) : key,
			icon: parent === null ? (collection !== null ? items.iconOf(collection) : 'box') : 'subdirectory_arrow_right',
			selectable: row['selectable'] !== false,
			extraFields: Array.isArray(row['fields']) ? row['fields'].length : 0,
			beside: list.length,
			at,
		};

		return [line, ...linesOf(childrenOf(row), line)];
	});
}

const lines = computed(() => linesOf(rows.value, null));

/** A collection, as far as the store's is read here. One without a table is a folder of the navigation. */
interface Known {
	collection: string;
	name?: string | null;
	schema?: unknown;
	meta?: { singleton?: boolean | null } | null;
}

/** The collections which can be a place: those with a table and more than one item. */
const linkable = computed(() => (collections.collections as Known[]).filter((collection) => collection.schema && collection.meta?.singleton !== true));

/** The collections on offer for a place at the top: every one which is not a place there yet, and the one it is now. */
function collectionChoices(own: string | null): Choice[] {
	const taken = new Set(rows.value.map((row) => named(row['collection'])).filter((key) => key !== own));

	return linkable.value.filter(({ collection }) => !taken.has(collection)).map(({ collection, name }) => ({ text: name ?? collection, value: collection }));
}

/** What a row under a collection is, as the form of a place has it, or `null` where its field is not there. */
function idOf(collection: string | null, row: Row): string | null {
	const field = named(row['field']);
	const list = collection !== null && field !== null ? listField(items.schema(), collection, field, named(row['collection'])) : null;

	return list === null ? null : listId(list);
}

/**
 * The fields on offer under a collection: those which list items and are not a place there yet, and the one it is now.
 * A Many to Any field and a Builder (JSON) field are on offer once for each collection they list.
 */
function fieldChoices(collection: string | null, beside: Row[], own: string | null): Choice[] {
	if (collection === null) return [];

	const taken = new Set(beside.map((row) => idOf(collection, row)).filter((id) => id !== own));

	return listFields(items.schema(), collection)
		.filter((list) => !taken.has(listId(list)))
		.map((list) => ({ text: `${items.fieldName(collection, list.field)} → ${items.nameOf(list.collection)}`, value: listId(list) }));
}

/** Whether a field can still be added under a line. */
const roomUnder = (line: Line) => fieldChoices(line.collection, childrenOf(line.row), null).length > 0;

// ---------------------------------------------------------------------------------------------------------------
// Moving a row among the rows beside it

const treeElement = ref<{ $el?: HTMLElement } | null>(null);
const lineElements = () => [...(treeElement.value?.$el?.querySelectorAll<HTMLElement>(':scope > .jro-line') ?? [])];

/** Whether a line is the row at `where`, or one under it. */
const under = (line: Line, where: readonly number[]) => where.every((at, depth) => line.where[depth] === at);

interface Drag {
	/** Where the rows are among which the row moves: the place above them. */
	parent: number[];
	from: number;
	to: number;
	/** How far the pointer has gone, in pixels. */
	shift: number;
	/** How far the rows it passes move to make room: the height of the row with all that is under it, and the gap after it. */
	room: number;
}

const drag = ref<Drag | null>(null);
// For one frame after a drop the rows do not glide: they are drawn anew where they landed, and have nowhere to come from.
const settling = ref(false);

// The rows beside the dragged one, itself among them, each with what is under it: where each begins, ends and has its middle.
let tops: number[] = [];
let bottoms: number[] = [];
let middles: number[] = [];
let startedAt = 0;

function startDrag(event: PointerEvent, line: Line) {
	if (event.button !== 0) return;

	const elements = lineElements();
	const parent = line.where.slice(0, -1);

	tops = [];
	bottoms = [];

	for (let at = 0; at < line.beside; at++) {
		const boxes = lines.value.flatMap((other, index) =>
			under(other, [...parent, at]) && elements[index] ? [elements[index].getBoundingClientRect()] : [],
		);
		if (boxes.length === 0) return;

		tops.push(boxes[0]!.top);
		bottoms.push(boxes.at(-1)!.bottom);
	}

	const { at } = line;
	const gap = tops[at + 1] !== undefined ? tops[at + 1]! - bottoms[at]! : at > 0 ? tops[at]! - bottoms[at - 1]! : 0;

	event.preventDefault();
	(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);

	middles = tops.map((top, index) => (top + bottoms[index]!) / 2);
	startedAt = event.clientY;
	drag.value = { parent, from: at, to: at, shift: 0, room: bottoms[at]! - tops[at]! + gap };
}

function moveDrag(event: PointerEvent) {
	const current = drag.value;
	if (current === null) return;

	// A row with rows under it is tall: it lands where its edge which leads, not its middle, has passed the middle of another.
	const shift = event.clientY - startedAt;
	const edge = (shift < 0 ? tops[current.from]! : bottoms[current.from]!) + shift;

	drag.value = { ...current, shift, to: landing(middles, current.from, edge) };
}

function endDrag(drop: boolean) {
	const current = drag.value;
	drag.value = null;

	if (!drop || current === null || current.to === current.from) return;

	settling.value = true;
	store(moveRow(rows.value, [...current.parent, current.from], current.to));
	requestAnimationFrame(() => requestAnimationFrame(() => (settling.value = false)));
}

function dragStyle(line: Line) {
	const current = drag.value;
	if (current === null || line.where.length <= current.parent.length || !under(line, current.parent)) return undefined;

	const at = line.where[current.parent.length]!;

	if (at === current.from) return { transform: `translateY(${current.shift}px)`, zIndex: 2, transition: 'none' };
	if (at > current.from && at <= current.to) return { transform: `translateY(${-current.room}px)` };
	if (at < current.from && at >= current.to) return { transform: `translateY(${current.room}px)` };
	return undefined;
}

// Where the row is which the keys just moved. Once the options have come back and the rows are drawn again, the
// handle there gets the focus, so the next press of a key moves the same row on.
let moved: string | null = null;

watch(
	lines,
	async () => {
		if (moved === null) return;

		const where = moved;
		moved = null;

		await nextTick();
		lineElements()
			.find((element) => element.dataset['where'] === where)
			?.querySelector<HTMLElement>('.jro-handle')
			?.focus();
	},
	{ flush: 'post' },
);

/** The arrow keys on a handle move its row one place among the rows beside it. */
function nudge(line: Line, by: number) {
	const to = line.at + by;
	if (to < 0 || to >= line.beside) return;

	moved = [...line.where.slice(0, -1), to].join('.');
	store(moveRow(rows.value, line.where, to));
}

// ---------------------------------------------------------------------------------------------------------------
// The drawer of one place

interface Editing {
	kind: 'collection' | 'field';
	/** Where the place is, or `null` for one which is being added. */
	where: Where | null;
	/** Where the place above it is: nowhere for a collection. */
	under: Where;
	/** The row as stored, or an empty one. */
	row: Row;
	initial: Record<string, unknown>;
}

const editing = ref<Editing | null>(null);
const draft = ref<Record<string, unknown>>({});
const open = ref(false);
const errors = ref<Record<string, unknown>[]>([]);

function edit(next: Editing) {
	editing.value = next;
	draft.value = {};
	errors.value = [];
	open.value = true;
}

/** A place under another is one choice in its form: its field and the collection of what that lists. */
function formOf(line: Line): Record<string, unknown> {
	if (line.kind === 'collection') return placeToForm(line.row);

	const { collection: _, ...form } = placeToForm(line.row);
	return { ...form, field: line.list === null ? undefined : listId(line.list) };
}

const editLine = (line: Line) => edit({ kind: line.kind, where: line.where, under: line.where.slice(0, -1), row: line.row, initial: formOf(line) });
const addCollection = () => edit({ kind: 'collection', where: null, under: [], row: {}, initial: {} });
const addField = (line: Line) => edit({ kind: 'field', where: null, under: line.where, row: {}, initial: {} });

const merged = computed(() => ({ ...(editing.value?.initial ?? {}), ...draft.value }));

/** The collection above the place which is edited, for a place under another. */
const above = computed(() => {
	const current = editing.value;
	if (current === null || current.kind === 'collection') return null;

	return lines.value.find((line) => line.where.join() === current.under.join())?.collection ?? null;
});

/** The field which the form of a place under another has chosen now. */
const chosen = computed(() => {
	const current = editing.value;
	if (current === null || current.kind === 'collection' || above.value === null) return null;

	const id = named(merged.value['field']);
	return listFields(items.schema(), above.value).find((list) => listId(list) === id) ?? null;
});

/** The collection of the items which are picked at the place, as the form has it now. */
const picked = computed(() => {
	const current = editing.value;
	if (current === null) return null;
	if (current.kind === 'field') return chosen.value?.collection ?? null;

	const key = named(merged.value['collection']);
	return key !== null && items.exists(key) ? key : null;
});

const formFields = computed(() => {
	const current = editing.value;
	if (current === null) return [];

	const beside = current.kind === 'collection' ? [] : childrenOf(rowAt(rows.value, current.under) ?? {});
	const choices =
		current.kind === 'collection' ? collectionChoices(named(current.row['collection'])) : fieldChoices(above.value, beside, idOf(above.value, current.row));

	// With places under it, what a place is cannot be changed: they are fields of what it is now.
	return placeFields(current.kind, choices, picked.value, childrenOf(current.row).length > 0);
});

/** Another collection or field has other fields: a template and a filter made for the last one do not carry over. */
function onDraft(next: Record<string, unknown> | null) {
	const current = editing.value;
	const before = current ? merged.value[current.kind] : undefined;

	draft.value = next ?? {};

	if (current && before !== undefined && before !== null && draft.value[current.kind] !== undefined && draft.value[current.kind] !== before) {
		draft.value = { ...draft.value, template: null, filter: null };
	}
}

function confirm() {
	const current = editing.value;
	if (current === null) return;

	if (named(merged.value[current.kind]) === null || (current.kind === 'field' && chosen.value === null)) {
		errors.value = [{ code: 'FAILED_VALIDATION', field: current.kind, type: 'nnull' }];
		return;
	}

	// A place under another stores its field, and the collection of the items which that lists.
	const form = chosen.value === null ? merged.value : { ...merged.value, field: chosen.value.field, collection: chosen.value.collection };
	const row = placeFromForm(form, current.row);

	store(current.where === null ? addRow(rows.value, current.under, row) : setRow(rows.value, current.where, row));
	open.value = false;
}

/** The drawer of a place under another is named after the items which are picked there, once its field is chosen. */
const title = computed(() => {
	if (editing.value?.kind !== 'field') return 'Collection';
	return picked.value === null ? 'Field' : items.nameOf(picked.value);
});

// ---------------------------------------------------------------------------------------------------------------
// The other options

/** Prefix offers the extra fields of every place, as they are right now. */
const extraFields = computed(() => fieldsOfAll(readOptions(props.value, items.schema()).places));

const fields = computed(() => optionFields(extraFields.value));
const form = computed(() => toForm(props.value));
</script>

<template>
	<div class="json-relations-options">
		<div class="jro-collections">
			<div class="type-label jro-label">
				Collections
				<v-icon class="jro-required" sup name="star" filled />
			</div>

			<v-notice v-if="lines.length === 0">Add the collections whose items the field links to.</v-notice>

			<v-list v-else ref="treeElement" class="jro-tree" :class="{ 'jro-dragging': drag !== null, 'jro-settling': settling }">
				<v-list-item
					v-for="line in lines"
					:key="line.where.join('.')"
					block
					clickable
					class="jro-line"
					:class="{ 'jro-broken': line.collection === null, 'jro-lifted': drag !== null && dragStyle(line)?.zIndex === 2 }"
					:style="[{ marginInlineStart: `${line.depth * 28}px`, inlineSize: `calc(100% - ${line.depth * 28}px)` }, dragStyle(line)]"
					:data-depth="line.depth"
					:data-where="line.where.join('.')"
					@click="editLine(line)"
				>
					<span
						class="jro-handle"
						role="button"
						tabindex="0"
						aria-label="Reorder: drag, or use the arrow keys"
						@click.stop
						@pointerdown="startDrag($event, line)"
						@pointermove="moveDrag"
						@pointerup="endDrag(true)"
						@pointercancel="endDrag(false)"
						@lostpointercapture="endDrag(false)"
						@keydown.up.prevent.stop="nudge(line, -1)"
						@keydown.down.prevent.stop="nudge(line, 1)"
					>
						<v-icon name="drag_handle" />
					</span>

					<v-list-item-icon class="jro-icon"><v-icon :name="line.icon" /></v-list-item-icon>

					<span class="jro-name">{{ line.name }}</span>
					<span v-if="line.kind === 'field' && line.collection" class="jro-detail">{{ items.nameOf(line.collection) }}</span>
					<span v-if="!line.selectable" class="jro-detail jro-step">not selectable</span>
					<span v-if="line.extraFields > 0" class="jro-detail">{{
						line.extraFields === 1 ? '1 extra field' : `${line.extraFields} extra fields`
					}}</span>

					<v-icon
						v-if="line.collection === null"
						v-tooltip="line.kind === 'collection' ? 'The project has no such collection.' : 'The place above has no such field which lists items.'"
						name="warning"
						class="jro-warning"
					/>

					<span class="jro-spacer" />

					<span class="jro-actions" @click.stop>
						<v-icon
							v-tooltip="roomUnder(line) ? 'Add a field under it' : 'No further field of it lists items'"
							name="add"
							clickable
							:disabled="!roomUnder(line)"
							class="jro-add-field"
							@click="addField(line)"
						/>

						<v-icon
							v-tooltip="text('remove_item', 'Remove Item')"
							name="close"
							clickable
							class="jro-remove"
							@click="store(removeRow(rows, line.where))"
						/>
					</span>
				</v-list-item>
			</v-list>

			<v-button class="jro-add" @click="addCollection">Add Collection</v-button>

			<small class="type-note jro-note">
				A collection whose items can be linked. With the plus, a field of it which lists items goes under it: an item is then picked first, and items of
				that field after it. A Many to Any field and a Builder (JSON) field go there once for each collection they list.
			</small>
		</div>

		<v-form :fields="fields" :model-value="form" primary-key="+" @update:model-value="emit('input', fromForm($event ?? {}, value))" />

		<v-drawer
			v-model="open"
			:title="title"
			:icon="editing?.kind === 'field' ? 'subdirectory_arrow_right' : 'box'"
			persistent
			@cancel="open = false"
			@apply="confirm"
		>
			<template #actions>
				<v-button v-tooltip.bottom="text('save', 'Save')" icon rounded small class="jro-confirm" @click="confirm">
					<v-icon name="check" small />
				</v-button>
			</template>

			<div v-if="editing" class="jro-drawer">
				<v-form
					:model-value="draft"
					:initial-values="editing.initial"
					:fields="formFields"
					primary-key="+"
					:validation-errors="errors"
					@update:model-value="onDraft"
				/>
			</div>
		</v-drawer>
	</div>
</template>

<style scoped>
.json-relations-options {
	display: flex;
	flex-direction: column;
	gap: var(--theme--form--row-gap);
}

.jro-label {
	margin-block-end: 8px;
}

.jro-required {
	color: var(--theme--primary);
}

.jro-tree {
	--v-list-padding: 0;
}

.jro-line {
	position: relative;
	transition: transform var(--fast) var(--transition);
}

.jro-settling .jro-line {
	transition: none;
}

.jro-lifted {
	box-shadow: var(--theme--form--field--input--box-shadow-focus, 0 0 0 2px var(--theme--primary-subdued));
}

.jro-dragging {
	user-select: none;
}

.jro-handle {
	display: inline-flex;
	margin-inline-end: 8px;
	color: var(--theme--foreground-subdued);
	border-radius: var(--theme--border-radius);
	cursor: grab;
	touch-action: none;
}

.jro-handle:hover,
.jro-handle:focus-visible {
	color: var(--theme--foreground);
}

.jro-handle:focus-visible {
	outline: 2px solid var(--theme--primary);
	outline-offset: 2px;
}

.jro-dragging .jro-handle {
	cursor: grabbing;
}

.jro-line .jro-icon {
	margin-inline-end: 7px;
}

.jro-name {
	flex: none;
}

.jro-detail {
	flex: 0 1 auto;
	min-inline-size: 0;
	margin-inline-start: 12px;
	overflow: hidden;
	color: var(--theme--foreground-subdued);
	white-space: nowrap;
	text-overflow: ellipsis;
}

.jro-broken .jro-name {
	color: var(--theme--foreground-subdued);
}

.jro-warning {
	margin-inline-start: 8px;
	color: var(--theme--warning);
}

.jro-spacer {
	flex: 1 1 0;
}

.jro-actions {
	display: inline-flex;
	flex: none;
	gap: 8px;
	align-items: center;
	margin-inline-start: 8px;
	color: var(--theme--foreground-subdued);
}

.jro-actions .v-icon:not(.has-click) {
	opacity: 0.35;
}

.jro-actions .v-icon.has-click:hover {
	color: var(--theme--foreground);
}

.jro-add {
	margin-block-start: 8px;
}

.jro-note {
	display: block;
	max-inline-size: 520px;
	margin-block-start: 4px;
}

.jro-drawer {
	padding: var(--content-padding);
	padding-block-end: var(--content-padding-bottom);
}

@media (forced-colors: active) {
	.jro-lifted {
		outline: 2px solid Highlight;
	}

	.jro-handle:focus-visible {
		outline-color: Highlight;
	}
}
</style>
