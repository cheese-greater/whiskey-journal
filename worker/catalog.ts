import { findCountry } from '../shared/countries';
import type { WhiskeyType } from '../shared/types';

const CATALOG_URL = 'https://nzopuawtbskeanljyonb.supabase.co/functions/v1/public-api/whiskies';
const IMAGE_HOST = 'nzopuawtbskeanljyonb.supabase.co';
// Free Workers allow 50 subrequests per run, so this leaves plenty of room while covering at least 1,600 bottles.
const MAX_PAGES = 20;

interface CatalogWhiskey {
	abv: number | null;
	age: number | null;
	country: string | null;
	distillery: string | null;
	id: string;
	image_url: string | null;
	name?: string;
	// The live API returns "nickname" although its documentation says "name".
	nickname?: string;
	region: string | null;
	release_year?: number | null;
}

export function toSearchText(...parts: (string | null | undefined)[]): string {
	return parts
		.filter(Boolean)
		.join(' ')
		.normalize('NFKD')
		.toLowerCase()
		.replace(/[^\p{Letter}\p{Number}\s-]/gu, '')
		.replace(/[\s-]+/g, ' ')
		.trim();
}

const TYPE_BY_COUNTRY: Record<string, WhiskeyType> = {
	canada: 'Canadian',
	ireland: 'Irish',
	japan: 'Japanese',
	scotland: 'Scotch'
};

// DramLog has no spirit type. This fills in only what the country or name states outright, and leaves the rest blank
// for members to set.
export function inferType(name: string, country: string | null): WhiskeyType | null {
	const place = country?.trim().toLowerCase() ?? '';
	if (place !== 'usa' && place !== 'united states') return TYPE_BY_COUNTRY[place] ?? null;
	const isBourbon = /\bbourbon\b/i.test(name);
	const isRye = /\brye\b/i.test(name);
	if (isBourbon === isRye) return null;
	return isBourbon ? 'Bourbon' : 'Rye';
}

// A catalog bottle can name two countries, such as "Scotland/Iceland". The first one is kept.
export function readCatalogCountry(value: string | null): string | null {
	return value && findCountry(value.split('/')[0]);
}

function safeImageUrl(value: string | null): string | null {
	const url = value ? URL.parse(value) : null;
	return url?.protocol === 'https:' && url.hostname === IMAGE_HOST ? url.href : null;
}

export async function syncCatalog(database: D1Database): Promise<number> {
	const pageSize = 100;
	// Details an admin has approved a change to belong to this site now, so the catalog no longer overwrites them.
	const refreshedColumns = ['name', 'distillery', 'region', 'country', 'age', 'abv', 'batch', 'search_text']
		.map((column) => `${column} = IIF(is_edited, whiskeys.${column}, excluded.${column})`)
		.join(', ');
	// Saved together at the end, so a failed download never leaves part of the catalog behind.
	const pageInserts: D1PreparedStatement[] = [];
	let synced = 0;
	let pageCount = 1;
	for (let page = 1; page <= Math.min(pageCount, MAX_PAGES); page++) {
		const response = await fetch(`${CATALOG_URL}?limit=${pageSize}&page=${page}`);
		if (!response.ok) throw new Error(`Catalog returned ${response.status} for page ${page}`);
		const body = await response.json<{ data: CatalogWhiskey[]; meta: { pages: number } }>();
		pageCount = body.meta.pages;
		const rows = body.data.flatMap((whiskey) => {
			const name = whiskey.nickname ?? whiskey.name;
			if (!name || !whiskey.id) return [];
			const country = readCatalogCountry(whiskey.country);
			const distillery = whiskey.distillery ?? '';
			const year = whiskey.release_year ? String(whiskey.release_year) : '';
			// Many names already end in their year, and repeating it would read badly.
			const batch = year && !name.includes(year) ? year : null;
			return [
				{
					abv: whiskey.abv,
					age: whiskey.age,
					batch,
					country,
					distillery,
					externalId: whiskey.id,
					imageUrl: safeImageUrl(whiskey.image_url),
					name,
					region: whiskey.region,
					searchText: toSearchText(name, batch, distillery, whiskey.region, country),
					type: inferType(name, country)
				}
			];
		});
		pageInserts.push(
			database
				.prepare(
					`INSERT INTO whiskeys (external_id, name, distillery, region, country, age, abv, external_image_url,
					search_text, type, batch)
				SELECT value ->> 'externalId', value ->> 'name', value ->> 'distillery', value ->> 'region',
					value ->> 'country', value ->> 'age', value ->> 'abv', value ->> 'imageUrl', value ->> 'searchText',
					value ->> 'type', value ->> 'batch'
				FROM json_each(?) WHERE value ->> 'externalId' NOT IN (SELECT external_id FROM merged_catalog)
				ON CONFLICT (external_id) DO UPDATE SET external_image_url = excluded.external_image_url,
					type = IIF(is_edited, whiskeys.type, COALESCE(whiskeys.type, excluded.type)),
					${refreshedColumns}`
				)
				.bind(JSON.stringify(rows))
		);
		synced += rows.length;
	}
	if (pageInserts.length) await database.batch(pageInserts);
	return synced;
}
