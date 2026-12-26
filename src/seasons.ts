export const SEASONS = [
	'christmas',
	'newyear',
	'valentine',
	'stpatrick',
	'easter',
	'fourthofjuly',
	'halloween',
	'thanksgiving'
] as const;
export type Season = (typeof SEASONS)[number];

export const GREETINGS: Record<Season, string> = {
	christmas: 'Merry Christmas!',
	easter: 'Happy Easter!',
	fourthofjuly: 'Happy Fourth of July!',
	halloween: 'Happy Halloween!',
	newyear: 'Happy New Year!',
	stpatrick: "Happy St. Patrick's Day!",
	thanksgiving: 'Happy Thanksgiving!',
	valentine: "Happy Valentine's Day!"
};

function addDays(date: Date, days: number): Date {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

// The Western date, by the Anonymous Gregorian algorithm (Meeus/Jones/Butcher).
export function easterSunday(year: number): Date {
	const yearInMoonCycle = year % 19;
	const century = Math.floor(year / 100);
	const yearInCentury = year % 100;
	const moonDrift = Math.floor((century - Math.floor((century + 8) / 25) + 1) / 3);
	const daysToFullMoon = (19 * yearInMoonCycle + century - Math.floor(century / 4) - moonDrift + 15) % 30;
	const daysToSunday =
		(32 + 2 * (century % 4) + 2 * Math.floor(yearInCentury / 4) - daysToFullMoon - (yearInCentury % 4)) % 7;
	const lateEasterCorrection = Math.floor((yearInMoonCycle + 11 * daysToFullMoon + 22 * daysToSunday) / 451);
	return new Date(year, 2, 22 + daysToFullMoon + daysToSunday - 7 * lateEasterCorrection);
}

// The fourth Thursday of November.
function thanksgivingDay(year: number): Date {
	const firstWeekday = new Date(year, 10, 1).getDay();
	return new Date(year, 10, 22 + ((4 - firstWeekday + 7) % 7));
}

// The same calendar as eager.party, by the visitor's own date.
export function seasonFor(now: Date): Season | null {
	const today = addDays(now, 0);
	const year = today.getFullYear();
	const month = today.getMonth() + 1;
	const day = today.getDate();
	const easter = easterSunday(year);
	if ((month === 12 && day >= 26) || (month === 1 && day <= 6)) return 'newyear';
	if (month === 12) return 'christmas';
	if (month === 2 && day <= 14) return 'valentine';
	if (month === 3 && day >= 14 && day <= 17) return 'stpatrick';
	if (today >= easter && today <= addDays(easter, 7)) return 'easter';
	if (month === 7 && day <= 4) return 'fourthofjuly';
	if (month === 10) return 'halloween';
	if (month === 11 && today <= addDays(thanksgivingDay(year), 3)) return 'thanksgiving';
	return null;
}

// Adding ?season=halloween to the address previews one until the page is reloaded without it.
const requested = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('season');
const previewed = SEASONS.find((season) => season === requested);

export function currentSeason(): Season | null {
	return previewed ?? seasonFor(new Date());
}
