import { expect, it } from 'vitest';

import { createSimilarFinder } from '../src/similar';

const names = [
	'Elijah Craig Small Batch',
	'Four Roses Small Batch',
	'Teeling Small Batch',
	'Lagavulin 16 Years Old',
	'Eagle Rare 10 Years Old',
	"Maker's Mark"
];
const findSimilar = createSimilarFinder(names.map((name, id) => [id, name, null, 'Distillery', 45]));
const bestMatches = (text: string, excludedId?: number) =>
	findSimilar(text, 0.6, 3, excludedId).map((match) => names[match.id]);

it('finds the intended bottle despite typos and half-typed names', () => {
	expect(bestMatches('Elijah Crag Small Batch')[0]).toBe('Elijah Craig Small Batch');
	expect(bestMatches('Lagavullin')).toEqual(['Lagavulin 16 Years Old']);
	expect(bestMatches('Makers Mark')).toEqual(["Maker's Mark"]);
});

it('stays quiet for short, unrelated, and excluded names', () => {
	expect(bestMatches('El')).toEqual([]);
	expect(bestMatches('Pappy Van Winkle')).toEqual([]);
	expect(bestMatches("Maker's Mark", 5)).toEqual([]);
});
