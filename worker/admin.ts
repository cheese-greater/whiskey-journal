import { Hono } from 'hono';
import type { AdminOverview, BottleReview, EditReview, PhotoReview, WhiskeyDetails } from '../shared/types';
import { randomToken, sha256 } from './auth';
import { syncCatalog } from './catalog';
import { applyDetails, findDetails } from './edits';
import { type AppEnvironment, fail, readBody, readId, readText, requireAdmin } from './http';
import {
	deleteUnlistedWhiskeys,
	deleteUnusedPhotos,
	photoUrl,
	toWhiskey,
	WHISKEY_COLUMNS,
	type WhiskeyRow
} from './lists';

const INVITE_LIFETIME = 7 * 24 * 60 * 60 * 1000;

async function createLink(database: D1Database, label: string, userId: number | null): Promise<{ path: string }> {
	const token = randomToken();
	await database
		.prepare('INSERT INTO invites (token_hash, label, user_id, expires_at) VALUES (?, ?, ?, ?)')
		.bind(await sha256(token), label, userId, Date.now() + INVITE_LIFETIME)
		.run();
	return { path: `/join/${token}` };
}

export const adminRoutes = new Hono<AppEnvironment>()
	.use(async (context, next) => {
		requireAdmin(context);
		await next();
	})
	.get('/', async (context) => {
		const database = context.env.DB;
		const now = Date.now();
		const [, invites, members, catalog] = await database.batch<Record<string, number | string | null>>([
			database.prepare('DELETE FROM invites WHERE expires_at <= ?').bind(now),
			database.prepare('SELECT id, label, user_id, expires_at FROM invites ORDER BY id DESC'),
			database.prepare(
				`SELECT users.id, username, display_name, is_admin, COUNT(entries.id) AS entry_count FROM users
				LEFT JOIN entries ON entries.user_id = users.id GROUP BY users.id ORDER BY users.id`
			),
			database.prepare('SELECT COUNT(*) AS total FROM whiskeys WHERE external_id IS NOT NULL')
		]);
		return context.json<AdminOverview>({
			catalogCount: Number(catalog.results[0]?.total ?? 0),
			invites: invites.results.map((row) => ({
				expiresAt: Number(row.expires_at),
				id: Number(row.id),
				kind: row.user_id === null ? 'invite' : 'reset',
				label: String(row.label)
			})),
			members: members.results.map((row) => ({
				displayName: String(row.display_name),
				entryCount: Number(row.entry_count),
				id: Number(row.id),
				isAdmin: row.is_admin === 1,
				username: String(row.username)
			}))
		});
	})
	.post('/invites', async (context) => {
		const label = readText((await readBody(context)).label, "Friend's name", 40);
		return context.json(await createLink(context.env.DB, label, null), 201);
	})
	.delete('/invites/:id', async (context) => {
		await context.env.DB.prepare('DELETE FROM invites WHERE id = ?').bind(readId(context)).run();
		return context.json({ ok: true });
	})
	.post('/members/:id/reset', async (context) => {
		const member = await context.env.DB.prepare('SELECT id, display_name FROM users WHERE id = ?')
			.bind(readId(context))
			.first<{ display_name: string; id: number }>();
		if (!member) fail(404, 'That member no longer exists.');
		return context.json(await createLink(context.env.DB, member.display_name, member.id), 201);
	})
	.delete('/members/:id', async (context) => {
		const memberId = readId(context);
		if (memberId === requireAdmin(context).id) fail(400, 'You cannot remove yourself.');
		const database = context.env.DB;
		const [photos, , unlisted] = await database.batch<{ photo_key: string | null }>([
			database.prepare('SELECT photo_key FROM photos WHERE user_id = ?').bind(memberId),
			database.prepare('DELETE FROM users WHERE id = ?').bind(memberId),
			...deleteUnlistedWhiskeys(database)
		]);
		await deleteUnusedPhotos(
			context.env,
			[...photos.results, ...unlisted.results].map((row) => row.photo_key)
		);
		return context.json({ ok: true });
	})
	.get('/bottles', async (context) => {
		const { results } = await context.env.DB.prepare(
			`SELECT ${WHISKEY_COLUMNS}, display_name, username FROM whiskeys
			LEFT JOIN users ON users.id = whiskeys.created_by WHERE needs_review = 1 ORDER BY whiskeys.id`
		).all<WhiskeyRow & { display_name: string | null; username: string | null }>();
		return context.json<BottleReview[]>(
			results.map((row) => ({
				addedBy: row.display_name,
				addedByUsername: row.username,
				whiskey: toWhiskey(row)
			}))
		);
	})
	.put('/bottles/:id', async (context) => {
		await context.env.DB.prepare('UPDATE whiskeys SET needs_review = 0 WHERE id = ?').bind(readId(context)).run();
		return context.json({ ok: true });
	})
	// Moves everyone from one bottle to another, then deletes the first. The batch is one transaction, so a failure
	// part of the way through changes nothing.
	.post('/bottles/:id/merge', async (context) => {
		const fromId = readId(context);
		const { intoId } = await readBody(context);
		if (typeof intoId !== 'number' || !Number.isSafeInteger(intoId) || intoId === fromId) {
			fail(400, 'Choose a different bottle to keep.');
		}
		const database = context.env.DB;
		if (!(await findDetails(database, fromId)) || !(await findDetails(database, intoId))) {
			fail(404, 'One of those bottles no longer exists. Reload and try again.');
		}
		const [photos] = await database.batch<{ photo_key: string | null }>([
			database
				.prepare(
					`SELECT photo_key FROM photos WHERE whiskey_id = ?1
					UNION SELECT photo_key FROM whiskeys WHERE id = ?1`
				)
				.bind(fromId),
			// People who list both keep one entry, with the better rank and both notes.
			database
				.prepare(
					`UPDATE entries SET position = min(entries.position, copy.position),
						note = CASE WHEN copy.note IN ('', entries.note) THEN entries.note
							WHEN entries.note = '' THEN copy.note ELSE entries.note || char(10) || copy.note END
					FROM entries AS copy
					WHERE entries.whiskey_id = ?2 AND copy.whiskey_id = ?1 AND copy.user_id = entries.user_id`
				)
				.bind(fromId, intoId),
			database
				.prepare(
					`DELETE FROM entries WHERE whiskey_id = ?1
					AND user_id IN (SELECT user_id FROM entries WHERE whiskey_id = ?2)`
				)
				.bind(fromId, intoId),
			database.prepare('UPDATE entries SET whiskey_id = ?2 WHERE whiskey_id = ?1').bind(fromId, intoId),
			// Someone who sent a photo of both keeps the one for the bottle that stays.
			database.prepare('UPDATE OR IGNORE photos SET whiskey_id = ?2 WHERE whiskey_id = ?1').bind(fromId, intoId),
			// The kept bottle takes over the copy's chosen photo and type only where it has none.
			database
				.prepare(
					`UPDATE whiskeys SET type = COALESCE(whiskeys.type, copy.type),
						photo_key = CASE WHEN whiskeys.external_image_url IS NULL
							THEN COALESCE(whiskeys.photo_key, copy.photo_key) ELSE whiskeys.photo_key END
					FROM whiskeys AS copy WHERE whiskeys.id = ?2 AND copy.id = ?1`
				)
				.bind(fromId, intoId),
			database
				.prepare(
					`INSERT OR IGNORE INTO merged_catalog (external_id)
					SELECT external_id FROM whiskeys WHERE id = ? AND external_id IS NOT NULL`
				)
				.bind(fromId),
			database.prepare('DELETE FROM whiskeys WHERE id = ?').bind(fromId)
		]);
		await deleteUnusedPhotos(
			context.env,
			photos.results.map((row) => row.photo_key)
		);
		return context.json({ ok: true });
	})
	.get('/edits', async (context) => {
		const { results } = await context.env.DB.prepare(
			`SELECT edits.id, changes, display_name, abv, age, COALESCE(batch, '') AS batch, COALESCE(country, '') AS country, distillery, name,
				COALESCE(region, '') AS region, type
			FROM edits JOIN whiskeys ON whiskeys.id = edits.whiskey_id JOIN users ON users.id = edits.user_id
			ORDER BY edits.id`
		).all<WhiskeyDetails & { changes: string; display_name: string; id: number }>();
		return context.json<EditReview[]>(
			results.map((row) => {
				const changes = JSON.parse(row.changes) as Partial<WhiskeyDetails>;
				const fields = Object.keys(changes) as (keyof WhiskeyDetails)[];
				return {
					changes: fields
						.map((field) => ({ field, from: row[field], to: changes[field] ?? null }))
						.filter((change) => change.from !== change.to),
					displayName: row.display_name,
					distillery: row.distillery,
					id: row.id,
					name: row.name
				};
			})
		);
	})
	.put('/edits/:id', async (context) => {
		const editId = readId(context);
		const { approve } = await readBody(context);
		if (typeof approve !== 'boolean') fail(400, 'Choose whether to approve the edit.');
		const database = context.env.DB;
		const edit = await database
			.prepare('SELECT whiskey_id, changes FROM edits WHERE id = ?')
			.bind(editId)
			.first<{ changes: string; whiskey_id: number }>();
		const current = edit && (await findDetails(database, edit.whiskey_id));
		if (!current) fail(409, 'That edit was changed or withdrawn. Reload to see the latest.');
		const remove = database.prepare('DELETE FROM edits WHERE id = ?').bind(editId);
		await database.batch(
			approve
				? [applyDetails(database, edit.whiskey_id, { ...current, ...JSON.parse(edit.changes) }), remove]
				: [remove]
		);
		return context.json({ ok: true });
	})
	.get('/photos', async (context) => {
		const { results } = await context.env.DB.prepare(
			`SELECT whiskeys.id, name, distillery, external_image_url, whiskeys.photo_key AS chosen_photo_key,
				photos.photo_key, display_name
			FROM photos JOIN whiskeys ON whiskeys.id = photos.whiskey_id JOIN users ON users.id = photos.user_id
			ORDER BY name, whiskeys.id, photos.id`
		).all<{
			chosen_photo_key: string | null;
			display_name: string;
			distillery: string;
			external_image_url: string | null;
			id: number;
			name: string;
			photo_key: string;
		}>();
		const reviews = new Map<number, PhotoReview>();
		for (const row of results) {
			const review = reviews.get(row.id) ?? {
				currentUrl: photoUrl(row.chosen_photo_key) ?? row.external_image_url,
				distillery: row.distillery,
				name: row.name,
				submissions: [],
				whiskeyId: row.id
			};
			review.submissions.push({
				displayName: row.display_name,
				key: row.photo_key,
				url: `/api/photos/${row.photo_key}`
			});
			reviews.set(row.id, review);
		}
		return context.json<PhotoReview[]>([...reviews.values()]);
	})
	// Uses chosenKey as the bottle's photo, or keeps the current one when it is null, then deletes the other
	// reviewed photos. Only reviewedKeys are cleared, so a photo sent in meanwhile stays in the queue.
	.put('/photos/:id', async (context) => {
		const whiskeyId = readId(context);
		const { chosenKey, reviewedKeys } = await readBody(context);
		const isKey = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
		if (!Array.isArray(reviewedKeys) || !reviewedKeys.every(isKey)) fail(400, 'The photos were not valid.');
		if (chosenKey !== null && !(isKey(chosenKey) && reviewedKeys.includes(chosenKey))) {
			fail(400, 'The photos were not valid.');
		}
		const database = context.env.DB;
		const [previous, chosen] = await database.batch<{ photo_key: string | null }>([
			database.prepare('SELECT photo_key FROM whiskeys WHERE id = ?').bind(whiskeyId),
			database
				.prepare(
					`UPDATE whiskeys SET photo_key = COALESCE(?1, photo_key) WHERE id = ?2 AND (?1 IS NULL
						OR EXISTS (SELECT 1 FROM photos WHERE whiskey_id = ?2 AND photos.photo_key = ?1))
					RETURNING photo_key`
				)
				.bind(chosenKey, whiskeyId),
			database
				.prepare(
					`DELETE FROM photos WHERE whiskey_id = ?2
					AND photo_key IN (SELECT value FROM json_each(?3))
					AND (?1 IS NULL OR EXISTS (SELECT 1 FROM whiskeys WHERE id = ?2 AND whiskeys.photo_key = ?1))`
				)
				.bind(chosenKey, whiskeyId, JSON.stringify(reviewedKeys))
		]);
		if (!chosen.results.length) fail(409, 'That photo was removed or replaced. Reload and choose again.');
		await deleteUnusedPhotos(context.env, [...reviewedKeys, previous.results[0]?.photo_key ?? null]);
		return context.json({ ok: true });
	})
	// The catalog is a starting point. Loading it again would undo corrections, so it only loads into an empty one.
	.post('/catalog', async (context) => {
		const loaded = await context.env.DB.prepare(
			'SELECT 1 FROM whiskeys WHERE external_id IS NOT NULL LIMIT 1'
		).first();
		if (loaded) fail(409, 'The catalog is already loaded.');
		const synced = await syncCatalog(context.env.DB).catch((error) => {
			console.error('Catalog sync failed', error);
			fail(502, 'DramLog could not be reached. Your lists are unaffected; try again later.');
		});
		return context.json({ synced });
	});
