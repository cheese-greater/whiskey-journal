import { expect, it } from 'vitest';

import type { MemberShelf } from '../shared/types';
import { arrangeShelves } from '../src/shelfView';

const shelf = (displayName: string, username: string, entryCount: number, isFavorite = false): MemberShelf => ({
	displayName,
	entries: [],
	entryCount,
	isFavorite,
	username
});
const members = [shelf('Marcus', 'marcus', 3), shelf('alex', 'lex_99', 9, true), shelf('José', 'jose', 3, true)];
const everyone = { isReversed: false, onlyFavorites: false, search: '', sort: 'bottles' };
const names = (filters: Partial<typeof everyone>) =>
	arrangeShelves(members, { ...everyone, ...filters }).map((member) => member.displayName);

it('sorts shelves both ways, keeping the joining order for ties', () => {
	expect(names({})).toEqual(['alex', 'Marcus', 'José']);
	expect(names({ isReversed: true })).toEqual(['Marcus', 'José', 'alex']);
	expect(names({ sort: 'name' })).toEqual(['alex', 'José', 'Marcus']);
	expect(names({ isReversed: true, sort: 'name' })).toEqual(['Marcus', 'José', 'alex']);
});

it('finds people by either name, and favorites on request', () => {
	expect(names({ search: ' JOSE ' })).toEqual(['José']);
	expect(names({ search: 'lex_9' })).toEqual(['alex']);
	expect(names({ onlyFavorites: true })).toEqual(['alex', 'José']);
	expect(names({ onlyFavorites: true, search: 'marcus' })).toEqual([]);
});
