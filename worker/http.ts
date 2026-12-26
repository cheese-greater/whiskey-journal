import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { CurrentUser } from '../shared/types';

export type AppEnvironment = {
	Bindings: Env & { SETUP_CODE?: string };
	Variables: { user: CurrentUser | null };
};
export type AppContext = Context<AppEnvironment>;

export function fail(status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 429 | 502, message: string): never {
	throw new HTTPException(status, { message });
}

export async function readBody(context: AppContext): Promise<Record<string, unknown>> {
	const body = await context.req.json().catch(() => null);
	if (typeof body !== 'object' || body === null || Array.isArray(body)) fail(400, 'The request was not valid.');
	return body as Record<string, unknown>;
}

export function readText(value: unknown, label: string, maxLength: number, required = true): string {
	const text = typeof value === 'string' ? value.trim() : '';
	if (required && !text) fail(400, `${label} is required.`);
	if (text.length > maxLength) fail(400, `${label} must be ${maxLength} characters or fewer.`);
	return text;
}

export function readNumber(value: unknown, label: string, minimum: number, maximum: number): number | null {
	if (value === null || value === undefined) return null;
	if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
		fail(400, `${label} must be between ${minimum} and ${maximum}.`);
	}
	return value;
}

export function readId(context: AppContext): number {
	const id = Number(context.req.param('id'));
	if (!Number.isSafeInteger(id) || id < 1) fail(404, 'Not found.');
	return id;
}

export function requireUser(context: AppContext): CurrentUser {
	return context.get('user') ?? fail(401, 'Sign in to do that.');
}

export function requireAdmin(context: AppContext): CurrentUser {
	const user = requireUser(context);
	if (!user.isAdmin) fail(403, 'Only an admin can do that.');
	return user;
}
