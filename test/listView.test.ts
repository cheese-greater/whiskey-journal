import { expect, it } from 'vitest';

import type { Entry, Whiskey } from '../shared/types';
import { arrangeEntries } from '../src/listView';

const bottle = (id: number, whiskey: Partial<Whiskey>): Entry => ({
	id,
	note: id === 1 ? 'Campfire' : '',
	position: id,
	whiskey: {
		abv: null,
		age: null,
		batch: null,
		country: null,
		distillery: 'D',
		id,
		imageUrl: null,
		name: '',
		region: null,
		type: 'Bourbon',
		...whiskey
	}
});
const entries = [
	bottle(1, { abv: 43, age: 16, name: 'Lagavulin', type: 'Scotch' }),
	bottle(3, { abv: 60, name: "Maker's Mark", region: 'Kentucky' }),
	bottle(2, { age: 10, name: 'eagle rare' })
];
const ranks = (search: string, type: string, sort: string, isReversed = false) =>
	arrangeEntries(entries, search, type, sort, isReversed).map((item) => item.rank);

it('sorts without changing ranks and puts missing values last', () => {
	expect(ranks('', '', 'rank')).toEqual([1, 2, 3]);
	expect(ranks('', '', 'name')).toEqual([3, 1, 2]);
	expect(ranks('', '', 'proof')).toEqual([2, 1, 3]);
	expect(ranks('', '', 'age')).toEqual([1, 3, 2]);
	expect(ranks('', '', 'added')).toEqual([2, 3, 1]);
});

it('reverses every sort but still puts missing values last', () => {
	expect(ranks('', '', 'rank', true)).toEqual([3, 2, 1]);
	expect(ranks('', '', 'name', true)).toEqual([2, 1, 3]);
	expect(ranks('', '', 'proof', true)).toEqual([1, 2, 3]);
	expect(ranks('', '', 'age', true)).toEqual([3, 1, 2]);
	expect(ranks('', '', 'added', true)).toEqual([1, 3, 2]);
});

it('filters by type and by words anywhere in the bottle or note', () => {
	expect(ranks('', 'Bourbon', 'rank')).toEqual([2, 3]);
	expect(ranks('makers kentucky', '', 'rank')).toEqual([2]);
	expect(ranks('campfire', '', 'rank')).toEqual([1]);
	expect(ranks('campfire', 'Bourbon', 'rank')).toEqual([]);
});
