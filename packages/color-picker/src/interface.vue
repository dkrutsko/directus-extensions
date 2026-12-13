<script setup lang="ts">
// The field: a box like a stock input with the colour at its start and the hex colour as text, which can be typed.
// A click on the colour opens the picker in a dialog. Nothing reaches the field until Select is pressed, so Cancel
// and Escape leave it as it was.
//
// Notes on the styles, which have no comments of their own (the build would ship them):
// - The card is wider than the app's dialogs, which are made for a sentence and two buttons: `max-inline-size` is
//   lifted, and the width is the picker's or the window's, whichever is less.
// - The colour of the field reaches the page through a style binding, as numbers only. The checks behind a colour
//   which is not solid are made of two theme tokens.
import { computed, nextTick, ref } from 'vue';
import { parseHex, parseRgbFunction, toCss, type Rgba } from './color';
import { useAppText } from './i18n';
import { readOptions } from './options';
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
	}>(),
	{ disabled: false, nonEditable: false, loading: false, opacity: false },
);

const emit = defineEmits<{ input: [value: string | null] }>();

const appText = useAppText();

const root = ref<HTMLElement | null>(null);
const card = ref<HTMLElement | null>(null);

const settings = computed(() => readOptions({ opacity: props.opacity, presets: props.presets, mode: props.mode }));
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
				<button type="button" class="cp-open" aria-label="Open the color picker" aria-haspopup="dialog" :disabled="inert" @click="open">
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
			<v-card class="cp-card">
				<v-card-title>Pick a color</v-card-title>
				<v-card-text>
					<div ref="card">
						<Picker
							v-model="draft"
							v-model:old="old"
							:opacity="settings.opacity"
							:presets="presets"
							:start-mode="lastMode ?? settings.mode"
							@mode="lastMode = $event"
						/>
					</div>
				</v-card-text>
				<v-card-actions>
					<v-button secondary class="cp-cancel" @click="cancel">{{ appText('cancel', 'Cancel') }}</v-button>
					<v-button class="cp-select" @click="select">Select</v-button>
				</v-card-actions>
			</v-card>
		</v-dialog>
	</div>
</template>

<style scoped>
.cp-open {
	display: block;
	inline-size: 28px;
	block-size: 28px;
	margin: 0;
	padding: 0;
	overflow: hidden;
	border: var(--theme--border-width) solid var(--theme--form--field--input--border-color);
	border-radius: 50%;
	background: conic-gradient(
			var(--theme--background-accent) 25%,
			var(--theme--background) 0 50%,
			var(--theme--background-accent) 0 75%,
			var(--theme--background) 0
		)
		0 0 / 10px 10px;
	cursor: pointer;
	forced-color-adjust: none;
}

.cp-open:hover:not(:disabled) {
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
	inline-size: min(42rem, calc(100vw - 2.25rem));
	max-inline-size: none;
}

@media (forced-colors: active) {
	.cp-open:focus-visible {
		outline-color: Highlight;
	}
}
</style>
