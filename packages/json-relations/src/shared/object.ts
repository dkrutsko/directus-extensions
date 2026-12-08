// What every reader of stored JSON asks first. No Vue, no DOM and no Directus: the unit tests run this file in Node.

/** Whether a value is an object with keys: not `null`, and not a list. */
export const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
