import { findCountry } from '../shared/countries';
import { type CurrentUser, WHISKEY_TYPES, type WhiskeyDetails, type WhiskeyType } from '../shared/types';
import { toSearchText } from './catalog';
import { fail, readNumber, readText } from './http';

function readType(value: unknown): WhiskeyType {
	return WHISKEY_TYPES.find((type) => type === value) ?? fail(400, 'Choose a type from the list.');
}

function readCountry(value: unknown): string {
	const country = readText(value, 'Country', 60, false);
	return country && (findCountry(country) ?? fail(400, 'Choose a country from the list.'));
}

export function readDetails(value: unknown): WhiskeyDetails {
	const details = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
	return {
		abv: readNumber(details.abv, 'ABV', 0, 100),
		age: readNumber(details.age, 'Age', 0, 100),
		batch: readText(details.batch, 'Batch', 40, false),
		country: readCountry(details.country),
		distillery: readText(details.distillery, 'Distillery', 100),
		name: readText(details.name, 'Name', 120),
		region: readText(details.region, 'Region', 60, false),
		type: readType(details.type)
	};
}

export function detailValues(details: WhiskeyDetails) {
	return [
		details.name,
		details.distillery,
		details.region || null,
		details.country || null,
		details.age,
		details.abv,
		toSearchText(details.name, details.batch, details.distillery, details.region, details.country),
		details.type,
		details.batch || null
	];
}

export async function findDetails(database: D1Database, whiskeyId: number): Promise<WhiskeyDetails | null> {
	return database
		.prepare(
			`SELECT abv, age, COALESCE(batch, '') AS batch, COALESCE(country, '') AS country, distillery, name, COALESCE(region, '') AS region, type
			FROM whiskeys WHERE id = ?`
		)
		.bind(whiskeyId)
		.first<WhiskeyDetails>();
}

// Batches of one whiskey may share everything but the batch, age, or ABV, so only a match on all of them is a repeat.
export async function isDuplicate(database: D1Database, details: WhiskeyDetails): Promise<boolean> {
	const match = await database
		.prepare(
			`SELECT 1 FROM whiskeys WHERE lower(name) = lower(?) AND lower(distillery) = lower(?)
			AND lower(COALESCE(batch, '')) = lower(?) AND age IS ? AND abv IS ?`
		)
		.bind(details.name, details.distillery, details.batch, details.age, details.abv)
		.first();
	return match !== null;
}

export function applyDetails(database: D1Database, whiskeyId: number, details: WhiskeyDetails): D1PreparedStatement {
	return database
		.prepare(
			`UPDATE whiskeys SET name = ?, distillery = ?, region = ?, country = ?, age = ?, abv = ?, search_text = ?,
				type = ?, batch = ?, is_edited = 1 WHERE id = ?`
		)
		.bind(...detailValues(details), whiskeyId);
}

// Admin edits apply at once. Everyone else's wait for approval, holding only the fields that differ, so approving one
// person's fix never undoes another's.
export async function submitEdit(
	database: D1Database,
	user: CurrentUser,
	whiskeyId: number,
	details: WhiskeyDetails
): Promise<'applied' | 'pending' | 'unchanged'> {
	const current = await findDetails(database, whiskeyId);
	if (!current) fail(404, 'That whiskey is no longer available.');
	const fields = Object.keys(details) as (keyof WhiskeyDetails)[];
	const changed = fields.filter((field) => details[field] !== current[field]);
	if (!changed.length) {
		await database.prepare('DELETE FROM edits WHERE whiskey_id = ? AND user_id = ?').bind(whiskeyId, user.id).run();
		return 'unchanged';
	}
	if (user.isAdmin) {
		await applyDetails(database, whiskeyId, details).run();
		return 'applied';
	}
	const changes = Object.fromEntries(changed.map((field) => [field, details[field]]));
	await database
		.prepare('INSERT OR REPLACE INTO edits (whiskey_id, user_id, changes) VALUES (?, ?, ?)')
		.bind(whiskeyId, user.id, JSON.stringify(changes))
		.run();
	return 'pending';
}
