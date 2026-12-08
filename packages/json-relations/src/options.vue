<script setup lang="ts">
import { useStores } from '@directus/extensions-sdk';
import { computed, ref } from 'vue';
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

			<v-list v-else class="jro-tree">
				<v-list-item
					v-for="line in lines"
					:key="line.where.join('.')"
					block
					clickable
					class="jro-line"
					:class="{ 'jro-broken': line.collection === null }"
					:style="{ marginInlineStart: `${line.depth * 28}px`, inlineSize: `calc(100% - ${line.depth * 28}px)` }"
					:data-depth="line.depth"
					@click="editLine(line)"
				>
					<v-list-item-icon><v-icon :name="line.icon" /></v-list-item-icon>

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
						<template v-if="line.beside > 1">
							<v-icon
								v-tooltip="'Move up'"
								name="arrow_upward"
								clickable
								:disabled="line.at === 0"
								class="jro-up"
								@click="store(moveRow(rows, line.where, -1))"
							/>
							<v-icon
								v-tooltip="'Move down'"
								name="arrow_downward"
								clickable
								:disabled="line.at === line.beside - 1"
								class="jro-down"
								@click="store(moveRow(rows, line.where, 1))"
							/>
						</template>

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
			:title="editing?.kind === 'field' ? 'Field' : 'Collection'"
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
</style>
