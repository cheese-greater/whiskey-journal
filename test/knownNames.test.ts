import { expect, it } from 'vitest';

import { searchKnownNames } from '../src/knownNames';

const distilleries = ["Michter's", 'The Macallan', "Maker's Mark", 'Mackmyra', "Mitcher's", 'Grábrók'];

it('suggests known names by the start of any word, most used first', () => {
	expect(searchKnownNames(distilleries, 'mi')).toEqual(["Michter's", "Mitcher's"]);
	expect(searchKnownNames(distilleries, 'mac')).toEqual(['The Macallan', 'Mackmyra']);
	expect(searchKnownNames(distilleries, 'MAKERS m')).toEqual(["Maker's Mark"]);
	expect(searchKnownNames(distilleries, 'grab')).toEqual(['Grábrók']);
});

it('suggests nothing for empty, unknown, and finished names', () => {
	expect(searchKnownNames(distilleries, ' ')).toEqual([]);
	expect(searchKnownNames(distilleries, 'New Place')).toEqual([]);
	expect(searchKnownNames(distilleries, "Maker's Mark")).toEqual([]);
});
