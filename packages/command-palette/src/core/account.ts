// The user's own account: the theme in effect, and whether they may change it. No Vue, DOM or Directus: the unit tests
// run it in Node.

/**
 * The theme the app draws: the user's own appearance, else the project's default, and for "auto" or nothing what the
 * system asks for (app/src/composables/use-theme-configuration.ts:40-50 in Directus 11.17.4).
 */
export function themeOf(user: unknown, project: unknown, systemDark: boolean): 'light' | 'dark' {
	const set = [user, project].find((value) => value !== null && value !== undefined);
	return set === 'light' || set === 'dark' ? set : systemDark ? 'dark' : 'light';
}

/** A permission as the app's store holds it for a collection and an action. */
export interface Permission {
	access?: unknown;
	fields?: unknown;
}

/** Whether a permission names a field: some access, and the field or `*` among its fields. */
function names(permission: Permission | null | undefined, field: string): boolean {
	if (!permission || permission.access === undefined || permission.access === 'none') return false;
	const fields = permission.fields;
	return Array.isArray(fields) && (fields.includes('*') || fields.includes(field));
}

/**
 * Whether an update permission lets a field be written. Whether an item rule lets this one item through is only known
 * to the API, so a row offered by this can still be refused there.
 */
export function mayWrite(permission: Permission | null | undefined, field: string): boolean {
	return names(permission, field);
}

/** Whether a read permission lets a field be asked for. The API refuses a request which names a field it does not. */
export function mayRead(permission: Permission | null | undefined, field: string): boolean {
	return names(permission, field);
}
