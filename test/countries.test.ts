import { expect, it } from 'vitest';

import { COUNTRIES, findCountry, PINNED_COUNTRIES, searchCountries } from '../shared/countries';
import { readCatalogCountry } from '../worker/catalog';

it('pins the main whiskey countries above an alphabetical list without repeats', () => {
	const others = COUNTRIES.slice(PINNED_COUNTRIES.length);
	expect(COUNTRIES[0]).toBe('United States');
	expect(others).toEqual([...others].sort());
	expect(new Set(COUNTRIES).size).toBe(COUNTRIES.length);
	expect(COUNTRIES.every((country) => country === country.trim() && country)).toBeTruthy();
	expect(searchCountries('')).toEqual(COUNTRIES);
});

it('finds countries by partial and other names', () => {
	expect(searchCountries('usa')).toEqual(['United States']);
	expect(searchCountries('ir')).toEqual(['Ireland', 'Iran', 'Iraq', 'Northern Ireland']);
	expect(searchCountries('jap')).toEqual(['Japan']);
	expect(searchCountries('zealand')).toEqual(['New Zealand']);
	expect(searchCountries('whiskeyland')).toEqual([]);
	expect(findCountry('U.S.A.')).toBe('United States');
	expect(findCountry('Scot')).toBeNull();
});

it('reads the catalog spellings', () => {
	expect(['America', 'USA', 'Scotland/Iceland', 'Nowhere', null].map(readCatalogCountry)).toEqual([
		'United States',
		'United States',
		'Scotland',
		null,
		null
	]);
});
