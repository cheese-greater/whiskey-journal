import type { ReactNode } from 'react';

import { Field } from './Fields';
import { Icon } from './Icon';

interface ListToolsProps {
	children: ReactNode;
	filterCount: number;
	// Puts the filters and sort back to normal. The search stays.
	onReset: () => void;
	onSearch: (search: string) => void;
	placeholder: string;
	search: string;
	// What the sheet's closing button says, such as "Show 4 bottles".
	showLabel: string;
	// Says when part of the list is hidden, with a way to bring it back.
	status: ReactNode;
}

// A search box with filters and sorting, given as children. Wide screens show them all in a row. Phones keep the search
// box and move the rest to a sheet behind a button.
export function ListTools({
	children,
	filterCount,
	onReset,
	onSearch,
	placeholder,
	search,
	showLabel,
	status
}: ListToolsProps) {
	return (
		<>
			<div className='list-tools'>
				<Field
					label='Find'
					onChange={(event) => onSearch(event.target.value)}
					placeholder={placeholder}
					type='search'
					value={search}
				/>
				<button
					aria-label={filterCount ? `Filter and sort, ${filterCount} on` : 'Filter and sort'}
					className='filter-button'
					popoverTarget='list-filters'
					type='button'
				>
					<Icon name='filter' />
					{filterCount > 0 && <span className='count-badge'>{filterCount}</span>}
				</button>
				<div
					aria-label='Filter and sort'
					className='list-filters'
					id='list-filters'
					popover='auto'
					role='group'
				>
					{children}
					<div className='sheet-actions'>
						<button className='quiet' disabled={!filterCount} onClick={onReset} type='button'>
							Reset
						</button>
						<button
							className='button'
							popoverTarget='list-filters'
							popoverTargetAction='hide'
							type='button'
						>
							{showLabel}
						</button>
					</div>
				</div>
			</div>
			<p className='list-status' role='status'>
				{status}
			</p>
		</>
	);
}
