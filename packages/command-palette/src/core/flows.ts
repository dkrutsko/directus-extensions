// Manual flows: the confirmation some ask for, and what triggering one sends. No Vue, DOM or Directus: the unit tests
// run it in Node. Which flows a page offers is in rows.ts (`flowsFor`).

/** A field of a flow's confirmation, as far as the palette reads it. */
export interface ConfirmField {
	field?: unknown;
	meta?: { required?: unknown } | null;
}

/** Whether every required field of a confirmation has a value: the run button is disabled until then. */
export function confirmed(fields: readonly ConfirmField[], values: Record<string, unknown> | null): boolean {
	return fields.every((entry) => {
		if (entry.meta?.required !== true || typeof entry.field !== 'string') return true;
		const value = values?.[entry.field];
		return value !== null && value !== undefined;
	});
}

/** A readable name for a key: `send_copy` is "Send Copy". For a confirmation field which was given no name. */
export function titleOf(key: string): string {
	return key
		.split(/[\s_-]+/)
		.filter(Boolean)
		.map((word) => word[0]!.toUpperCase() + word.slice(1))
		.join(' ');
}

/** What triggering a manual flow sends: the collection, the item's key when there is one, and the confirmation's values. */
export function triggerBody(collection: string, key: string | null, values: Record<string, unknown> | null): Record<string, unknown> {
	return { ...(values ?? {}), collection, ...(key === null ? {} : { keys: [key] }) };
}
