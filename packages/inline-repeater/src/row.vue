<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { panelId, toggleId } from './dom';
import type { SubField } from './fields';
import { provideNestedReport } from './nested-validation';
import type { NestedError, Words } from './required';
import { NEW_ITEM, type Row } from './rows';
import type { TextOf } from './texts';

/**
 * One row of the Inline Repeater: a box with a header and, while the row is
 * open, the form of its sub-fields.
 *
 * The header holds, side by side and never inside one another: the drag
 * handle, the toggle button with the chevron and the summary, a mark when a
 * required value is missing, the menu and the remove button. Each button is
 * named with the summary of the row.
 *
 * The row owns nothing: what is open, the order and the value belong to the
 * list (interface.vue), and every action is reported to it. It is a component
 * of its own because of the nested-validation context below, which Vue can
 * only provide per component.
 */
const props = defineProps<{
	/** The identity of the row, unique in the page. The ids of its elements are made from it. */
	rowKey: string;
	/** The stored element: a row object, or whatever else the list holds at this place. */
	item: unknown;
	/** What the summary is drawn from: the row over the default values of its sub-fields (see `RowView` in fields.ts). An element which is no row has none. */
	values: Row | undefined;
	/** The summary as text, which names the buttons of the row. Empty where the row has none. */
	summary: string;
	/** What the row lacks of its required sub-fields, as text. Empty when nothing is missing. */
	missing: string;
	/** The place of the row on screen, from 1. */
	position: number;
	fields: SubField[];
	template: string;
	open: boolean;
	/** Counts up when the form has to be drawn anew from the row (see `redrawn` in interface.vue). */
	redraws: number;
	/** The field can be changed: there are a menu and a remove button. */
	editable: boolean;
	/** Rows are ordered by hand: there are a handle and the two move actions. */
	movable: boolean;
	first: boolean;
	last: boolean;
	canDuplicate: boolean;
	/** Removing asks first, which the icon of the remove button says. */
	confirmRemove: boolean;
	disabled: boolean;
	nonEditable: boolean;
	direction?: string | undefined;
	words: Words;
	/** The texts of the interface in the language of the user. */
	text: TextOf;
	/** The row is the one being dragged. */
	dragged: boolean;
	/** Another row is being dragged, and this one slides aside when it is in the way. */
	sliding: boolean;
	/** How far the row is pushed aside for the dragged row, in pixels. */
	shift: number;
}>();

const emit = defineEmits<{
	toggle: [];
	update: [emitted: unknown];
	remove: [];
	duplicate: [];
	move: [by: -1 | 1, from: 'toggle' | 'menu'];
	go: [to: 'previous' | 'next' | 'first' | 'last'];
	grab: [event: PointerEvent];
	nested: [fieldKey: string, errors: NestedError[]];
}>();

/** Only a row object has a form. Anything else in the list is shown, can be moved and removed, and is left as it is. */
const openable = computed(() => props.values !== undefined);

const label = computed(() => props.summary || props.words.row(props.position));

/** The summary can be empty, and then the toggle needs a name of its own. */
const unnamed = computed(() => props.summary === '');

// A row which is open shows what is missing in its form, by the asterisk and
// the empty input. A closed row says it in its header.
const lacks = computed(() => (props.editable && !props.open ? props.missing : ''));
const missingLabel = computed(() => props.text('missing', { fields: lacks.value }));

// A field inside this row which reports errors of its own (a repeater in a
// repeater) reports them to the row, which hands them to the list.
provideNestedReport((fieldKey, errors) => emit('nested', fieldKey, errors));

const menuButton = ref<HTMLButtonElement | null>(null);
const menu = ref<{ activate: () => void } | null>(null);

/**
 * Whether the menu of the row was asked for yet. Until then its button stands
 * alone, and the app's menu is drawn behind it with the first click: a list of
 * many rows would otherwise hold a menu for every row, with all the app hangs
 * on one, though hardly any is ever opened.
 */
const menuUsed = ref(false);

function openMenu(event: MouseEvent) {
	const button = event.currentTarget as HTMLElement;
	const focused = button === button.ownerDocument.activeElement;

	menuUsed.value = true;

	// The button is now the one inside the menu. It opens once this click is over, which would else close it again.
	nextTick(() => {
		if (focused) menuButton.value?.focus();
		setTimeout(() => menu.value?.activate(), 0);
	});
}

// The menu is told not to hand the focus back when it closes: its way of
// doing so comes a moment later and would take the focus away from where an
// action of the menu has just put it. So it is handed back here, at once, and
// an action which moves the focus does so afterwards.
//
// A click elsewhere in the page closes the menu too, with the click itself
// (app/src/components/v-menu.vue:481-486 in Directus 11.17.4), and by then
// the press of the button has put the focus where it went: into another
// input, say. There it stays. The focus is only handed back while it is still
// in the menu, or nowhere, which is where a click on something that takes no
// focus leaves it.
function onMenu(active: boolean) {
	const button = menuButton.value;
	if (active || !button) return;

	const focused = button.ownerDocument.activeElement;
	if (!focused || focused === button.ownerDocument.body || focused.closest('#menu-outlet')) button.focus();
}

function onKey(event: KeyboardEvent) {
	if (event.ctrlKey || event.metaKey || event.shiftKey) return;

	if (event.altKey) {
		if (!props.movable || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
		event.preventDefault();
		emit('move', event.key === 'ArrowUp' ? -1 : 1, 'toggle');
		return;
	}

	const to = ({ ArrowUp: 'previous', ArrowDown: 'next', Home: 'first', End: 'last' } as const)[event.key];
	if (!to) return;

	event.preventDefault();
	emit('go', to);
}
</script>

<template>
	<div
		class="ir-row"
		:class="{ 'ir-open': open && openable, 'ir-dragged': dragged, 'ir-sliding': sliding }"
		:data-row="rowKey"
		:style="shift !== 0 ? { transform: `translateY(${shift}px)` } : undefined"
	>
		<div class="ir-header">
			<span v-if="movable" class="ir-handle" aria-hidden="true" @pointerdown="emit('grab', $event)">
				<v-icon name="drag_handle" />
			</span>

			<button
				v-if="openable"
				:id="toggleId(rowKey)"
				class="ir-toggle"
				type="button"
				:aria-expanded="open"
				:aria-controls="open ? panelId(rowKey) : undefined"
				:aria-label="unnamed ? label : undefined"
				@click="emit('toggle')"
				@keydown="onKey"
			>
				<v-icon class="ir-chevron" name="chevron_right" aria-hidden="true" />
				<render-template class="ir-summary" :fields="fields" :item="values" :template="template" :direction="direction" />
			</button>

			<div v-else class="ir-toggle ir-fixed">
				<value-null />
			</div>

			<span v-if="lacks" v-tooltip="missingLabel" class="ir-mark" role="img" :aria-label="missingLabel">
				<v-icon name="error" small />
			</span>

			<template v-if="editable">
				<v-menu v-if="menuUsed" ref="menu" placement="bottom-end" show-arrow no-focus-return @update:model-value="onMenu">
					<template #activator="{ toggle: toggleMenu, active }">
						<button
							ref="menuButton"
							class="ir-action ir-more"
							type="button"
							aria-haspopup="menu"
							:aria-expanded="active"
							:aria-label="text('actions', { row: label })"
							@click="toggleMenu"
						>
							<v-icon name="more_vert" />
						</button>
					</template>

					<v-list>
						<v-list-item clickable :disabled="!canDuplicate || !openable" @click="emit('duplicate')">
							<v-list-item-icon><v-icon name="content_copy" /></v-list-item-icon>
							<v-list-item-content>{{ text('duplicate') }}</v-list-item-content>
						</v-list-item>

						<template v-if="movable">
							<v-list-item clickable :disabled="first" @click="emit('move', -1, 'menu')">
								<v-list-item-icon><v-icon name="arrow_upward" /></v-list-item-icon>
								<v-list-item-content>{{ text('move_up') }}</v-list-item-content>
							</v-list-item>

							<v-list-item clickable :disabled="last" @click="emit('move', 1, 'menu')">
								<v-list-item-icon><v-icon name="arrow_downward" /></v-list-item-icon>
								<v-list-item-content>{{ text('move_down') }}</v-list-item-content>
							</v-list-item>
						</template>
					</v-list>
				</v-menu>

				<button
					v-else
					class="ir-action ir-more"
					type="button"
					aria-haspopup="menu"
					aria-expanded="false"
					:aria-label="text('actions', { row: label })"
					@click="openMenu"
				>
					<v-icon name="more_vert" />
				</button>

				<button
					v-tooltip="text('remove')"
					class="ir-action ir-remove"
					type="button"
					:aria-label="text('remove_row', { row: label })"
					@click="emit('remove')"
				>
					<v-icon :name="confirmRemove ? 'delete' : 'close'" />
				</button>
			</template>
		</div>

		<Transition name="ir-expand">
			<div v-if="open && openable" :id="panelId(rowKey)" class="ir-panel" role="region" :aria-labelledby="toggleId(rowKey)">
				<div class="ir-clip">
					<div class="ir-form">
						<v-form
							:key="redraws"
							:fields="fields"
							:model-value="item"
							:initial-values="item"
							:disabled="disabled"
							:non-editable="nonEditable"
							:direction="direction"
							:primary-key="NEW_ITEM"
							@update:model-value="emit('update', $event)"
						/>
					</div>
				</div>
			</div>
		</Transition>
	</div>
</template>

<!--
	Why the styles below are as they are. The notes stand here and not in the style block, because the build ships
	that block as it is written, comments and all.

	.ir-row
		The box is the stock Repeater's row in everything but its content: border, radius and background from the
		tokens of the form inputs, and at least as tall as one (app/src/components/v-list-item.vue:279-298 in
		Directus 11.17.4), so it matches the fields around it in every theme.

	.ir-handle, touch-action
		A finger which drags the handle must not scroll the page instead. A finger anywhere else on a row does.

	.ir-toggle
		It fills the header between the handle and the buttons at its end, and may shrink below its text, which
		is then cut by the summary. The app's focus ring is turned inwards, as on the stock block controls.

	.ir-chevron
		Closed, it points to the end of the line, whichever way the line runs. Open, it points down. The rule for
		an open row goes through `> .ir-header`: a row inside the form of this one has a chevron of its own.

	.ir-summary
		The stock template renderer, which cuts its text at the end of the line. It is a block of its own in the
		button, not a row of flex items, so the spaces of the template stay. Whatever a display draws in it
		cannot be clicked: a click anywhere on it is a click on the toggle.

	.ir-panel, .ir-clip, .ir-expand-*
		Opening and closing: the panel is a grid of one row which grows from 0 to the height of its content, so
		no height has to be measured. Its content is cut only while it moves: afterwards a focus ring at the
		edge of the form must not be.

	.ir-sliding
		A row which makes room for the dragged one slides there. The class is gone with the drop, so nothing
		slides back then.

	.ir-dragged
		The dragged row follows the pointer above the others. Its transform is set by the list. The pointer is
		over it all the while, so its rule is as strong as the one for a row under the pointer and comes later.

	forced-colors
		Under a contrast theme of the system the browser takes the shadow and the colour of the border away, which
		are what lifts the dragged row off the others. There its border is `Highlight`, and twice as wide inside
		the box, so nothing moves.
-->
<style scoped>
.ir-row {
	position: relative;
	color: var(--theme--form--field--input--foreground);
	background-color: var(--theme--form--field--input--background);
	border: var(--theme--border-width) solid var(--theme--form--field--input--border-color);
	border-radius: var(--theme--border-radius);
	transition: border-color var(--fast, 125ms) var(--transition, ease);
}

.ir-row:hover {
	border-color: var(--theme--form--field--input--border-color-hover);
}

.ir-header {
	display: flex;
	gap: 0.25rem;
	align-items: center;
	min-block-size: calc(var(--theme--form--field--input--height) - 2 * var(--theme--border-width));
	padding-inline: calc(var(--theme--form--field--input--padding) / 2);
}

.ir-handle {
	--v-icon-color: var(--theme--form--field--input--foreground-subdued);
	display: flex;
	flex: none;
	align-items: center;
	align-self: stretch;
	cursor: grab;
	touch-action: none;
	user-select: none;
}

.ir-handle:hover {
	--v-icon-color: var(--theme--form--field--input--foreground);
}

.ir-toggle {
	--focus-ring-offset: var(--focus-ring-offset-invert, -2px);
	display: flex;
	flex: 1;
	gap: 0.25rem;
	align-items: center;
	align-self: stretch;
	min-inline-size: 0;
	padding-inline: 0.25rem;
	color: inherit;
	text-align: start;
	border-radius: var(--theme--border-radius);
	cursor: pointer;
}

.ir-fixed {
	padding-inline-start: 0.5rem;
	cursor: default;
}

.ir-chevron {
	--v-icon-color: var(--theme--form--field--input--foreground-subdued);
	flex: none;
	transition: transform var(--fast, 125ms) var(--transition, ease);
}

[dir='rtl'] .ir-chevron {
	transform: scaleX(-1);
}

.ir-open > .ir-header .ir-chevron {
	transform: rotate(90deg);
}

.ir-summary {
	flex: 1;
	min-inline-size: 0;
	pointer-events: none;
}

.ir-mark {
	--v-icon-color: var(--theme--danger);
	display: flex;
	flex: none;
	align-items: center;
	margin-inline: 0.25rem;
}

.ir-action {
	--v-icon-color: var(--theme--form--field--input--foreground-subdued);
	display: flex;
	flex: none;
	align-items: center;
	justify-content: center;
	inline-size: 2rem;
	block-size: 2rem;
	border-radius: var(--theme--border-radius);
	cursor: pointer;
}

.ir-action:hover {
	--v-icon-color: var(--theme--form--field--input--foreground);
}

.ir-remove:hover {
	--v-icon-color: var(--theme--danger);
}

.ir-panel {
	display: grid;
	grid-template-rows: 1fr;
}

.ir-clip {
	min-block-size: 0;
}

.ir-form {
	padding: var(--theme--form--field--input--padding);
	border-block-start: var(--theme--border-width) solid var(--theme--border-color);
}

.ir-expand-enter-active,
.ir-expand-leave-active {
	transition: grid-template-rows var(--medium, 200ms) var(--transition, ease);
}

.ir-expand-enter-active > .ir-clip,
.ir-expand-leave-active > .ir-clip {
	overflow: hidden;
}

.ir-expand-enter-from,
.ir-expand-leave-to {
	grid-template-rows: 0fr;
}

.ir-sliding {
	transition: transform var(--fast, 125ms) var(--transition, ease);
}

.ir-row.ir-dragged {
	z-index: 2;
	border-color: var(--theme--primary);
	box-shadow: var(--theme--popover--menu--box-shadow);
	transition: none;
}

.ir-dragged > .ir-header .ir-handle {
	cursor: grabbing;
}

@media (forced-colors: active) {
	.ir-row.ir-dragged {
		border-color: Highlight;
		outline-color: Highlight;
		outline-style: solid;
		outline-width: var(--theme--border-width);
		outline-offset: calc(var(--theme--border-width) * -2);
	}
}

@media (prefers-reduced-motion: reduce) {
	.ir-row,
	.ir-chevron,
	.ir-sliding,
	.ir-expand-enter-active,
	.ir-expand-leave-active {
		transition: none;
	}
}
</style>
