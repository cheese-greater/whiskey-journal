import { useState } from 'react';

import type { MemberShelf } from '../shared/types';
import { errorMessage, request } from './api';

// Stars change right away and are saved behind the scenes. A failed save puts the star back.
export function useFavorites() {
	const [error, setError] = useState('');
	const [changes, setChanges] = useState<Record<string, boolean>>({});
	const withChanges = (member: MemberShelf): MemberShelf => ({
		...member,
		isFavorite: changes[member.username] ?? member.isFavorite
	});
	const toggle = async ({ isFavorite, username }: MemberShelf) => {
		const show = (value: boolean) => setChanges((current) => ({ ...current, [username]: value }));
		setError('');
		show(!isFavorite);
		try {
			await request(isFavorite ? 'DELETE' : 'PUT', `/members/${encodeURIComponent(username)}/favorite`);
		} catch (caught) {
			show(isFavorite);
			setError(errorMessage(caught));
		}
	};
	return { error, toggle, withChanges };
}
