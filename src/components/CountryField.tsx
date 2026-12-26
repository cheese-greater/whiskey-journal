import { useState } from 'react';

import { findCountry, PINNED_COUNTRIES, searchCountries } from '../../shared/countries';
import { ComboBox } from './ComboBox';

function PinIcon() {
	return (
		<svg aria-hidden='true' viewBox='0 0 16 16'>
			<path d='M5 1h6v1.5l-1 .8v3.4l2.5 2.3v1.5H8.7V15L8 16l-.7-1v-4.5H3.5V9L6 6.7V3.3l-1-.8z' />
		</svg>
	);
}

// Only ever saves a country from the list. Leaving the box with other text restores the last choice.
export function CountryField({ defaultValue }: { defaultValue?: string | null }) {
	const [chosen, setChosen] = useState(defaultValue ?? '');
	const [text, setText] = useState(chosen);
	const choose = (country: string) => {
		setChosen(country);
		setText(country);
	};
	return (
		<>
			<ComboBox
				autoComplete='whiskey-country'
				className='country'
				isStrict
				label='Country (optional)'
				// Opening the list on an existing choice shows every country, not just that one.
				matches={searchCountries(text === chosen ? '' : text)}
				onBlur={() => choose(text.trim() ? (findCountry(text) ?? chosen) : '')}
				onChoose={choose}
				onEscape={() => setText(chosen)}
				onFocus={(event) => event.target.select()}
				onSearch={setText}
				placeholder='Search'
				renderOption={(country) => (
					<>
						{country}
						{PINNED_COUNTRIES.includes(country) && <PinIcon />}
					</>
				)}
				value={text}
			/>
			<input name='origin' type='hidden' value={chosen} />
		</>
	);
}
