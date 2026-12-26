import type { IndexedWhiskey } from '../shared/types';

export interface SimilarWhiskey {
	id: number;
	label: string;
	score: number;
}

// Pairs of letters survive typos that whole words do not: "Crag" still shares most of its pairs with "Craig".
function letterPairs(text: string): Set<string> {
	const pairs = new Set<string>();
	const words = text
		.normalize('NFKD')
		.toLowerCase()
		.replace(/[^\p{Letter}\p{Number}\s]/gu, '')
		.split(/\s+/)
		.filter(Boolean);
	for (const word of words) {
		const padded = ` ${word} `;
		for (let index = 0; index < padded.length - 1; index++) pairs.add(padded.slice(index, index + 2));
	}
	return pairs;
}

// Builds a lookup that scores names from 0 to 1. Pairs found in many names, such as those in "Small Batch" or "Years
// Old", count for less than the rare ones that identify a brand.
export function createSimilarFinder(index: IndexedWhiskey[]) {
	const names = index.map((whiskey) => ({ pairs: letterPairs(whiskey[1]), whiskey }));
	const nameCounts = new Map<string, number>();
	for (const { pairs } of names) for (const pair of pairs) nameCounts.set(pair, (nameCounts.get(pair) ?? 0) + 1);
	const weigh = (pair: string) => Math.log((names.length + 1) / (nameCounts.get(pair) ?? 0.5));
	const total = (pairs: Iterable<string>) => {
		let sum = 0;
		for (const pair of pairs) sum += weigh(pair);
		return sum;
	};
	const weighted = names.map((name) => ({ ...name, weight: total(name.pairs) }));

	return (text: string, minimumScore: number, limit: number, excludedId?: number): SimilarWhiskey[] => {
		const pairs = letterPairs(text);
		if (pairs.size < 5) return [];
		const weight = total(pairs);
		return weighted
			.map(({ pairs: candidatePairs, weight: candidateWeight, whiskey }) => {
				const shared = total([...pairs].filter((pair) => candidatePairs.has(pair)));
				// The second part lets a half-typed name match a longer one.
				const score = Math.max((2 * shared) / (weight + candidateWeight), (0.85 * shared) / weight);
				const [id, name, batch, distillery, abv] = whiskey;
				const label = [[name, batch].filter(Boolean).join(' '), distillery, abv && `${abv}% ABV`];
				return { id, label: label.filter(Boolean).join(', '), score };
			})
			.filter(({ id, score }) => score >= minimumScore && id !== excludedId)
			.sort((first, second) => second.score - first.score)
			.slice(0, limit);
	};
}
