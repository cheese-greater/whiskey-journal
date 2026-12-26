import { Icon, type IconName } from './Icon';

interface IconButtonProps {
	disabled?: boolean;
	icon: IconName;
	isDanger?: boolean;
	// What the button does, shown as a tip, and what it does it to, which only screen readers need to hear.
	label: string;
	onClick: () => void;
	subject: string;
}

export function IconButton({ disabled, icon, isDanger, label, onClick, subject }: IconButtonProps) {
	return (
		<button
			aria-label={`${label} ${subject}`}
			className={isDanger ? 'icon-button danger' : 'icon-button'}
			disabled={disabled}
			onClick={onClick}
			title={label}
			type='button'
		>
			<Icon name={icon} />
		</button>
	);
}
