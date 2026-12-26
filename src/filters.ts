import { useLocation, useSearchParams } from 'react-router';

// Kept in the address, so a view survives a refresh or a trip to a bottle's page and back, but each new visit starts
// fresh. Empty values are left out.
export function useFilters() {
	const [filters, setFilters] = useSearchParams();
	const { state } = useLocation();
	const changeFilters = (changes: Record<string, string>) =>
		setFilters(
			(current) => {
				for (const [key, value] of Object.entries(changes)) {
					if (value) current.set(key, value);
					else current.delete(key);
				}
				return current;
			},
			// The state remembers which page someone came from, for the breadcrumbs.
			{ replace: true, state }
		);
	return { changeFilters, filters };
}
