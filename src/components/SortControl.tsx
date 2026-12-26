import type { SortChoice } from '../remembered';
import type { Sort } from '../sorting';
import { Picker } from './Fields';
import { Icon } from './Icon';

interface SortControlProps<Item> extends SortChoice {
	onChange: (choice: SortChoice) => void;
	sorts: Record<string, Sort<Item>>;
}

export function SortControl<Item>({ isReversed, onChange, sort, sorts }: SortControlProps<Item>) {
	const [usual, reversed] = sorts[sort].directions;
	const [current, other] = isReversed ? [reversed, usual] : [usual, reversed];
	return (
		<div className='sort-control'>
			<Picker
				label='Sort by'
				onChange={(value) => onChange({ isReversed: false, sort: value })}
				options={Object.entries(sorts).map(([value, { label }]) => ({ label, value }))}
				value={sort}
			/>
			<button
				aria-label={`${current}. Switch to ${other}`}
				className={isReversed ? 'quiet direction reversed' : 'quiet direction'}
				onClick={() => onChange({ isReversed: !isReversed, sort })}
				title={`Switch to ${other}`}
				type='button'
			>
				<Icon name='order' />
				<span>{current}</span>
			</button>
		</div>
	);
}
