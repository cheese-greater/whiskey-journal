import type { MemberShelf } from '../shared/types';
import { simplify, type Sort, sortItems } from './sorting';

export const SHELF_SORTS: Record<string, Sort<MemberShelf>> = {
	name: { directions: ['A to Z', 'Z to A'], label: 'Name', read: (member) => member.displayName },
	bottles: {
		directions: ['Most first', 'Fewest first'],
		label: 'Bottles',
		read: (member) => member.entryCount,
		startsHigh: true
	}
};

interface ShelfFilters {
	isReversed: boolean;
	onlyFavorites: boolean;
	search: string;
	sort: string;
}

export function arrangeShelves(
	members: MemberShelf[],
	{ isReversed, onlyFavorites, search, sort }: ShelfFilters
): MemberShelf[] {
	const wanted = simplify(search).trim();
	const matching = members.filter(
		({ displayName, isFavorite, username }) =>
			(isFavorite || !onlyFavorites) && [displayName, username].some((name) => simplify(name).includes(wanted))
	);
	return sortItems(matching, SHELF_SORTS[sort], isReversed);
}
