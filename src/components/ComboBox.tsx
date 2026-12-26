import {
	type InputHTMLAttributes,
	type KeyboardEvent,
	type ReactNode,
	useEffect,
	useId,
	useRef,
	useState
} from 'react';

import { autofillProps } from '../autofill';

interface ComboBoxProps extends InputHTMLAttributes<HTMLInputElement> {
	className?: string;
	// Only the listed options are allowed: the list opens on a click, and Enter takes the first match.
	isStrict?: boolean;
	label: string;
	matches: string[];
	onChoose: (option: string) => void;
	onEscape?: () => void;
	onSearch: (text: string) => void;
	renderOption?: (option: string) => ReactNode;
	value: string;
}

// A text box with a list of matching options under it.
export function ComboBox({
	autoComplete,
	className = '',
	isStrict = false,
	label,
	matches,
	onBlur,
	onChoose,
	onEscape,
	onSearch,
	renderOption = (option) => option,
	value,
	...inputProps
}: ComboBoxProps) {
	const id = useId();
	const activeOption = useRef<HTMLLIElement>(null);
	const [isOpen, setIsOpen] = useState(false);
	const firstIndex = isStrict ? 0 : -1;
	const [activeIndex, setActiveIndex] = useState(firstIndex);
	const isShown = isOpen && (isStrict || matches.length > 0);
	const active = isShown ? matches[activeIndex] : undefined;

	useEffect(() => {
		if (isShown) activeOption.current?.scrollIntoView({ block: 'nearest' });
	}, [activeIndex, isShown]);

	const open = () => {
		if (isShown) return;
		setActiveIndex(Math.max(firstIndex, matches.indexOf(value)));
		setIsOpen(true);
	};
	const choose = (option: string) => {
		onChoose(option);
		setIsOpen(false);
	};
	const handleKeyDown = (event: KeyboardEvent) => {
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			if (!isShown) return open();
			const step = event.key === 'ArrowDown' ? 1 : -1;
			setActiveIndex(Math.max(firstIndex, Math.min(activeIndex + step, matches.length - 1)));
		} else if (event.key === 'Enter' && isShown && (isStrict || active)) {
			event.preventDefault();
			if (active) choose(active);
		} else if (event.key === 'Escape' && isShown) {
			event.preventDefault();
			setIsOpen(false);
			onEscape?.();
		}
	};

	return (
		<div className={`field combo ${className}`}>
			<label htmlFor={id}>{label}</label>
			<input
				{...autofillProps(autoComplete)}
				{...inputProps}
				aria-activedescendant={active && `${id}-${activeIndex}`}
				aria-autocomplete='list'
				aria-controls={`${id}-list`}
				aria-expanded={isShown}
				id={id}
				onBlur={(event) => {
					setIsOpen(false);
					onBlur?.(event);
				}}
				onChange={(event) => {
					onSearch(event.target.value);
					setActiveIndex(firstIndex);
					setIsOpen(true);
				}}
				onClick={isStrict ? open : undefined}
				onKeyDown={handleKeyDown}
				role='combobox'
				value={value}
			/>
			{isShown && (
				<ul
					aria-label={`${label} choices`}
					id={`${id}-list`}
					// Keeps focus in the box, so pressing an option does not close the list first.
					onMouseDown={(event) => event.preventDefault()}
					role='listbox'
				>
					{matches.map((option, index) => (
						<li
							aria-selected={index === activeIndex}
							id={`${id}-${index}`}
							key={option}
							onClick={() => choose(option)}
							ref={index === activeIndex ? activeOption : undefined}
							role='option'
						>
							{renderOption(option)}
						</li>
					))}
					{matches.length === 0 && (
						<li aria-disabled className='hint' role='option'>
							No match
						</li>
					)}
				</ul>
			)}
		</div>
	);
}
