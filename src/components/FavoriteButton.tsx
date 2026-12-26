import type { MemberShelf } from '../../shared/types';
import { Icon } from './Icon';

interface FavoriteButtonProps {
	member: MemberShelf;
	onToggle: (member: MemberShelf) => void;
}

export function FavoriteButton({ member, onToggle }: FavoriteButtonProps) {
	return (
		<button
			aria-label={`Favorite ${member.displayName}`}
			aria-pressed={member.isFavorite}
			className='icon-button favorite'
			onClick={() => onToggle(member)}
			title={member.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
			type='button'
		>
			<Icon name='star' />
		</button>
	);
}
