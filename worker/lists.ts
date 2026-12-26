import { Hono } from 'hono';
import {
	type BottleView,
	type Entry,
	type KnownName,
	type KnownNames,
	type Listing,
	MAX_PHOTO_BYTES,
	type MemberShelf,
	type Whiskey,
	type WhiskeyType
} from '../shared/types';
import { randomToken } from './auth';
import { toSearchText } from './catalog';
import { detailValues, findDetails, isDuplicate, readDetails, submitEdit } from './edits';
import {
	type AppContext,
	type AppEnvironment,
	fail,
	readBody,
	readId,
	readNumber,
	readText,
	requireUser
} from './http';

const SHELF_PREVIEW = 6;
const NOTE_LENGTH = 1000;

export interface WhiskeyRow {
	abv: number | null;
	age: number | null;
	batch: string | null;
	country: string | null;
	chosen_photo_key: string | null;
	distillery: string;
	external_image_url: string | null;
	name: string;
	region: string | null;
	shared_photo_key: string | null;
	type: WhiskeyType | null;
	whiskey_id: number;
}

interface EntryRow extends WhiskeyRow {
	id: number;
	note: string;
	position: number;
	user_id: number;
}

export const WHISKEY_COLUMNS = `whiskeys.id AS whiskey_id, name, distillery, region, country, age, abv, batch,
	external_image_url, type,
	whiskeys.photo_key AS chosen_photo_key,
	(SELECT shared.photo_key FROM photos AS shared WHERE shared.whiskey_id = whiskeys.id
		ORDER BY shared.id LIMIT 1) AS shared_photo_key`;
const ENTRY_COLUMNS = `entries.id, entries.user_id, entries.position, entries.note, ${WHISKEY_COLUMNS}`;

const IS_FAVORITE =
	'EXISTS (SELECT 1 FROM favorites WHERE favorites.user_id = ?1 AND member_id = users.id) AS is_favorite';

export const photoUrl = (key: string | null) => key && `/api/photos/${key}`;

export function toWhiskey(row: WhiskeyRow): Whiskey {
	return {
		abv: row.abv,
		age: row.age,
		batch: row.batch,
		country: row.country,
		distillery: row.distillery,
		id: row.whiskey_id,
		imageUrl: photoUrl(row.chosen_photo_key) ?? row.external_image_url ?? photoUrl(row.shared_photo_key),
		name: row.name,
		region: row.region,
		type: row.type
	};
}

function toEntry(row: EntryRow): Entry {
	return {
		id: row.id,
		note: row.note,
		position: row.position,
		whiskey: toWhiskey(row)
	};
}

async function findOwnEntry(context: AppContext): Promise<{ id: number; user_id: number; whiskey_id: number }> {
	const user = requireUser(context);
	const row = await context.env.DB.prepare('SELECT id, user_id, whiskey_id FROM entries WHERE id = ? AND user_id = ?')
		.bind(readId(context), user.id)
		.first<{ id: number; user_id: number; whiskey_id: number }>();
	return row ?? fail(404, 'That bottle is not on your list.');
}

// Bottles added by members disappear once nobody lists them, so typos do not linger in search.
// The first statement returns the photos that go with them, and has to run before the second.
export function deleteUnlistedWhiskeys(database: D1Database): [D1PreparedStatement, D1PreparedStatement] {
	const unlisted = `external_id IS NULL
		AND NOT EXISTS (SELECT 1 FROM entries WHERE entries.whiskey_id = whiskeys.id)`;
	return [
		database.prepare(
			`SELECT photo_key FROM whiskeys WHERE ${unlisted}
			UNION SELECT photo_key FROM photos WHERE whiskey_id IN (SELECT id FROM whiskeys WHERE ${unlisted})`
		),
		database.prepare(`DELETE FROM whiskeys WHERE ${unlisted}`)
	];
}

// Withdraws a member's waiting photo of a bottle.
function deletePendingPhoto(database: D1Database, whiskeyId: number, userId: number): D1PreparedStatement {
	return database
		.prepare('DELETE FROM photos WHERE whiskey_id = ? AND user_id = ? RETURNING photo_key')
		.bind(whiskeyId, userId);
}

// Skips any photo still in use, so a photo an admin has just chosen can never be deleted by a simultaneous change.
export async function deleteUnusedPhotos(environment: Env, keys: (string | null)[]): Promise<void> {
	const candidates = keys.filter(Boolean);
	if (!candidates.length) return;
	const { results } = await environment.DB.prepare(
		`SELECT value AS photo_key FROM json_each(?)
		WHERE NOT EXISTS (SELECT 1 FROM whiskeys WHERE whiskeys.photo_key = value)
		AND NOT EXISTS (SELECT 1 FROM photos WHERE photos.photo_key = value)`
	)
		.bind(JSON.stringify(candidates))
		.all<{ photo_key: string }>();
	await Promise.all(results.map((row) => environment.PHOTOS.delete(row.photo_key)));
}

function detectImageType(bytes: Uint8Array): string | null {
	const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
	if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
	if (bytes[0] === 0x89 && ascii(1, 4) === 'PNG') return 'image/png';
	if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
	return null;
}

export async function readPhoto(context: AppContext): Promise<{ bytes: ArrayBuffer; contentType: string }> {
	const tooLarge = 'That photo is too large. The limit is 2 MB.';
	if (Number(context.req.header('content-length') ?? 0) > MAX_PHOTO_BYTES) fail(413, tooLarge);
	const bytes = await context.req.arrayBuffer();
	if (bytes.byteLength > MAX_PHOTO_BYTES) fail(413, tooLarge);
	const contentType = detectImageType(new Uint8Array(bytes)) ?? fail(415, 'Photos must be JPEG, PNG, or WebP.');
	return { bytes, contentType };
}

export const listRoutes = new Hono<AppEnvironment>()
	.get('/members', async (context) => {
		const [members, entries] = await context.env.DB.batch([
			context.env.DB.prepare(
				`SELECT users.id, username, display_name, COUNT(entries.id) AS entry_count, ${IS_FAVORITE} FROM users
				LEFT JOIN entries ON entries.user_id = users.id GROUP BY users.id ORDER BY users.id`
			).bind(context.get('user')?.id ?? 0),
			context.env.DB.prepare(
				`SELECT ${ENTRY_COLUMNS} FROM (
					SELECT *, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY position, id) AS shelf_rank FROM entries
				) AS entries JOIN whiskeys ON whiskeys.id = entries.whiskey_id
				WHERE shelf_rank <= ? ORDER BY entries.position, entries.id`
			).bind(SHELF_PREVIEW)
		]);
		const entryRows = entries.results as EntryRow[];
		const memberRows = members.results as {
			display_name: string;
			entry_count: number;
			id: number;
			is_favorite: number;
			username: string;
		}[];
		return context.json<MemberShelf[]>(
			memberRows.map((member) => ({
				displayName: member.display_name,
				entries: entryRows.filter((entry) => entry.user_id === member.id).map((entry) => toEntry(entry)),
				entryCount: member.entry_count,
				isFavorite: !!member.is_favorite,
				username: member.username
			}))
		);
	})
	.get('/members/:username', async (context) => {
		// Visitors only get the top of each list, from /members above.
		const viewer = requireUser(context);
		const member = await context.env.DB.prepare(
			`SELECT id, username, display_name, ${IS_FAVORITE} FROM users WHERE username = ?2`
		)
			.bind(viewer.id, context.req.param('username').toLowerCase())
			.first<{ display_name: string; id: number; is_favorite: number; username: string }>();
		if (!member) fail(404, 'Nobody here goes by that name.');
		const { results } = await context.env.DB.prepare(
			`SELECT ${ENTRY_COLUMNS} FROM entries JOIN whiskeys ON whiskeys.id = entries.whiskey_id
			WHERE entries.user_id = ? ORDER BY entries.position, entries.id`
		)
			.bind(member.id)
			.all<EntryRow>();
		return context.json<MemberShelf>({
			displayName: member.display_name,
			entries: results.map((row) => toEntry(row)),
			entryCount: results.length,
			isFavorite: !!member.is_favorite,
			username: member.username
		});
	})
	.put('/members/:username/favorite', async (context) => {
		const user = requireUser(context);
		const username = context.req.param('username').toLowerCase();
		if (username === user.username) fail(400, 'You cannot add yourself to your favorites.');
		const [members] = await context.env.DB.batch([
			context.env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(username),
			context.env.DB.prepare(
				'INSERT OR IGNORE INTO favorites (user_id, member_id) SELECT ?, id FROM users WHERE username = ?'
			).bind(user.id, username)
		]);
		if (!members.results.length) fail(404, 'Nobody here goes by that name.');
		return context.json({ ok: true });
	})
	.delete('/members/:username/favorite', async (context) => {
		const user = requireUser(context);
		await context.env.DB.prepare(
			'DELETE FROM favorites WHERE user_id = ? AND member_id = (SELECT id FROM users WHERE username = ?)'
		)
			.bind(user.id, context.req.param('username').toLowerCase())
			.run();
		return context.json({ ok: true });
	})
	.get('/bottles/:id', async (context) => {
		const viewer = requireUser(context);
		const whiskeyId = readId(context);
		const database = context.env.DB;
		const [bottles, listings, ownEntries] = await database.batch([
			database
				.prepare(
					`SELECT ${WHISKEY_COLUMNS}, edits.changes, photos.photo_key AS pending_photo_key FROM whiskeys
					LEFT JOIN edits ON edits.whiskey_id = whiskeys.id AND edits.user_id = ?1
					LEFT JOIN photos ON photos.whiskey_id = whiskeys.id AND photos.user_id = ?1
					WHERE whiskeys.id = ?2`
				)
				.bind(viewer.id, whiskeyId),
			// Positions can have gaps, so a rank is how far down the list the entry sits.
			database
				.prepare(
					`SELECT entries.id AS entryId, note, username, display_name AS displayName,
						(SELECT COUNT(*) FROM entries AS above WHERE above.user_id = entries.user_id
							AND (above.position, above.id) <= (entries.position, entries.id)) AS rank
					FROM entries JOIN users ON users.id = entries.user_id
					WHERE entries.whiskey_id = ?2 ORDER BY entries.user_id = ?1 DESC, rank, users.id`
				)
				.bind(viewer.id, whiskeyId),
			database.prepare('SELECT id FROM entries WHERE user_id = ? ORDER BY position, id').bind(viewer.id)
		]);
		const [row] = bottles.results as (WhiskeyRow & {
			changes: string | null;
			pending_photo_key: string | null;
		})[];
		if (!row) fail(404, 'That bottle is no longer here.');
		return context.json<BottleView>({
			listings: listings.results as Listing[],
			ownEntryIds: (ownEntries.results as { id: number }[]).map((entry) => entry.id),
			pendingEdit: row.changes ? JSON.parse(row.changes) : null,
			pendingPhotoUrl: photoUrl(row.pending_photo_key),
			whiskey: toWhiskey(row)
		});
	})
	.get('/whiskeys', async (context) => {
		requireUser(context);
		const words = toSearchText((context.req.query('q') ?? '').slice(0, 100))
			.split(' ')
			.filter(Boolean)
			.slice(0, 8);
		if (!words.length) return context.json<Whiskey[]>([]);
		const { results } = await context.env.DB.prepare(
			`SELECT ${WHISKEY_COLUMNS} FROM whiskeys WHERE ${words.map(() => `instr(search_text || ' ' || lower(COALESCE(type, '')), ?) > 0`).join(' AND ')}
			ORDER BY name LIMIT 30`
		)
			.bind(...words)
			.all<WhiskeyRow>();
		return context.json<Whiskey[]>(results.map((row) => toWhiskey(row)));
	})
	// SQLite builds the JSON and it passes straight through, which keeps this well inside the free plan's CPU limit.
	.get('/whiskeys/index', async (context) => {
		requireUser(context);
		const row = await context.env.DB.prepare(
			'SELECT json_group_array(json_array(id, name, batch, distillery, abv)) AS rows FROM whiskeys'
		).first<{ rows: string }>();
		return context.body(row?.rows ?? '[]', 200, { 'Content-Type': 'application/json' });
	})
	.get('/whiskeys/known-names', async (context) => {
		requireUser(context);
		const countNames = (column: 'distillery' | 'region') =>
			context.env.DB.prepare(
				`SELECT ${column} AS name, COUNT(*) AS bottleCount FROM whiskeys WHERE ${column} <> ''
				GROUP BY ${column} ORDER BY bottleCount DESC, name`
			);
		const [distilleries, regions] = await context.env.DB.batch<KnownName>([
			countNames('distillery'),
			countNames('region')
		]);
		return context.json<KnownNames>({ distilleries: distilleries.results, regions: regions.results });
	})
	.get('/whiskeys/:id', async (context) => {
		requireUser(context);
		const row = await context.env.DB.prepare(`SELECT ${WHISKEY_COLUMNS} FROM whiskeys WHERE id = ?`)
			.bind(readId(context))
			.first<WhiskeyRow>();
		if (!row) fail(404, 'That whiskey is no longer available. Search again.');
		return context.json<Whiskey>(toWhiskey(row));
	})
	.patch('/whiskeys/:id', async (context) => {
		const user = requireUser(context);
		const details = readDetails(await readBody(context));
		return context.json({ status: await submitEdit(context.env.DB, user, readId(context), details) });
	})
	.delete('/whiskeys/:id/edit', async (context) => {
		const user = requireUser(context);
		await context.env.DB.prepare('DELETE FROM edits WHERE whiskey_id = ? AND user_id = ?')
			.bind(readId(context), user.id)
			.run();
		return context.json({ ok: true });
	})
	.put('/whiskeys/:id/photo', async (context) => {
		const user = requireUser(context);
		const whiskeyId = readId(context);
		const database = context.env.DB;
		if (!(await findDetails(database, whiskeyId))) fail(404, 'That whiskey is no longer available.');
		const { bytes, contentType } = await readPhoto(context);
		const key = randomToken();
		await context.env.PHOTOS.put(key, bytes, { metadata: { contentType } });
		// Like edits, an admin's photo shows at once and everyone else's waits for approval.
		const [replaced, current] = await database.batch<{ photo_key: string | null }>([
			deletePendingPhoto(database, whiskeyId, user.id),
			database.prepare('SELECT photo_key FROM whiskeys WHERE id = ?').bind(whiskeyId),
			user.isAdmin
				? database.prepare('UPDATE whiskeys SET photo_key = ? WHERE id = ?').bind(key, whiskeyId)
				: database
						.prepare('INSERT INTO photos (whiskey_id, user_id, photo_key) VALUES (?, ?, ?)')
						.bind(whiskeyId, user.id, key)
		]);
		await deleteUnusedPhotos(
			context.env,
			[...replaced.results, ...current.results].map((row) => row.photo_key)
		);
		return context.json({ status: user.isAdmin ? 'applied' : 'pending' });
	})
	.delete('/whiskeys/:id/photo', async (context) => {
		const user = requireUser(context);
		const { results } = await deletePendingPhoto(context.env.DB, readId(context), user.id).all<{
			photo_key: string;
		}>();
		await deleteUnusedPhotos(
			context.env,
			results.map((row) => row.photo_key)
		);
		return context.json({ ok: true });
	})
	.post('/entries', async (context) => {
		const user = requireUser(context);
		const body = await readBody(context);
		const note = readText(body.note, 'Note', NOTE_LENGTH, false);
		const database = context.env.DB;
		const insertEntry = (whiskeyIdSql: string, values: (number | string)[]) =>
			database
				.prepare(
					`INSERT INTO entries (user_id, whiskey_id, position, note, created_at)
					SELECT ?1, ${whiskeyIdSql},
						(SELECT COALESCE(MAX(position), 0) + 1 FROM entries WHERE user_id = ?1), ?2, ?3
					ON CONFLICT DO NOTHING RETURNING id, whiskey_id AS whiskeyId`
				)
				.bind(user.id, note, Date.now(), ...values);

		let created: { id: number; whiskeyId: number } | null | undefined;
		const details = body.details === undefined ? null : readDetails(body.details);
		if (body.whiskeyId === undefined) {
			if (!details) fail(400, 'Choose a whiskey or describe a new one.');
			if (await isDuplicate(database, details)) {
				fail(409, 'That exact bottle is already here. Find it in search and add it from there.');
			}
			const results = await database.batch<{ id: number; whiskeyId: number }>([
				database
					.prepare(
						`INSERT INTO whiskeys (name, distillery, region, country, age, abv, search_text, type, batch,
							created_by, needs_review)
						VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
					)
					.bind(...detailValues(details), user.id, user.isAdmin ? 0 : 1),
				insertEntry('last_insert_rowid()', [])
			]);
			created = results[1]?.results[0];
		} else {
			const whiskeyId = readNumber(body.whiskeyId, 'Whiskey', 1, Number.MAX_SAFE_INTEGER);
			const current = whiskeyId && (await findDetails(database, whiskeyId));
			if (!whiskeyId || !current) fail(404, 'That whiskey is no longer available. Search again.');
			if (!current.type && !details) fail(400, 'Choose a type for this whiskey.');
			created = await insertEntry('?4', [whiskeyId]).first<{ id: number; whiskeyId: number }>();
			// Details sent along with an existing bottle are an edit to it.
			if (created && details) await submitEdit(database, user, whiskeyId, details);
		}
		if (!created) fail(409, 'That bottle is already on your list.');
		return context.json(created, 201);
	})
	.put('/entries/order', async (context) => {
		const user = requireUser(context);
		const { entryIds } = await readBody(context);
		if (!Array.isArray(entryIds) || !entryIds.every(Number.isSafeInteger)) fail(400, 'The order was not valid.');
		const { results } = await context.env.DB.prepare('SELECT id FROM entries WHERE user_id = ?')
			.bind(user.id)
			.all<{ id: number }>();
		const submitted = new Set(entryIds);
		if (submitted.size !== entryIds.length || submitted.size !== results.length) {
			fail(409, 'Your list changed somewhere else. Reload and try again.');
		}
		if (!results.every((row) => submitted.has(row.id))) {
			fail(409, 'Your list changed somewhere else. Reload and try again.');
		}
		await context.env.DB.prepare(
			`UPDATE entries SET position = ranking.key + 1 FROM json_each(?) AS ranking
			WHERE entries.id = ranking.value AND entries.user_id = ?`
		)
			.bind(JSON.stringify(entryIds), user.id)
			.run();
		return context.json({ ok: true });
	})
	.patch('/entries/:id', async (context) => {
		const entry = await findOwnEntry(context);
		const note = readText((await readBody(context)).note, 'Note', NOTE_LENGTH, false);
		await context.env.DB.prepare('UPDATE entries SET note = ? WHERE id = ?').bind(note, entry.id).run();
		return context.json({ ok: true });
	})
	.delete('/entries/:id', async (context) => {
		const entry = await findOwnEntry(context);
		const [pending, , unlisted] = await context.env.DB.batch<{ photo_key: string | null }>([
			deletePendingPhoto(context.env.DB, entry.whiskey_id, entry.user_id),
			context.env.DB.prepare('DELETE FROM entries WHERE id = ?').bind(entry.id),
			...deleteUnlistedWhiskeys(context.env.DB)
		]);
		await deleteUnusedPhotos(
			context.env,
			[...pending.results, ...unlisted.results].map((row) => row.photo_key)
		);
		return context.json({ ok: true });
	})
	.get('/photos/:key', async (context) => {
		const { metadata, value } = await context.env.PHOTOS.getWithMetadata<{ contentType: string }>(
			context.req.param('key'),
			'stream'
		);
		if (!value || !metadata) fail(404, 'That photo is gone.');
		return new Response(value, {
			headers: {
				// Keys are never reused, so browsers can keep a photo for good.
				'Cache-Control': 'private, max-age=31536000, immutable',
				'Content-Security-Policy': "default-src 'none'",
				'Content-Type': metadata.contentType,
				'X-Content-Type-Options': 'nosniff'
			}
		});
	});
