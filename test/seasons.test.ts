import { expect, it } from 'vitest';

import { easterSunday, seasonFor } from '../src/seasons';

it('changes with the holidays and rests in between', () => {
	const on = (year: number, month: number, day: number) => seasonFor(new Date(year, month - 1, day, 23, 59));
	expect([on(2026, 12, 1), on(2026, 12, 25)]).toEqual(['christmas', 'christmas']);
	expect([on(2026, 12, 26), on(2027, 1, 6), on(2027, 1, 7)]).toEqual(['newyear', 'newyear', null]);
	expect([on(2027, 1, 31), on(2027, 2, 1), on(2027, 2, 14), on(2027, 2, 15)]).toEqual([
		null,
		'valentine',
		'valentine',
		null
	]);
	expect([on(2027, 3, 13), on(2027, 3, 14), on(2027, 3, 17), on(2027, 3, 18)]).toEqual([
		null,
		'stpatrick',
		'stpatrick',
		null
	]);
	expect([on(2027, 3, 27), on(2027, 3, 28), on(2027, 4, 4), on(2027, 4, 5)]).toEqual([
		null,
		'easter',
		'easter',
		null
	]);
	expect([on(2027, 7, 1), on(2027, 7, 4), on(2027, 7, 5)]).toEqual(['fourthofjuly', 'fourthofjuly', null]);
	expect([on(2027, 9, 30), on(2027, 10, 1), on(2027, 10, 31)]).toEqual([null, 'halloween', 'halloween']);
	expect([on(2027, 11, 1), on(2027, 11, 28), on(2027, 11, 29)]).toEqual(['thanksgiving', 'thanksgiving', null]);
	expect(easterSunday(2038)).toEqual(new Date(2038, 3, 25));
});
