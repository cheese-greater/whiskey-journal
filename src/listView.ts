import type { Entry } from '../shared/types';

export interface RankedEntry {
	entry: Entry;
	rank: number;
}

type Compare = (first: Entry, second: Entry) => number;

// Bottles missing the value go last, whichever way the rest are ordered.
function highestFirst(read: (entry: Entry) => number | null): Compare {
	return (first, second) => (read(second) ?? -1) - (read(first) ?? -1);
}

const byName: Compare = (first, second) =>
	`${first.whiskey.name} ${first.whiskey.batch ?? ''}`.localeCompare(
		`${second.whiskey.name} ${second.whiskey.batch ?? ''}`,
		undefined,
		{ numeric: true, sensitivity: 'base' }
	);

export const SORTS: Record<string, { compare: Compare | null; label: string }> = {
	rank: { compare: null, label: 'Rank' },
	name: { compare: byName, label: 'Name' },
	proof: { compare: highestFirst((entry) => entry.whiskey.abv), label: 'Highest proof' },
	age: { compare: highestFirst((entry) => entry.whiskey.age), label: 'Oldest' },
	// Entry ids only ever go up, so they double as the order bottles were added.
	added: { compare: highestFirst((entry) => entry.id), label: 'Recently added' }
};

function simplify(text: string): string {
	return text
		.normalize('NFKD')
		.toLowerCase()
		.replace(/[^\p{Letter}\p{Number}\s]/gu, '');
}

export function arrangeEntries(entries: Entry[], search: string, type: string, sort: string): RankedEntry[] {
	const words = simplify(search).split(/\s+/).filter(Boolean);
	const matching = entries
		.map((entry, index) => ({ entry, rank: index + 1 }))
		.filter(({ entry: { note, whiskey } }) => {
			if (type && whiskey.type !== type) return false;
			const { batch, country, distillery, name, region } = whiskey;
			const text = simplify([name, batch, distillery, region, country, whiskey.type, note].join(' '));
			return words.every((word) => text.includes(word));
		});
	const compare = SORTS[sort]?.compare;
	return compare ? matching.sort((first, second) => compare(first.entry, second.entry)) : matching;
}
