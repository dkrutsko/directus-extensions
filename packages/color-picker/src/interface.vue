<script setup lang="ts">
// The field: a box like a stock input with the colour at its start and the hex colour as text, which can be typed.
// A click on the colour opens the picker in a dialog. Nothing reaches the field until Select is pressed, so Cancel
// and Escape leave it as it was.
//
// The dialog is the app's, which puts its card in the middle of the window. Where the option asks for a place
// beside the field, the card is moved there (`place` in place.ts): it is measured once it is in the page, and
// again whenever the window, the card or the place of the field changes, as long as the dialog is open.
//
// Notes on the styles, which have no comments of their own (the build would ship them):
// - The card is wider than the app's dialogs, which are made for a sentence and two buttons: `max-inline-size` is
//   lifted. It is as wide as a field which takes the whole width of a form, so above or below such a field the
//   two end on one line: two columns of the form and the gap between them, which is how the app writes that width
//   itself (app/src/modules/users/routes/item.vue:540 in Directus 11.17.4). The width of a column is a variable
//   of the app and no token of the theme, so it has the app's value beside it. A window which is narrower has
//   the card as wide as itself, less the margin the app leaves a dialog.
// - The title of the card is a bar: the title at its start, and at its end the cross which every dialog of a
//   desktop has, which is Cancel. It stands a little nearer the top than the title of an app's dialog does, level
//   with the cross, with room above and below the two. The room below is in two parts: the dialog of the app
//   gives the title of its card 0.4375rem (app/src/components/v-dialog.vue:209-211), with a selector which wins
//   over one of ours, and the text under it adds the rest, to 1rem.
// - The colour of the field reaches the page through a style binding, as numbers only. The checks behind a colour
//   which is not solid are made of two theme tokens.
// - A card which is placed is taken out of the row of the dialog, which is as large as the window and starts at its
//   corner, so `left` and `top` are places in the window. They are not `inset-inline-start`: they are measured.
// - The colour in the box is a square with round corners of the size the stock Color interface draws its own,
//   and as near the edge, so the two look alike in one form. It has a border only where it has no colour or one
//   which is hard to tell from the box (`cp-faint`).
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { faintOn, parseHex, parseRgbFunction, toCss, type Rgb, type Rgba } from './color';
import { useAppText } from './i18n';
import { readOptions } from './options';
import { place, type Placed } from './place';
import { BLACK, fromHex, hexOf, picking, type Mode, type Picked } from './picker';
import Picker from './picker.vue';

defineOptions({ inheritAttrs: false });

const props = withDefaults(
	defineProps<{
		value: string | null;
		disabled?: boolean;
		nonEditable?: boolean;
		loading?: boolean;
		opacity?: boolean;
		presets?: unknown;
		mode?: unknown;
		input?: unknown;
		placement?: unknown;
	}>(),
	{ disabled: false, nonEditable: false, loading: false, opacity: false },
);

const emit = defineEmits<{ input: [value: string | null] }>();

const appText = useAppText();

const root = ref<HTMLElement | null>(null);
const card = ref<HTMLElement | null>(null);

const settings = computed(() =>
	readOptions({ opacity: props.opacity, presets: props.presets, mode: props.mode, input: props.input, placement: props.placement }),
);
const inert = computed(() => props.disabled || props.nonEditable || props.loading);

/** The presets with their names in the user's language, where a name is one of the app's translations. */
const presets = computed(() =>
	settings.value.presets.map((preset) => (preset.name.startsWith('$t:') ? { ...preset, name: appText(preset.name.slice(3), preset.name.slice(3)) } : preset)),
);

/**
 * The colour of a stored value. A hex colour is read as it is. Anything else is put to the browser, which knows
 * the names and functions of CSS and what a variable of the theme stands for where the field is.
 */
function colorOf(value: unknown): Rgba | null {
	const hex = parseHex(value);
	if (hex) return hex;

	const host = root.value;
	if (typeof value !== 'string' || value.trim() === '' || value.length > 200 || !host) return null;

	const probe = document.createElement('span');
	probe.style.color = value;
	if (probe.style.color === '') return null;

	probe.hidden = true;
	host.appendChild(probe);
	const computed = getComputedStyle(probe).color;
	probe.remove();

	return parseRgbFunction(computed);
}

const current = computed(() => colorOf(props.value));
const swatch = computed(() => (current.value ? toCss(current.value, current.value.a) : undefined));

/** Whether the colour in the box needs its border: there is none, or it is hard to tell from the box. */
const faint = computed(() => {
	const box = colorOf('var(--theme--form--field--input--background)');
	return !current.value || !box || faintOn(current.value, box);
});

// The text of the box: the stored value, or what is being typed until the box is left.
const typing = ref<string | null>(null);
const shown = computed(() => typing.value ?? props.value ?? '');

function store(value: string | null) {
	if (value !== props.value) emit('input', value);
}

function onType(text: string | null) {
	if (inert.value) return;

	typing.value = text ?? '';
	if (typing.value.trim() === '') return store(null);

	// A colour is taken once it is whole: three or six digits, and four or eight where the field takes an opacity.
	const picked = fromHex(typing.value, settings.value.opacity);
	const digits = typing.value.trim().replace(/^#/, '').length;

	if (picked && (settings.value.opacity || digits === 3 || digits === 6)) store(hexOf(picked, settings.value.opacity));
}

// The dialog and the colour which is picked in it.
const active = ref(false);
const draft = ref<Picked>(BLACK);
const old = ref<Picked | null>(null);
const lastMode = ref<Mode | null>(null);

/** The colour of the card of the dialog, which is read once the card is there. */
const ground = ref<Rgb | null>(null);

/** Where the card of the dialog is: beside the field, or `null` for the middle of the window. */
const spot = ref<Placed | null>(null);
const spotStyle = computed(() => (spot.value ? { left: `${spot.value.x}px`, top: `${spot.value.y}px` } : undefined));

/** Measures the field, the card and the window, and puts the card where the option wants it. */
function settle() {
	const host = root.value;
	const dialog = card.value?.closest<HTMLElement>('.cp-card');
	const frame = dialog?.parentElement;
	if (!active.value || !host || !dialog || !frame) return;

	const { x, y, width, height } = host.getBoundingClientRect();

	// The size of the card is the one it is laid out with: the dialog slides in, and its rectangle slides along.
	const next = place({
		anchor: { x, y, width, height },
		box: { width: dialog.offsetWidth, height: dialog.offsetHeight },
		viewport: { width: frame.clientWidth, height: frame.clientHeight },
		placement: settings.value.placement,
		direction: getComputedStyle(host).direction === 'rtl' ? 'rtl' : 'ltr',
	});

	const now = spot.value;
	if (next?.x !== now?.x || next?.y !== now?.y || next?.side !== now?.side) spot.value = next;
}

let sizes: ResizeObserver | null = null;

function follow() {
	const dialog = card.value?.closest('.cp-card');
	if (sizes || !dialog) return;

	window.addEventListener('resize', settle);
	document.addEventListener('scroll', settle, { capture: true, passive: true });

	if (typeof ResizeObserver === 'function') {
		sizes = new ResizeObserver(settle);
		sizes.observe(dialog);
	}
}

function unfollow() {
	window.removeEventListener('resize', settle);
	document.removeEventListener('scroll', settle, { capture: true });
	sizes?.disconnect();
	sizes = null;
}

watch(active, (now) => now || unfollow());
watch(() => settings.value.placement, settle);
onBeforeUnmount(unfollow);

async function open() {
	if (inert.value || active.value) return;

	const color = current.value;

	draft.value = color ? picking(color, settings.value.opacity) : { ...BLACK };
	old.value = color ? draft.value : null;
	typing.value = null;
	active.value = true;

	// The dialog takes no focus of its own; the plane is where the arrow keys do the most.
	await nextTick();
	await nextTick();

	// Before the dialog is drawn for the first time: it opens where it belongs.
	settle();
	follow();

	const dialog = card.value?.closest('.cp-card');
	const shade = dialog ? parseRgbFunction(getComputedStyle(dialog).backgroundColor) : null;

	ground.value = shade && shade.a >= 1 ? shade : null;
	card.value?.querySelector<HTMLElement>('.cp-plane')?.focus({ preventScroll: true });
}

function cancel() {
	active.value = false;
}

function select() {
	if (!active.value) return;

	active.value = false;
	store(hexOf(draft.value, settings.value.opacity));
}

function clear() {
	if (inert.value) return;

	typing.value = null;
	store(null);
}
</script>

<template>
	<div ref="root" class="color-picker" :class="{ 'cp-empty': !current }">
		<v-input
			class="cp-input"
			:model-value="shown"
			:disabled="disabled"
			:non-editable="nonEditable"
			:placeholder="appText('interfaces.select-color.placeholder', 'Choose a color...')"
			autocomplete="off"
			spellcheck="false"
			maxlength="200"
			@update:model-value="onType"
			@blur="typing = null"
		>
			<template #prepend>
				<button
					type="button"
					class="cp-open"
					:class="{ 'cp-faint': faint }"
					aria-label="Open the color picker"
					aria-haspopup="dialog"
					:disabled="inert"
					@click="open"
				>
					<span class="cp-open-color" :style="{ backgroundColor: swatch }"></span>
				</button>
			</template>

			<template #append>
				<div class="cp-icons">
					<v-icon v-if="value !== null && !inert" v-tooltip="appText('clear_value', 'Clear value')" name="close" clickable class="cp-clear-value" @click="clear" />
					<v-icon v-else name="palette" :clickable="!inert" class="cp-palette" @click="open" />
				</div>
			</template>
		</v-input>

		<v-dialog :model-value="active" persistent @esc="cancel" @apply="select">
			<v-card class="cp-card" :class="{ 'cp-placed': spot }" :style="spotStyle" :data-side="spot?.side ?? 'center'">
				<v-card-title class="cp-title">
					<span>Pick a color</span>
					<v-icon
						v-tooltip="appText('cancel', 'Cancel')"
						name="close"
						clickable
						class="cp-close"
						:aria-label="appText('cancel', 'Cancel')"
						@click="cancel"
					/>
				</v-card-title>
				<v-card-text class="cp-text">
					<div ref="card">
						<Picker
							v-model="draft"
							v-model:old="old"
							:opacity="settings.opacity"
							:presets="presets"
							:start-mode="lastMode ?? settings.mode"
							:ground="ground"
							:input="settings.input"
							@mode="lastMode = $event"
						>
							<template #actions>
								<v-button secondary class="cp-cancel" @click="cancel">{{ appText('cancel', 'Cancel') }}</v-button>
								<v-button class="cp-select" @click="select">Select</v-button>
							</template>
						</Picker>
					</div>
				</v-card-text>
			</v-card>
		</v-dialog>
	</div>
</template>

<style scoped>
.cp-open {
	display: block;
	box-sizing: border-box;
	inline-size: 36px;
	block-size: 36px;
	margin: 0;
	margin-inline-start: -7px;
	padding: 0;
	overflow: hidden;
	border: 0;
	border-radius: var(--theme--border-radius);
	background: conic-gradient(
			var(--theme--background-accent) 25%,
			var(--theme--background) 0 50%,
			var(--theme--background-accent) 0 75%,
			var(--theme--background) 0
		)
		0 0 / 12px 12px;
	cursor: pointer;
	forced-color-adjust: none;
}

.cp-open.cp-faint {
	border: var(--theme--border-width) solid var(--theme--form--field--input--border-color);
}

.cp-open.cp-faint:hover:not(:disabled) {
	border-color: var(--theme--form--field--input--border-color-hover);
}

.cp-open:focus-visible {
	outline: 2px solid var(--theme--primary);
	outline-offset: 2px;
}

.cp-open:disabled {
	cursor: default;
}

.cp-open-color {
	display: block;
	block-size: 100%;
}

.cp-icons {
	display: flex;
	align-items: center;
}

.cp-card.v-card {
	inline-size: min(calc(2 * var(--form-column-max-width, 21.375rem) + var(--theme--form--column-gap)), calc(100vw - 2.25rem));
	max-inline-size: none;
}

.cp-card .cp-title {
	flex-wrap: nowrap;
	justify-content: space-between;
	gap: 16px;
	margin-block-start: 0;
	padding-block-start: 1.25rem;
}

.cp-close {
	--v-icon-color: var(--theme--foreground-subdued);
	--v-icon-color-hover: var(--theme--foreground);

	flex: none;
}

.cp-card.cp-placed {
	position: absolute;
}

.cp-card .cp-text {
	padding-block: 0.5625rem var(--v-card-padding, 0.875rem);
}

@media (forced-colors: active) {
	.cp-open:focus-visible {
		outline-color: Highlight;
	}
}
</style>
