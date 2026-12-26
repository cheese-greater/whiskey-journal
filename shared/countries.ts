// The countries most whiskeys come from, shown above the rest.
export const PINNED_COUNTRIES = ['United States', 'Scotland', 'Ireland', 'Japan', 'Canada'];

// Every country, plus the four nations of the United Kingdom because whiskeys are labeled by nation.
const OTHER_COUNTRIES =
	`Afghanistan|Albania|Algeria|Andorra|Angola|Antigua and Barbuda|Argentina|Armenia|Australia|Austria
Azerbaijan|Bahamas|Bahrain|Bangladesh|Barbados|Belarus|Belgium|Belize|Benin|Bhutan|Bolivia|Bosnia and Herzegovina
Botswana|Brazil|Brunei|Bulgaria|Burkina Faso|Burundi|Cambodia|Cameroon|Cape Verde|Central African Republic|Chad
Chile|China|Colombia|Comoros|Costa Rica|Croatia|Cuba|Cyprus|Czech Republic|Democratic Republic of the Congo|Denmark
Djibouti|Dominica|Dominican Republic|East Timor|Ecuador|Egypt|El Salvador|England|Equatorial Guinea|Eritrea|Estonia
Eswatini|Ethiopia|Fiji|Finland|France|Gabon|Gambia|Georgia|Germany|Ghana|Greece|Grenada|Guatemala|Guinea|Guinea-Bissau
Guyana|Haiti|Honduras|Hungary|Iceland|India|Indonesia|Iran|Iraq|Israel|Italy|Ivory Coast|Jamaica|Jordan
Kazakhstan|Kenya|Kiribati|Kosovo|Kuwait|Kyrgyzstan|Laos|Latvia|Lebanon|Lesotho|Liberia|Libya|Liechtenstein|Lithuania
Luxembourg|Madagascar|Malawi|Malaysia|Maldives|Mali|Malta|Marshall Islands|Mauritania|Mauritius|Mexico|Micronesia
Moldova|Monaco|Mongolia|Montenegro|Morocco|Mozambique|Myanmar|Namibia|Nauru|Nepal|Netherlands|New Zealand|Nicaragua
Niger|Nigeria|North Korea|North Macedonia|Northern Ireland|Norway|Oman|Pakistan|Palau|Palestine|Panama|Papua New Guinea
Paraguay|Peru|Philippines|Poland|Portugal|Qatar|Republic of the Congo|Romania|Russia|Rwanda|Saint Kitts and Nevis
Saint Lucia|Saint Vincent and the Grenadines|Samoa|San Marino|Sao Tome and Principe|Saudi Arabia|Senegal|Serbia
Seychelles|Sierra Leone|Singapore|Slovakia|Slovenia|Solomon Islands|Somalia|South Africa|South Korea|South Sudan|Spain
Sri Lanka|Sudan|Suriname|Sweden|Switzerland|Syria|Taiwan|Tajikistan|Tanzania|Thailand|Togo|Tonga|Trinidad and Tobago
Tunisia|Turkey|Turkmenistan|Tuvalu|Uganda|Ukraine|United Arab Emirates|United Kingdom|Uruguay|Uzbekistan|Vanuatu
Vatican City|Venezuela|Vietnam|Wales|Yemen|Zambia|Zimbabwe`.split(/[|\n]/);

export const COUNTRIES = [...PINNED_COUNTRIES, ...OTHER_COUNTRIES];

const OTHER_NAMES: Record<string, string[]> = {
	'Czech Republic': ['czechia'],
	'East Timor': ['timor-leste'],
	Eswatini: ['swaziland'],
	'Ivory Coast': ["cote d'ivoire"],
	Myanmar: ['burma'],
	Netherlands: ['holland'],
	Turkey: ['turkiye'],
	'United Arab Emirates': ['uae'],
	'United Kingdom': ['uk', 'great britain'],
	'United States': ['usa', 'us', 'america', 'united states of america']
};

function simplify(text: string): string {
	return text
		.normalize('NFKD')
		.replace(/[\u0300-\u036f.]/g, '')
		.trim()
		.toLowerCase();
}

function namesFor(country: string): string[] {
	return [simplify(country), ...(OTHER_NAMES[country] ?? [])];
}

// Matches a full name, or another common name such as "USA".
export function findCountry(text: string): string | null {
	const wanted = simplify(text);
	return COUNTRIES.find((country) => namesFor(country).includes(wanted)) ?? null;
}

// Pinned countries come first, then countries that start with the text, then those with a later word that does.
export function searchCountries(text: string): string[] {
	const wanted = simplify(text);
	const startsWithText = COUNTRIES.filter((country) => namesFor(country).some((name) => name.startsWith(wanted)));
	const hasLaterWord = COUNTRIES.filter(
		(country) => !startsWithText.includes(country) && namesFor(country).some((name) => name.includes(` ${wanted}`))
	);
	const matches = [...startsWithText, ...hasLaterWord];
	const isPinned = (country: string) => PINNED_COUNTRIES.includes(country);
	return [...matches.filter(isPinned), ...matches.filter((country) => !isPinned(country))];
}
