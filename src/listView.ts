import type { Entry } from '../shared/types';
import { simplify, type Sort, sortItems } from './sorting';

export interface RankedEntry {
	entry: Entry;
	rank: number;
}

export const SORTS: Record<string, Sort<RankedEntry>> = {
	rank: { directions: ['Best first', 'Best last'], label: 'Rank', read: ({ rank }) => rank },
	name: {
		directions: ['A to Z', 'Z to A'],
		label: 'Name',
		read: ({ entry: { whiskey } }) => `${whiskey.name} ${whiskey.batch ?? ''}`
	},
	proof: {
		directions: ['Strongest first', 'Mildest first'],
		label: 'Proof',
		read: ({ entry }) => entry.whiskey.abv,
		startsHigh: true
	},
	age: {
		directions: ['Oldest first', 'Youngest first'],
		label: 'Age',
		read: ({ entry }) => entry.whiskey.age,
		startsHigh: true
	},
	// Entry ids only ever go up, so they double as the order bottles were added.
	added: {
		directions: ['Newest first', 'Earliest first'],
		label: 'Date added',
		read: ({ entry }) => entry.id,
		startsHigh: true
	}
};

export function arrangeEntries(
	entries: Entry[],
	search: string,
	type: string,
	sort: string,
	isReversed: boolean
): RankedEntry[] {
	const words = simplify(search).split(/\s+/).filter(Boolean);
	const matching = entries
		.map((entry, index) => ({ entry, rank: index + 1 }))
		.filter(({ entry: { note, whiskey } }) => {
			if (type && whiskey.type !== type) return false;
			const { batch, country, distillery, name, region } = whiskey;
			const text = simplify([name, batch, distillery, region, country, whiskey.type, note].join(' '));
			return words.every((word) => text.includes(word));
		});
	return sortItems(matching, SORTS[sort], isReversed);
}
