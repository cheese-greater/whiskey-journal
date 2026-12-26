import { useState } from 'react';

import type { KnownName } from '../../shared/types';
import { searchKnownNames } from '../knownNames';
import { ComboBox } from './ComboBox';

interface KnownNameFieldProps {
	autoComplete?: string;
	className?: string;
	defaultValue?: string | null;
	knownNames?: KnownName[];
	label: string;
	maxLength: number;
	name: string;
	required?: boolean;
}

// Suggests names already in the database, with how many bottles use each, and still accepts a new one.
export function KnownNameField({ defaultValue, knownNames = [], ...inputProps }: KnownNameFieldProps) {
	const [text, setText] = useState(defaultValue ?? '');
	const describeCount = (name: string) => {
		const bottleCount = knownNames.find((known) => known.name === name)?.bottleCount;
		return bottleCount === 1 ? '1 bottle' : `${bottleCount} bottles`;
	};
	return (
		<ComboBox
			{...inputProps}
			matches={searchKnownNames(
				knownNames.map((known) => known.name),
				text
			)}
			onChoose={setText}
			onSearch={setText}
			renderOption={(name) => (
				<>
					{name}
					<small>{describeCount(name)}</small>
				</>
			)}
			value={text}
		/>
	);
}
