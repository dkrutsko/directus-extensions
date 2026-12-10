// What the palette reads from the Data Studio and asks of the API. Everything here goes through what the app hands to
// extensions (the stores and the API client of the SDK) and through the app's router; the rules for who sees what are
// in core/rows.ts.
import { useApi, useExtensions, useStores } from '@directus/extensions-sdk';
import { getCurrentInstance } from 'vue';
import { mayRead, mayWrite, themeOf } from './core/account';
import { LABELS, type Labels, type Project, type Rights, type SettingsPage } from './core/rows';
import { displayReads, requestFields, steps } from './core/template';
import { apiUrl } from './core/urls';
import { appText, type Translate } from './i18n';

/** The part of the app's router which is used. */
export interface Router {
	currentRoute: { value: { fullPath: string } };
	options: { history: { base: string } };
	push(to: string): Promise<unknown>;
	resolve(to: string): { href: string; matched: { path: string }[] };
}

/** A store or a record of the app. The SDK hands the stores over without their types. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Store = any;

export interface Host {
	api: ReturnType<typeof useApi>;
	router: Router;
	t: Translate;
	user: Store;
	permissions: Store;
	collections: Store;
	fields: Store;
	presets: Store;
	insights: Store;
	flows: Store;
	settings: Store;
	server: Store;
	notifications: Store;
	displays: { value: { id: string; fields?: unknown }[] };
}

/** Collects what the palette needs from the app. Call it in the setup of a component drawn in the app's context. */
export function useHost(): Host {
	const stores: Store = useStores();
	const globals: Record<string, unknown> = getCurrentInstance()?.appContext.config.globalProperties ?? {};
	const router = globals['$router'] as Router | undefined;
	if (!router) throw new Error('The app has no router');

	return {
		api: useApi(),
		router,
		t: appText(globals),
		user: stores.useUserStore(),
		permissions: stores.usePermissionsStore(),
		collections: stores.useCollectionsStore(),
		fields: stores.useFieldsStore(),
		presets: stores.usePresetsStore(),
		insights: stores.useInsightsStore(),
		flows: stores.useFlowsStore(),
		settings: stores.useSettingsStore(),
		server: stores.useServerStore(),
		notifications: stores.useNotificationsStore(),
		displays: useExtensions().displays,
	};
}

/** The user who is signed in to the Data Studio, or `null`: nobody, or the guest of a shared item. */
export function signedIn(host: Host): { id: string; appearance?: unknown } | null {
	const user = host.user.currentUser;
	return user && typeof user.id === 'string' && !('share' in user) ? user : null;
}

/**
 * The modules the module bar shows while the project has not set it up: the default of the app
 * (app/src/constants.ts:42-90 in Directus 11.17.4), without the two which are off in it.
 */
const MODULES = ['content', 'users', 'files', 'insights', 'settings'];

/**
 * The pages of the navigation of Settings, in its order, each named by the app's own string
 * (app/src/modules/settings/components/navigation.vue:29-114). `when` is the condition the navigation has for it.
 */
const SETTINGS: { path: string; key: string; name: string; icon: string; when?: (info: Store) => boolean }[] = [
	{ path: '/settings/data-model', key: 'settings_data_model', name: 'Data Model', icon: 'database' },
	{ path: '/settings/flows', key: 'settings_flows', name: 'Flows', icon: 'bolt' },
	{ path: '/settings/roles', key: 'settings_roles', name: 'User Roles', icon: 'group' },
	{ path: '/settings/policies', key: 'settings_permissions', name: 'Access Policies', icon: 'admin_panel_settings' },
	{ path: '/settings/project', key: 'settings_project', name: 'Settings', icon: 'tune' },
	{ path: '/settings/appearance', key: 'settings_appearance', name: 'Appearance', icon: 'palette' },
	{ path: '/settings/presets', key: 'settings_presets', name: 'Bookmarks', icon: 'bookmark' },
	{ path: '/settings/translations', key: 'settings_translations', name: 'Translations', icon: 'translate' },
	{ path: '/settings/ai', key: 'settings_ai', name: 'AI', icon: 'smart_toy', when: (info) => Boolean(info.ai_enabled || info.mcp_enabled) },
	{ path: '/settings/marketplace', key: 'marketplace', name: 'Marketplace', icon: 'storefront' },
	{ path: '/settings/extensions', key: 'extensions', name: 'Extensions', icon: 'category' },
	{ path: '/settings/system-logs', key: 'settings_system_logs', name: 'System Logs', icon: 'terminal', when: (info) => Boolean(info.websocket?.logs) },
];

/**
 * Whether the running app has a page at this path. A path it does not know lands on one of its catch-all routes, whose
 * pattern starts `:_(` (app/src/router.ts:111, app/src/modules/settings/index.ts:298-299).
 */
function hasPage(router: Router, path: string): boolean {
	try {
		const last = router.resolve(path).matched.at(-1);
		return last !== undefined && !last.path.includes(':_(');
	} catch {
		return false;
	}
}

const text = (value: unknown, fallback = '') => (typeof value === 'string' && value !== '' ? value : fallback);

/** A name which may be a reference to a translation of the app (`$t:key`), as the names of bookmarks can be. */
function named(host: Host, value: unknown, fallback: string): string {
	const name = text(value, fallback);
	return name.startsWith('$t:') ? host.t(name.slice(3), name) : name;
}

function settingsPages(host: Host): SettingsPage[] {
	const info = host.server.info ?? {};

	return SETTINGS.filter((page) => (page.when?.(info) ?? true) && hasPage(host.router, page.path)).map(({ path, key, name, icon }) => ({
		path,
		name: host.t(key, name),
		icon,
	}));
}

/**
 * The project as the palette lists it, read from the stores the app has loaded. `inView` is the collection whose page
 * is shown: only its manual flows are looked up.
 */
export function readProject(host: Host, inView: string | null): Project {
	const bar = host.settings.settings?.module_bar;

	return {
		collections: (host.collections.allCollections as Store[]).map((entry) => ({
			collection: String(entry.collection),
			name: text(entry.name, String(entry.collection)),
			singular: host.t(`collection_names_singular.${entry.collection}`, '') || null,
			icon: entry.meta?.icon ?? null,
			singleton: entry.meta?.singleton === true,
			folder: !entry.schema,
			hidden: !entry.meta || entry.meta.hidden === true,
		})),

		bookmarks: (host.presets.bookmarks as Store[])
			.filter((preset) => typeof preset.collection === 'string' && (typeof preset.id === 'number' || typeof preset.id === 'string'))
			.map((preset) => ({ id: preset.id, collection: preset.collection, name: named(host, preset.bookmark, String(preset.id)), icon: preset.icon ?? null })),

		dashboards: (host.insights.dashboards as Store[]).map((dashboard) => ({
			id: String(dashboard.id),
			name: text(dashboard.name, String(dashboard.id)),
			icon: dashboard.icon ?? null,
		})),

		flows: (inView === null ? [] : (host.flows.getManualFlowsForCollection(inView) as Store[])).map((flow) => ({
			id: String(flow.id),
			name: text(flow.name, String(flow.id)),
			icon: flow.icon ?? null,
			collections: Array.isArray(flow.options?.collections) ? flow.options.collections : [],
			location: ['item', 'collection', 'both'].includes(flow.options?.location) ? flow.options.location : null,
			requireSelection: flow.options?.requireSelection !== false,
		})),

		settings: settingsPages(host),

		modules: Array.isArray(bar) ? bar.filter((part) => part?.type === 'module' && part.enabled === true).map((part) => String(part.id)) : MODULES,
	};
}

/** What the user may do, as the app's permission store answers it. */
export function readRights(host: Host): Rights {
	const user = signedIn(host);
	const admin = host.user.isAdmin === true;

	return {
		user: user?.id ?? '',
		admin,
		can: (collection, action) => host.permissions.hasPermission(collection, action) === true,
		appearance: admin || mayWrite(host.permissions.getPermission('directus_users', 'update'), 'appearance'),
		theme: themeOf(user?.appearance, host.server.info?.project?.default_appearance, window.matchMedia?.('(prefers-color-scheme: dark)').matches === true),
	};
}

/** The rows' texts, with the app's own word wherever its English is exactly ours. */
export function readLabels(host: Host): Labels {
	return {
		...LABELS,
		copyId: host.t('copy_id', LABELS.copyId),
		users: host.t('user_directory', LABELS.users),
		usersGroup: host.t('users', LABELS.usersGroup),
		createUser: host.t('create_user', LABELS.createUser),
		files: host.t('file_library', LABELS.files),
		upload: host.t('upload_file', LABELS.upload),
		insights: host.t('insights', LABELS.insights),
		signOut: host.t('sign_out', LABELS.signOut),
	};
}

/** How a collection's items are drawn and asked for. */
export interface Shape {
	collection: string;
	primaryKey: string;
	/** The collection's display template, when it has one and the user may read a field of it, with the parts they may not read marked as missing. */
	template: string | null;
	/** What to ask the API for: the primary key, and the fields of the template which the user may read. */
	fields: string[];
	/** The field the collection is sorted by hand with, when it has one. */
	sort: string | null;
}

export function shapeOf(host: Host, collection: string): Shape {
	const primaryKey = text(host.fields.getPrimaryKeyFieldForCollection(collection)?.field, 'id');
	const meta = host.collections.getCollection(collection)?.meta;
	const template = text(meta?.display_template) || null;

	// A field whose display draws a related item says which of its fields it reads, as a list or as a function of its
	// options (the `fields` of a display, which the app asks in the same way: app/src/utils/adjust-fields-for-displays.ts:6-63).
	const expand = (path: string): string[] => {
		let field: Store = null;

		try {
			field = host.fields.getField(collection, path);
		} catch {
			// A path the app cannot follow has no display.
		}

		const display = field ? host.displays.value.find((entry) => entry.id === field.meta?.display) : undefined;
		return displayReads(path, display?.fields, (declared) => declared(field.meta.display_options as never, { collection: field.collection, field: field.field, type: field.type } as never));
	};

	// A field may be read when the user's read permission on its collection names it, or all of them. For a field of a
	// related item that is asked at every step of the path, each in the collection the step before leads to. A field
	// the app does not know cannot be read. An administrator reads everything.
	const admin = host.user.isAdmin === true;

	const readable = (path: string): boolean =>
		admin ||
		steps(path).every((step) => {
			try {
				const field = host.fields.getField(collection, step);
				return Boolean(field) && mayRead(host.permissions.getPermission(field.collection, 'read'), field.field);
			} catch {
				return false;
			}
		});

	return { collection, primaryKey, ...requestFields(template, primaryKey, expand, readable), sort: text(meta?.sort_field) || null };
}

export interface Query {
	/** Text for the API's full-text search. */
	search?: string;
	/** Only the items with these primary keys. */
	keys?: string[];
	/** Not the item with this primary key. */
	without?: string | null;
	limit: number;
}

/** One request for items of a collection, with the rights of the user. Throws when the API refuses or the request is cancelled. */
export async function findItems(host: Host, shape: Shape, query: Query, signal: AbortSignal): Promise<Record<string, unknown>[]> {
	const filters: Record<string, unknown>[] = [];
	if (query.keys) filters.push({ [shape.primaryKey]: { _in: query.keys } });
	if (query.without !== undefined && query.without !== null) filters.push({ [shape.primaryKey]: { _neq: query.without } });

	const response = await host.api.get(apiUrl('', shape.collection), {
		signal,
		params: {
			fields: shape.fields,
			limit: query.limit,
			...(query.search === undefined ? {} : { search: query.search }),
			...(query.search !== undefined && shape.sort ? { sort: [shape.sort] } : {}),
			...(filters.length === 0 ? {} : { filter: filters.length === 1 ? filters[0] : { _and: filters } }),
		},
	});

	const items: unknown = response.data?.data;
	return Array.isArray(items) ? items.filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null) : [];
}

/** The code of an error of the API, as the app's error dialog names it. */
function codeOf(error: unknown): string {
	const code = (error as Store)?.response?.data?.errors?.[0]?.extensions?.code;
	return typeof code === 'string' && code !== '' ? code : 'UNKNOWN';
}

/** Shows an error in the app's own error dialog, as the app does for a request which failed (app/src/utils/unexpected-error.ts:7-22). */
export function showError(host: Host, error: unknown) {
	const code = codeOf(error);
	console.warn(error);
	host.notifications.add({ title: host.t(`errors.${code}`, code), type: 'error', code, dialog: true, error });
}
