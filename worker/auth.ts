import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { CurrentUser, InviteInfo, SessionInfo, Theme } from '../shared/types';
import { syncCatalog } from './catalog';
import { type AppContext, type AppEnvironment, fail, readBody, readText, requireUser } from './http';

const SESSION_COOKIE = '__Host-session';
const SESSION_LIFETIME = 60 * 24 * 60 * 60 * 1000;
const FAILURE_WINDOW = 15 * 60 * 1000;
const MAX_FAILURES = 10;

export function randomToken(): string {
	return crypto.getRandomValues(new Uint8Array(32)).toHex();
}

export async function sha256(text: string): Promise<string> {
	return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))).toHex();
}

// The browser runs the slow password hash (see src/password.ts) because free Workers get 10 ms of CPU per request.
// The derived key is itself a credential, so only its SHA-256 is stored.
function readPasswordKey(value: unknown): string {
	if (typeof value !== 'string' || !/^[0-9a-f]{64}$/.test(value)) fail(400, 'The password was not valid.');
	return value;
}

function readUsername(value: unknown): string {
	const username = readText(value, 'Username', 24).toLowerCase();
	if (!/^[a-z0-9_-]{3,24}$/.test(username)) {
		fail(400, 'Usernames are 3 to 24 letters, numbers, dashes, or underscores.');
	}
	return username;
}

function failureBucket(context: AppContext, subject: string): string {
	return `${subject}|${context.req.header('cf-connecting-ip') ?? 'local'}`;
}

async function assertNotThrottled(context: AppContext, bucket: string): Promise<void> {
	const row = await context.env.DB.prepare('SELECT failures FROM login_failures WHERE bucket = ? AND resets_at > ?')
		.bind(bucket, Date.now())
		.first<{ failures: number }>();
	if (row && row.failures >= MAX_FAILURES) fail(429, 'Too many attempts. Wait 15 minutes and try again.');
}

async function recordFailure(context: AppContext, bucket: string): Promise<void> {
	const now = Date.now();
	await context.env.DB.batch([
		context.env.DB.prepare('DELETE FROM login_failures WHERE resets_at <= ?').bind(now),
		context.env.DB.prepare(
			`INSERT INTO login_failures (bucket, failures, resets_at) VALUES (?, 1, ?)
			ON CONFLICT (bucket) DO UPDATE SET failures = failures + 1`
		).bind(bucket, now + FAILURE_WINDOW)
	]);
}

async function startSession(context: AppContext, userId: number): Promise<void> {
	const token = randomToken();
	const now = Date.now();
	await context.env.DB.batch([
		context.env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
		context.env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(
			await sha256(token),
			userId,
			now + SESSION_LIFETIME
		)
	]);
	setCookie(context, SESSION_COOKIE, token, {
		httpOnly: true,
		maxAge: SESSION_LIFETIME / 1000,
		path: '/',
		sameSite: 'Strict',
		secure: true
	});
}

export async function loadUser(context: AppContext): Promise<CurrentUser | null> {
	const token = getCookie(context, SESSION_COOKIE);
	if (!token) return null;
	const row = await context.env.DB.prepare(
		`SELECT users.id, username, display_name, is_admin, theme FROM sessions
		JOIN users ON users.id = sessions.user_id WHERE token_hash = ? AND expires_at > ?`
	)
		.bind(await sha256(token), Date.now())
		.first<{ display_name: string; id: number; is_admin: number; theme: Theme | null; username: string }>();
	return (
		row && {
			displayName: row.display_name,
			id: row.id,
			isAdmin: row.is_admin === 1,
			theme: row.theme,
			username: row.username
		}
	);
}

function isUniqueViolation(error: unknown): boolean {
	return error instanceof Error && error.message.includes('UNIQUE constraint failed: users.username');
}

async function findInvite(context: AppContext, tokenHash: string): Promise<InviteInfo & { userId: number | null }> {
	const row = await context.env.DB.prepare(
		`SELECT invites.user_id, username, display_name FROM invites
		LEFT JOIN users ON users.id = invites.user_id WHERE token_hash = ? AND expires_at > ?`
	)
		.bind(tokenHash, Date.now())
		.first<{ display_name: string | null; user_id: number | null; username: string | null }>();
	if (!row) fail(404, 'This link has expired or was already used. Ask for a new one.');
	return {
		displayName: row.display_name,
		kind: row.user_id === null ? 'invite' : 'reset',
		userId: row.user_id,
		username: row.username
	};
}

export const authRoutes = new Hono<AppEnvironment>()
	.get('/session', async (context) => {
		const user = context.get('user');
		const anyUser = user ?? (await context.env.DB.prepare('SELECT 1 FROM users LIMIT 1').first());
		const review = user?.isAdmin
			? await context.env.DB.prepare(
					`SELECT (SELECT COUNT(DISTINCT whiskey_id) FROM entries WHERE photo_key IS NOT NULL)
						+ (SELECT COUNT(*) FROM edits)
						+ (SELECT COUNT(*) FROM whiskeys WHERE needs_review = 1) AS total`
				).first<{ total: number }>()
			: null;
		return context.json<SessionInfo>({
			needsSetup: !anyUser,
			publicViewing: String(context.env.PUBLIC_VIEWING) === 'true',
			reviewCount: review?.total ?? 0,
			user
		});
	})
	.post('/session', async (context) => {
		const body = await readBody(context);
		const username = readText(body.username, 'Username', 24).toLowerCase();
		const passwordHash = await sha256(readPasswordKey(body.passwordKey));
		const bucket = failureBucket(context, `login:${username}`);
		await assertNotThrottled(context, bucket);
		const row = await context.env.DB.prepare('SELECT id FROM users WHERE username = ? AND password_hash = ?')
			.bind(username, passwordHash)
			.first<{ id: number }>();
		if (!row) {
			await recordFailure(context, bucket);
			fail(401, 'That username and password do not match.');
		}
		await startSession(context, row.id);
		return context.json({ ok: true });
	})
	.delete('/session', async (context) => {
		const token = getCookie(context, SESSION_COOKIE);
		if (token) {
			await context.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?')
				.bind(await sha256(token))
				.run();
		}
		deleteCookie(context, SESSION_COOKIE, { path: '/', secure: true });
		return context.json({ ok: true });
	})
	.post('/setup', async (context) => {
		const body = await readBody(context);
		const setupCode = context.env.SETUP_CODE;
		if (!setupCode) fail(403, 'Setup is off. Set the SETUP_CODE secret first.');
		const bucket = failureBucket(context, 'setup');
		await assertNotThrottled(context, bucket);
		if ((await sha256(readText(body.setupCode, 'Setup code', 200))) !== (await sha256(setupCode))) {
			await recordFailure(context, bucket);
			fail(403, 'That setup code is not right.');
		}
		const created = await context.env.DB.prepare(
			`INSERT INTO users (username, display_name, password_hash, is_admin, created_at)
			SELECT ?, ?, ?, 1, ? WHERE NOT EXISTS (SELECT 1 FROM users) RETURNING id`
		)
			.bind(
				readUsername(body.username),
				readText(body.displayName, 'Name', 40),
				await sha256(readPasswordKey(body.passwordKey)),
				Date.now()
			)
			.first<{ id: number }>();
		if (!created) fail(409, 'This site is already set up. Sign in instead.');
		await startSession(context, created.id);
		context.executionCtx.waitUntil(
			syncCatalog(context.env.DB).catch((error) => console.error('Initial catalog sync failed', error))
		);
		return context.json({ ok: true });
	})
	.get('/invites/:token', async (context) => {
		const { displayName, kind, username } = await findInvite(context, await sha256(context.req.param('token')));
		return context.json<InviteInfo>({ displayName, kind, username });
	})
	.post('/invites/:token', async (context) => {
		const tokenHash = await sha256(context.req.param('token'));
		const invite = await findInvite(context, tokenHash);
		const body = await readBody(context);
		const passwordHash = await sha256(readPasswordKey(body.passwordKey));
		const database = context.env.DB;
		const deleteInvite = database.prepare('DELETE FROM invites WHERE token_hash = ?').bind(tokenHash);
		// Each write re-checks the invite inside the batch transaction, so one link can never be used twice.
		if (invite.userId !== null) {
			const results = await database.batch<{ id: number }>([
				database
					.prepare(
						`UPDATE users SET password_hash = ? WHERE id = ?
						AND EXISTS (SELECT 1 FROM invites WHERE token_hash = ?) RETURNING id`
					)
					.bind(passwordHash, invite.userId, tokenHash),
				database.prepare('DELETE FROM sessions WHERE user_id = ?').bind(invite.userId),
				deleteInvite
			]);
			if (!results[0]?.results.length) fail(404, 'This link was already used.');
			await startSession(context, invite.userId);
			return context.json({ ok: true });
		}
		const results = await database
			.batch<{ id: number }>([
				database
					.prepare(
						`INSERT INTO users (username, display_name, password_hash, created_at)
						SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM invites WHERE token_hash = ?) RETURNING id`
					)
					.bind(
						readUsername(body.username),
						readText(body.displayName, 'Name', 40),
						passwordHash,
						Date.now(),
						tokenHash
					),
				deleteInvite
			])
			.catch((error) => {
				if (isUniqueViolation(error)) fail(409, 'That username is taken.');
				throw error;
			});
		const userId = results[0]?.results[0]?.id;
		if (!userId) fail(404, 'This link was already used.');
		await startSession(context, userId);
		return context.json({ ok: true });
	})
	.patch('/account', async (context) => {
		const user = requireUser(context);
		const displayName = readText((await readBody(context)).displayName, 'Name', 40);
		await context.env.DB.prepare('UPDATE users SET display_name = ? WHERE id = ?').bind(displayName, user.id).run();
		return context.json({ ok: true });
	})
	.put('/account/theme', async (context) => {
		const user = requireUser(context);
		const { theme } = await readBody(context);
		if (theme !== 'light' && theme !== 'dark') fail(400, 'The theme must be light or dark.');
		await context.env.DB.prepare('UPDATE users SET theme = ? WHERE id = ?').bind(theme, user.id).run();
		return context.json({ ok: true });
	})
	.put('/account/password', async (context) => {
		const user = requireUser(context);
		const body = await readBody(context);
		const bucket = failureBucket(context, `login:${user.username}`);
		await assertNotThrottled(context, bucket);
		const updated = await context.env.DB.prepare(
			'UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ? RETURNING id'
		)
			.bind(
				await sha256(readPasswordKey(body.newPasswordKey)),
				user.id,
				await sha256(readPasswordKey(body.currentPasswordKey))
			)
			.first();
		if (!updated) {
			await recordFailure(context, bucket);
			fail(403, 'Your current password is not right.');
		}
		await context.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id).run();
		await startSession(context, user.id);
		return context.json({ ok: true });
	});
