import { Icon, type IconName } from './Icon';

interface IconButtonProps {
	disabled?: boolean;
	icon: IconName;
	// What the button does, shown as a tip, and what it does it to, which only screen readers need to hear.
	label: string;
	onClick: () => void;
	subject: string;
}

export function IconButton({ disabled, icon, label, onClick, subject }: IconButtonProps) {
	return (
		<button
			aria-label={`${label} ${subject}`}
			className='icon-button'
			disabled={disabled}
			onClick={onClick}
			title={label}
			type='button'
		>
			<Icon name={icon} />
		</button>
	);
}
