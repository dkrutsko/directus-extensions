<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { confirmed, titleOf, triggerBody, type ConfirmField } from './core/flows';
import { isApple, opens } from './core/keys';
import { countText, drawn, firstOf, kept, layout, moved, RECENT_COMMANDS, rootSections, ROW_HEIGHT, spanOf, type Move, type Section } from './core/list';
import { recentCommands, recentItems, recentKeys, rememberCommand, rememberItem, storageKey, type Store as Storage } from './core/recents';
import { buildRows, copied, type GroupId, type Row } from './core/rows';
import { iconOr, itemPath, pageOf, projectUrl } from './core/urls';
import { findItems, readLabels, readProject, readRights, shapeOf, showError, signedIn, useHost, type Shape, type Store } from './host';
import { state } from './state';

/** A line of the list which can be chosen: a command, or an item which was found. */
type Entry = { key: string; kind: 'command'; row: Row } | { key: string; kind: 'item'; shape: Shape; id: string; item: Record<string, unknown> };

/** How long typing has to pause before the API is asked, in milliseconds. */
const PAUSE = 200;
/** How many items the root list and the search of a collection ask for. */
const ROOT_ITEMS = 5;
const SEARCH_ITEMS = 20;
/** From how many characters the root list also searches the collection in view. */
const ROOT_FROM = 2;
/** How far outside the visible part of the list rows are drawn, in pixels. */
const AROUND = 5 * ROW_HEIGHT;
/** The space above the first and under the last line of the list, in pixels. The styles of `.cp-lines` have the same. */
const SPACE_ABOVE = 4;
const SPACE_BELOW = 8;

const host = useHost();
const { t } = host;
const apple = isApple(typeof navigator === 'undefined' ? '' : navigator.platform);

const query = ref('');
/** The collection whose search is open, or `null` in the root list. */
const sub = ref<{ collection: string; name: string } | null>(null);
const highlight = ref<string | null>(null);
/** What the last request found, and for which view: `root`, or the collection of the search. */
const found = shallowRef<{ view: string; title: string; entries: Entry[]; failed: boolean } | null>(null);
const loading = ref(false);
const live = ref('');

const input = ref<HTMLInputElement | null>(null);
const list = ref<HTMLElement | null>(null);
const scrolled = ref(0);
const viewport = ref(400);

//----------------------------------------------------------------------------//
// What is listed                                                             //
//----------------------------------------------------------------------------//

const page = computed(() => pageOf(host.router.currentRoute.value.fullPath));

// The stores are only read while the palette is open: closed, it costs the app nothing.
const project = computed(() => (state.open ? readProject(host, page.value.collection) : null));
const rights = computed(() => readRights(host));
const labels = computed(() => readLabels(host));
const rows = computed(() => (project.value ? buildRows(project.value, rights.value, page.value, labels.value) : []));

/** The collection in view, when its items can be searched: one the user may read, which is not a singleton. */
const inView = computed(() => {
	const collection = project.value?.collections.find((entry) => entry.collection === page.value.collection);
	return collection && !collection.folder && !collection.singleton && rights.value.can(collection.collection, 'read') ? collection : null;
});

const titles = computed<Record<GroupId, string>>(() => ({
	context: 'Context',
	recent: t('recent', 'Recent'),
	collections: t('collections', 'Collections'),
	bookmarks: t('bookmarks', 'Bookmarks'),
	users: labels.value.usersGroup,
	files: labels.value.filesGroup,
	insights: labels.value.insights,
	settings: t('settings', 'Settings'),
	account: 'Account',
}));

/** The browser's storage, or `null` where the browser keeps it from the page. */
function storage(): Storage | null {
	try {
		return window.localStorage;
	} catch {
		return null;
	}
}

const base = () => host.router.options.history.base;
const memory = (list: 'recent-commands' | 'recent-items') => storageKey(list, projectUrl(window.location.origin, base()), signedIn(host)?.id ?? '');

/** The recent commands, read once at each opening. */
const recent = ref<string[]>([]);

const sections = computed<Section<Entry>[]>(() => {
	const items = found.value;
	const view = sub.value?.collection ?? 'root';
	const group = items && items.view === view && (items.entries.length > 0 || items.failed) ? [{ id: 'items', title: items.title, rows: items.entries, ...(items.failed ? { note: 'The search failed' } : {}) }] : [];
	if (sub.value) return group;

	const commands = rootSections(rows.value, recent.value, query.value, titles.value).map((section) => ({
		...section,
		rows: section.rows.map(({ key, row }): Entry => ({ key, kind: 'command', row })),
	}));

	// The items of the collection in view come after every group of commands, so their arrival moves no command.
	return [...commands, ...group];
});

const placed = computed(() => layout(sections.value));
const visible = computed(() => drawn(placed.value.placed, scrolled.value - AROUND, scrolled.value + viewport.value + AROUND));

/** The one line the panel shows in place of a list without rows. */
const empty = computed(() => {
	if (sections.value.length > 0) return '';
	if (loading.value) return 'Searching…';
	if (!sub.value) return 'Nothing matches';
	return query.value.trim() === '' ? `Type to search ${sub.value.name}` : 'Nothing found';
});

const placeholder = computed(() => (sub.value ? `Search ${sub.value.name}…` : 'Type a command or search…'));
const optionId = (position: number) => `command-palette-option-${position}`;

const active = computed(() => {
	for (const group of placed.value.placed) for (const row of group.rows) if (row.entry.key === highlight.value) return row;
	return null;
});

function nameOf(entry: Entry): string {
	return entry.kind === 'command' ? entry.row.name : entry.id;
}

function iconOf(entry: Entry): string {
	if (entry.kind === 'command') return entry.row.icon;
	return iconOr(host.collections.getCollection(entry.shape.collection)?.meta?.icon, 'box');
}

//----------------------------------------------------------------------------//
// The highlight                                                              //
//----------------------------------------------------------------------------//

/** Scrolls the list so that the highlighted row is in view. The rows near it are drawn in the same pass. */
function reveal() {
	const element = list.value;
	const span = spanOf(placed.value.placed, highlight.value);
	if (!element || !span) return;

	// The first line brings the space above it into view, the last one the space under it.
	const top = span.top === 0 ? 0 : span.top + SPACE_ABOVE;
	const bottom = span.bottom + SPACE_ABOVE + (span.bottom === placed.value.height ? SPACE_BELOW : 0);

	if (top < element.scrollTop) element.scrollTop = top;
	else if (bottom > element.scrollTop + element.clientHeight) element.scrollTop = bottom - element.clientHeight;
	scrolled.value = element.scrollTop;
}

function toTop() {
	highlight.value = firstOf(sections.value);
	scrolled.value = 0;
	if (list.value) list.value.scrollTop = 0;
}

function move(to: Move) {
	highlight.value = moved(sections.value, highlight.value, to);
	reveal();
}

// When the list changes under the highlight (found items arrive, a store reloads), the highlight stays on its row.
watch(sections, (now) => {
	highlight.value = kept(now, highlight.value);
	void nextTick(reveal);
});

//----------------------------------------------------------------------------//
// Searching items                                                            //
//----------------------------------------------------------------------------//

let timer: ReturnType<typeof setTimeout> | undefined;
let request: AbortController | null = null;
/** Counts the searches, so an answer which comes late is recognised and dropped. */
let latest = 0;

function cancel() {
	clearTimeout(timer);
	request?.abort();
	request = null;
	latest++;
	loading.value = false;
}

/**
 * Asks the API for what the view shows besides commands, once typing has paused. Every call drops the request before
 * it. The root list searches the collection in view from two characters; a collection's search asks from the first
 * character, and for the items opened from it before while nothing is typed.
 */
function search() {
	cancel();

	const typed = query.value.trim();
	const view = sub.value?.collection ?? 'root';
	const collection = sub.value?.collection ?? inView.value?.collection;
	const without = collection === page.value.collection ? page.value.key : null;
	let ask: { search?: string; keys?: string[]; limit: number } | null = null;

	if (sub.value && typed === '') {
		const keys = recentKeys(recentItems(storage(), memory('recent-items')), sub.value.collection, without);
		if (keys.length > 0) ask = { keys, limit: keys.length };
	} else if (sub.value) {
		ask = { search: typed, limit: SEARCH_ITEMS };
	} else if (collection && typed.length >= ROOT_FROM) {
		ask = { search: typed, limit: ROOT_ITEMS };
	}

	// What was found for the text before stays until the answer for this one is here, unless nothing is asked now.
	if (!ask || ask.keys || found.value?.view !== view) found.value = null;
	if (!ask || !collection) return;

	const mine = latest;
	const wanted = ask;
	const title = wanted.keys ? titles.value.recent : (sub.value?.name ?? inView.value?.name ?? collection);
	loading.value = true;

	timer = setTimeout(
		async () => {
			let entries: Entry[] = [];
			let failed = false;

			try {
				const shape = shapeOf(host, collection);
				request = new AbortController();
				const items = await findItems(host, shape, { ...wanted, without }, request.signal);

				const keyed = items
					.map((item) => ({ item, id: item[shape.primaryKey] }))
					.filter((entry): entry is { item: Record<string, unknown>; id: string | number } => typeof entry.id === 'string' || typeof entry.id === 'number')
					.map(({ item, id }) => ({ item, id: String(id) }));

				// The items opened before are listed newest first, however the API sorts them.
				if (wanted.keys) keyed.sort((a, b) => wanted.keys!.indexOf(a.id) - wanted.keys!.indexOf(b.id));
				entries = keyed.map(({ item, id }) => ({ key: `item/${collection}/${id}`, kind: 'item', shape, id, item }));
			} catch (error) {
				if (mine !== latest) return;
				// Shown as one quiet line in the list. The reason is for whoever looks into the console.
				console.warn('[command-palette] The search failed.', error);
				failed = !wanted.keys;
			}

			if (mine !== latest) return;
			found.value = { view, title, entries, failed };
			loading.value = false;
		},
		wanted.keys ? 0 : PAUSE,
	);
}

function typed(event: Event) {
	query.value = (event.target as HTMLInputElement).value;
	toTop();
	search();
}

//----------------------------------------------------------------------------//
// A screen reader                                                            //
//----------------------------------------------------------------------------//

let quiet: ReturnType<typeof setTimeout> | undefined;

// Says how many rows there are, once typing has stopped and nothing is on its way.
watch([() => placed.value.count, loading, query], () => {
	clearTimeout(quiet);
	if (!state.open || loading.value) return;
	quiet = setTimeout(() => (live.value = countText(placed.value.count)), 700);
});

//----------------------------------------------------------------------------//
// Opening, closing, the views                                                //
//----------------------------------------------------------------------------//

function reset() {
	cancel();
	clearTimeout(quiet);
	query.value = '';
	sub.value = null;
	found.value = null;
	confirming.value = null;
	live.value = '';
}

function close() {
	state.open = false;
}

watch(
	() => state.open,
	async (open) => {
		reset();

		// Closing needs no more: the focus trap of the dialog gives the focus back to where it was when it lets go.
		if (!open) return;
		if (!signedIn(host)) return close();

		viewport.value = window.innerHeight / 2;
		recent.value = recentCommands(storage(), memory('recent-commands'), RECENT_COMMANDS);
		toTop();

		// Two ticks: after the first the panel is drawn, and the dialog arms its focus trap, which notes where the focus
		// is to give it back later (app/src/components/v-dialog.vue:96-105). Only then may the focus move into the panel.
		await nextTick();
		await nextTick();
		input.value?.focus();
	},
);

// Nobody signed in, nothing to show: signing out closes the palette, and the key does nothing until someone signs in.
watch(
	() => signedIn(host)?.id,
	() => close(),
);

function enter(collection: string) {
	const known = project.value?.collections.find((entry) => entry.collection === collection);
	const name = collection === 'directus_users' ? labels.value.usersGroup : collection === 'directus_files' ? labels.value.filesGroup : (known?.name ?? collection);

	sub.value = { collection, name };
	query.value = '';
	toTop();
	search();
	live.value = `Search ${name}`;
	input.value?.focus();
}

function back() {
	sub.value = null;
	query.value = '';
	toTop();
	search();
	input.value?.focus();
}

/** Escape goes back from the search of a collection, and closes the palette from the list of commands. */
function escape() {
	// An input method takes Escape to drop what it composes.
	if (composing) return;
	if (sub.value) back();
	else close();
}

//----------------------------------------------------------------------------//
// Choosing a row                                                             //
//----------------------------------------------------------------------------//

function go(to: string, tab: boolean) {
	if (tab) window.open(host.router.resolve(to).href, '_blank', 'noopener');
	else void host.router.push(to).catch(() => undefined);
	close();
}

async function copy(what: 'api' | 'link' | 'id') {
	const text = copied(what, page.value, window.location.origin, base());

	try {
		if (text === null) throw new Error('Nothing to copy');
		await navigator.clipboard.writeText(text);
		host.notifications.add({ title: t('copy_raw_value_success', 'Copied') });
		close();
	} catch {
		host.notifications.add({ type: 'error', title: t('copy_raw_value_fail', 'Copy Failed') });
	}
}

/** True while a request which changes something is on its way: nothing is sent twice. */
const busy = ref(false);

async function theme(to: 'light' | 'dark') {
	if (busy.value) return;
	busy.value = true;

	try {
		await host.api.patch('/users/me', { appearance: to });
		// The app draws the theme of the user it holds: reading the user again changes it at once.
		await host.user.hydrate();
		close();
	} catch (error) {
		showError(host, error);
	} finally {
		busy.value = false;
	}
}

/** The flow which waits for its confirmation, with the page it was chosen on. */
const confirming = ref<{
	id: string;
	name: string;
	text: string;
	fields: Record<string, unknown>[];
	values: Record<string, unknown> | null;
	collection: string;
	key: string | null;
} | null>(null);

const mayRun = computed(() => confirming.value !== null && !busy.value && confirmed(confirming.value.fields as ConfirmField[], confirming.value.values));

async function trigger(flow: { id: string; name: string; collection: string; key: string | null }, values: Record<string, unknown> | null) {
	if (busy.value) return;
	busy.value = true;

	try {
		await host.api.post(`/flows/trigger/${encodeURIComponent(flow.id)}`, triggerBody(flow.collection, flow.key, values));
		host.notifications.add({ title: t('trigger_flow_success', 'Flow "{flow}" triggered successfully', { flow: flow.name }) });
		void Promise.resolve(host.notifications.refreshUnreadCount?.()).catch(() => undefined);
		close();
	} catch (error) {
		confirming.value = null;
		showError(host, error);
	} finally {
		busy.value = false;
	}
}

/** Runs a manual flow on the page in view, after the confirmation it asks for. */
function runFlow(id: string) {
	const { collection, key } = page.value;
	// Only a flow which this page still offers: the row may be older than the page.
	if (collection === null || !rows.value.some((row) => row.action.type === 'flow' && row.action.flow === id)) return;

	const flow = (host.flows.getManualFlowsForCollection(collection) as Store[]).find((entry) => entry.id === id);
	if (!flow) return;

	const name = typeof flow.name === 'string' ? flow.name : id;
	if (flow.options?.requireConfirmation !== true) return void trigger({ id, name, collection, key }, null);

	const fields = (Array.isArray(flow.options.fields) ? flow.options.fields : [])
		.filter((field: unknown): field is Record<string, unknown> => typeof field === 'object' && field !== null && typeof (field as Record<string, unknown>)['field'] === 'string')
		.map((field: Record<string, unknown>) => ({ ...field, name: field['name'] || titleOf(String(field['field'])) }));

	const text = typeof flow.options.confirmationDescription === 'string' ? flow.options.confirmationDescription : '';
	confirming.value = { id, name, text: text.startsWith('$t:') ? t(text.slice(3), text) : text, fields, values: null, collection, key };
	void focusConfirm();
}

/**
 * Puts the focus into the question: on its first field, or on the button which runs the flow. The form would do the
 * first by itself (its `autofocus`), but the focus trap of the palette, which is still the active one while the form is
 * drawn, takes the focus straight back. Two ticks later the trap of the question's own dialog has taken over.
 */
async function focusConfirm() {
	await nextTick();
	await nextTick();
	const card = document.querySelector('.command-palette-confirm');
	const control = 'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), button:not([disabled]), [tabindex="0"], [contenteditable="true"]';
	const first = card?.querySelector(`.v-form .interface :is(${control})`) ?? card?.querySelector('.v-card-actions .v-button:last-child button');
	if (first instanceof HTMLElement) first.focus();
}

function confirm() {
	const flow = confirming.value;
	if (flow && mayRun.value) void trigger(flow, flow.values);
}

async function cancelConfirm() {
	confirming.value = null;
	await nextTick();
	input.value?.focus();
}

function choose(entry: Entry, tab = false) {
	if (entry.kind === 'item') {
		rememberItem(storage(), memory('recent-items'), { collection: entry.shape.collection, key: entry.id });
		return go(itemPath(entry.shape.collection, entry.id), tab);
	}

	const { row } = entry;
	// A row of Context belongs to a page, and makes no sense as a recent command anywhere else.
	if (row.group !== 'context') rememberCommand(storage(), memory('recent-commands'), row.id, RECENT_COMMANDS);

	const { action } = row;
	if (action.type === 'go') go(action.to, tab);
	else if (action.type === 'search') enter(action.collection);
	else if (action.type === 'copy') void copy(action.what);
	else if (action.type === 'flow') runFlow(action.flow);
	else void theme(action.to);
}

//----------------------------------------------------------------------------//
// Keys                                                                       //
//----------------------------------------------------------------------------//

/** True while an input method composes a character: its Enter and its Escape are not the palette's. */
let composing = false;
let composed = 0;

function composition(event: CompositionEvent) {
	composing = event.type !== 'compositionend';
	if (!composing) composed = event.timeStamp;
}

function key(event: KeyboardEvent) {
	// The Enter which ends a composition: marked as such, or, in Safari, sent right after the composition has ended.
	if (event.isComposing || event.keyCode === 229 || (event.key === 'Enter' && event.timeStamp - composed < 50)) return;

	if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
		event.preventDefault();
		const down = event.key === 'ArrowDown';
		move(event.altKey ? (down ? 'nextGroup' : 'previousGroup') : down ? 'down' : 'up');
	} else if (event.key === 'Enter') {
		event.preventDefault();
		if (active.value && !event.repeat) choose(active.value.entry, apple ? event.metaKey : event.ctrlKey);
	} else if (event.key === 'Backspace' && query.value === '' && sub.value) {
		event.preventDefault();
		back();
	}
}

/**
 * The keys which are heard on the window before anything else hears them (the capture phase), on every page.
 *
 * The key which opens and closes the palette stops here, so the app's own shortcut for the same key does not run as
 * well: the link button of the Markdown editor, which the app also runs while nothing has the focus
 * (app/src/interfaces/input-rich-text-md/input-rich-text-md.vue:192, packages/composables/src/use-shortcut.ts:45-52).
 * An editor which has the focus keeps the key: both of the app's are `contenteditable`.
 *
 * Escape stops here too while the palette is the topmost thing. The app hands Escape to its dialogs in the order they
 * were drawn, the newest first (use-shortcut.ts:57-67, 111-120), and a drawer of the page which was drawn after the
 * palette opened would take the key and close behind it. A question of a flow and an error dialog lie above the
 * palette, and get the key the app's way.
 */
function shortcut(event: KeyboardEvent) {
	if (state.open && event.key === 'Escape' && !confirming.value && (host.notifications.dialogs as unknown[]).length === 0) {
		event.preventDefault();
		event.stopImmediatePropagation();
		if (!event.isComposing) escape();
		return;
	}

	if (!opens(event, apple) || !signedIn(host)) return;
	if (event.target instanceof HTMLElement && event.target.isContentEditable) return;

	event.preventDefault();
	event.stopImmediatePropagation();
	if (!event.repeat) state.open = !state.open;
}

/** A click on the panel which is not on a control leaves the focus in the input, where the keys are heard. */
function hold(event: MouseEvent) {
	if (!(event.target as Element).closest('input, button')) event.preventDefault();
}

function resized() {
	viewport.value = window.innerHeight / 2;
}

onMounted(() => {
	window.addEventListener('keydown', shortcut, true);
	window.addEventListener('resize', resized);
	// Only now can the palette open: had anything above failed, the page of the module would say that it could not start.
	state.ready = true;
});

onBeforeUnmount(() => {
	window.removeEventListener('keydown', shortcut, true);
	window.removeEventListener('resize', resized);
});
</script>

<!--
	The template. A comment inside it is shipped with the bundle as well, so its notes stand here too.

	- The panel is in the app's own dialog: its backdrop, its place above the drawers of narrow screens (a centred
	  dialog is at 600, a drawer at 500: app/src/components/v-dialog.vue:140-167), and its focus trap, which pauses the
	  trap of a drawer or a dialog under it. It is drawn only while open. Escape is taken before the dialog hears it
	  (see `shortcut`).
	- Every icon is `aria-hidden`: the app draws an icon as generated text of its name (v-icon.vue:93, 141), which
	  would be read as a part of the name of the row.
	- The back button always asks for `arrow_back`: the app turns that arrow round for a user who reads from the right
	  (v-icon.vue:73).
	- The second dialog is the question a flow asks before it runs, as the app asks it: its text or the app's own, and
	  its fields in a stock form.
-->
<template>
	<v-dialog v-if="state.open" :model-value="true" @update:model-value="close">
		<div class="command-palette" role="dialog" aria-modal="true" aria-label="Command palette" @mousedown="hold">
			<div class="cp-head">
				<button v-if="sub" type="button" class="cp-back" :aria-label="t('back', 'Back')" @click="back">
					<v-icon name="arrow_back" aria-hidden="true" />
				</button>
				<v-icon v-else class="cp-lead" name="search" aria-hidden="true" />

				<input
					ref="input"
					class="cp-input"
					type="text"
					role="combobox"
					aria-expanded="true"
					aria-autocomplete="list"
					aria-controls="command-palette-list"
					aria-describedby="command-palette-help"
					:aria-activedescendant="active ? optionId(active.position) : undefined"
					:aria-label="placeholder"
					:placeholder="placeholder"
					:value="query"
					autocomplete="off"
					autocapitalize="off"
					autocorrect="off"
					spellcheck="false"
					@input="typed"
					@keydown="key"
					@compositionstart="composition"
					@compositionend="composition"
				/>

				<v-progress-circular v-if="loading || busy" class="cp-busy" indeterminate small />
			</div>

			<div id="command-palette-list" ref="list" class="cp-list" role="listbox" :aria-label="sub ? sub.name : 'Commands'" @scroll.passive="scrolled = ($event.target as HTMLElement).scrollTop">
				<div class="cp-lines" :style="{ blockSize: `${placed.height}px` }">
					<div v-for="group in visible" :key="group.section.id" role="group" :aria-labelledby="`command-palette-group-${group.section.id}`">
						<div :id="`command-palette-group-${group.section.id}`" class="cp-heading" :style="{ insetBlockStart: `${group.top}px` }" v-text="group.section.title" />

						<div
							v-for="row in group.rows"
							:id="optionId(row.position)"
							:key="row.entry.key"
							class="cp-row"
							:class="{ active: row.entry.key === highlight }"
							role="option"
							:aria-selected="row.entry.key === highlight"
							:aria-posinset="row.position"
							:aria-setsize="placed.count"
							:style="{ insetBlockStart: `${row.top}px` }"
							@mousemove="highlight = row.entry.key"
							@click="choose(row.entry, apple ? $event.metaKey : $event.ctrlKey)"
						>
							<v-icon class="cp-icon" :name="iconOf(row.entry)" small aria-hidden="true" />
							<render-template v-if="row.entry.kind === 'item' && row.entry.shape.template" class="cp-name" :collection="row.entry.shape.collection" :item="row.entry.item" :template="row.entry.shape.template" />
							<span v-else class="cp-name" v-text="nameOf(row.entry)" />
						</div>

						<div v-if="group.note !== null" class="cp-note" :style="{ insetBlockStart: `${group.note}px` }" v-text="group.section.note" />
					</div>
				</div>
			</div>

			<div v-if="empty" class="cp-empty" v-text="empty" />

			<div class="cp-foot" aria-hidden="true">
				<span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span>
				<span><kbd>↵</kbd> {{ sub ? 'Open' : 'Select' }}</span>
				<span class="cp-wide"><kbd>{{ apple ? '⌘' : 'Ctrl' }}</kbd><kbd>↵</kbd> New tab</span>
				<span><kbd>Esc</kbd> {{ sub ? 'Back' : 'Close' }}</span>
			</div>

			<span id="command-palette-help" class="cp-hidden">Arrow keys move through the list, Enter chooses, Escape {{ sub ? 'goes back' : 'closes' }}.</span>
			<div class="cp-hidden" role="status" aria-live="polite" v-text="live" />
		</div>
	</v-dialog>

	<v-dialog v-if="state.open && confirming" :model-value="true" @update:model-value="cancelConfirm" @esc="cancelConfirm" @apply="confirm">
		<v-card class="command-palette-confirm">
			<v-card-title>{{ confirming.text || t('run_flow_confirm', 'Are you sure you want to execute this Flow?') }}</v-card-title>

			<v-card-text>
				<v-form v-if="confirming.fields.length > 0" class="cp-form" :fields="confirming.fields" :model-value="confirming.values" autofocus primary-key="+" @update:model-value="confirming.values = $event" />
			</v-card-text>

			<v-card-actions>
				<v-button secondary @click="cancelConfirm">{{ t('cancel', 'Cancel') }}</v-button>
				<v-button :disabled="!mayRun" :loading="busy" @click="confirm">
					{{ confirming.key === null ? t('run_flow', 'Run Flow') : t('run_flow_on_current', 'Run Flow on Current Item') }}
				</v-button>
			</v-card-actions>
		</v-card>
	</v-dialog>
</template>

<!--
	The styles. A comment inside them would be shipped with the bundle, which every page of the Data Studio loads, so
	what there is to say stands here.

	- The panel sits near the top of the window instead of in its middle, where the app's dialog puts a child. On a
	  narrow screen it has the whole width, from the top edge.
	- Its colours are those of the app's menus.
	- The heights of its lines are those of core/list.ts, in pixels: a row 36, a heading 32. The space above and under
	  the lines (4 and 8) is the one `reveal()` counts with.
-->
<style scoped>
.command-palette {
	display: flex;
	flex-direction: column;
	align-self: flex-start;
	inline-size: min(36rem, 100%);
	max-block-size: calc(100% - 12vh);
	margin-block-start: 12vh;
	overflow: hidden;
	color: var(--theme--foreground);
	font-family: var(--theme--fonts--sans--font-family);
	background-color: var(--theme--popover--menu--background, var(--theme--background));
	border-radius: var(--theme--popover--menu--border-radius, var(--theme--border-radius));
	box-shadow: var(--theme--popover--menu--box-shadow, var(--theme--shadow));
	cursor: default;
}

.cp-head {
	display: flex;
	flex: none;
	gap: 0.5rem;
	align-items: center;
	block-size: 3.25rem;
	padding-inline: 0.875rem;
	border-block-end: var(--theme--border-width) solid var(--theme--border-color-subdued);
}

.cp-head:focus-within {
	border-block-end-color: var(--theme--primary);
}

.cp-lead {
	flex: none;
	color: var(--theme--foreground-subdued);
}

.cp-back {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: center;
	inline-size: 1.75rem;
	block-size: 1.75rem;
	margin-inline-start: -0.125rem;
	padding: 0;
	color: var(--theme--foreground-subdued);
	background-color: var(--theme--background-normal);
	border: 0;
	border-radius: var(--theme--border-radius);
	cursor: pointer;
}

.cp-back:hover {
	color: var(--theme--foreground);
	background-color: var(--theme--background-accent);
}

.cp-input {
	flex: 1;
	min-inline-size: 0;
	block-size: 100%;
	padding: 0;
	color: var(--theme--foreground);
	font: inherit;
	font-size: 1rem;
	background: transparent;
	border: 0;
	outline: 0;
}

.cp-input::placeholder {
	color: var(--theme--foreground-subdued);
}

.cp-busy {
	flex: none;
}

.cp-list {
	flex: 0 1 auto;
	max-block-size: 50vh;
	padding-inline: 0.5rem;
	overflow-y: auto;
	overscroll-behavior: contain;
}

.cp-lines {
	position: relative;
	margin-block: 4px 8px;
}

.cp-heading,
.cp-row,
.cp-note {
	position: absolute;
	inset-inline: 0;
	display: flex;
	align-items: center;
	box-sizing: border-box;
	padding-inline: 0.5rem;
}

.cp-heading {
	block-size: 32px;
	color: var(--theme--foreground-subdued);
	font-weight: 600;
	font-size: 0.75rem;
}

.cp-row {
	gap: 0.625rem;
	block-size: 36px;
	border-radius: var(--theme--border-radius);
	cursor: pointer;
}

.cp-row.active {
	color: var(--theme--foreground-accent);
	background-color: var(--theme--background-normal);
}

.cp-icon {
	flex: none;
	color: var(--theme--foreground-subdued);
}

.cp-row.active .cp-icon {
	color: var(--theme--foreground);
}

.cp-name {
	flex: 1;
	min-inline-size: 0;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}

.cp-note,
.cp-empty {
	color: var(--theme--foreground-subdued);
}

.cp-note {
	block-size: 36px;
}

.cp-empty {
	flex: none;
	padding: 0.875rem 1rem 1.125rem;
}

.cp-foot {
	display: flex;
	flex: none;
	flex-wrap: wrap;
	gap: 0.25rem 1rem;
	padding: 0.5rem 1rem;
	color: var(--theme--foreground-subdued);
	font-size: 0.75rem;
	border-block-start: var(--theme--border-width) solid var(--theme--border-color-subdued);
}

.cp-foot kbd {
	display: inline-block;
	min-inline-size: 1.25rem;
	margin-inline-end: 0.25rem;
	padding: 0 0.25rem;
	color: var(--theme--foreground);
	font: inherit;
	line-height: 1.25rem;
	text-align: center;
	background-color: var(--theme--background-normal);
	border-radius: calc(var(--theme--border-radius) / 2);
}

.cp-hidden {
	position: absolute;
	inline-size: 1px;
	block-size: 1px;
	overflow: hidden;
	white-space: nowrap;
	clip-path: inset(50%);
}

.cp-form {
	--theme--form--column-gap: 1.375rem;
	--theme--form--row-gap: 1.375rem;

	margin-block-start: var(--v-card-padding, 0.875rem);
}

@media (width <= 600px) {
	.command-palette {
		inline-size: 100%;
		max-block-size: 100%;
		margin-block-start: 0;
		border-start-start-radius: 0;
		border-start-end-radius: 0;
	}

	.cp-wide {
		display: none;
	}
}
</style>
